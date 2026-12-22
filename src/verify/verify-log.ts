import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { FileDurableRunStore, FileOmegaDurableTaskJournalStore } from "@future-agi/omega-core";
import { parseFlags, requireFlag } from "../cli/flags.js";
import { MIN_RUN_DURATION_MS, verifyRunLogChain } from "../gatekeeper/run-log.js";
import { runLogPath } from "../gatekeeper/sonar-fix.js";
import { openJobQueue } from "../jobs/queue.js";
import { journalPath, queuePath } from "../paths.js";
import { durableRunsPath } from "../worker/durable.js";
import { RUNS_EXPORT_FILE, RUNS_EXPORT_SCHEMA, sha256Hex } from "./runs-export.js";

export interface StoreCheckResult {
  readonly store: string;
  readonly path: string;
  readonly ok: boolean;
  readonly detail: string;
}

export interface VerifyLogResult {
  readonly ok: boolean;
  readonly checks: readonly StoreCheckResult[];
  readonly report: string;
}

export interface VerifyLogOptions {
  readonly dataDir: string;
  /** Omega durable run store path; defaults to `<dataDir>/durable-runs.json` if present, else `.omega/runs.json`. */
  readonly runStorePath?: string;
  /** Minimum run duration from first to last run-log line. Defaults to 6 hours. */
  readonly minDurationMs?: number;
}

export interface VerifyLogArgs {
  readonly dataDir: string;
  readonly runStorePath?: string;
  readonly minHours: number;
}

export function parseVerifyLogArgs(argv: readonly string[]): VerifyLogArgs {
  const flags = parseFlags(argv, { values: ["data", "run-store", "min-hours"] });
  const dataDir = requireFlag(flags, "data");
  const runStorePath = flags.values.get("run-store");
  const rawHours = flags.values.get("min-hours");
  let minHours = 6;
  if (rawHours !== undefined) {
    minHours = Number(rawHours);
    if (!Number.isFinite(minHours) || minHours < 0) throw new Error(`--min-hours must be a non-negative number, got ${rawHours}`);
  }
  return {
    dataDir,
    ...(runStorePath === undefined ? {} : { runStorePath }),
    minHours,
  };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Validates that `filePath` exists and every non-empty line parses as a JSON object. */
export function validateJsonlObjects(filePath: string): { ok: boolean; count: number; error?: string } {
  if (!existsSync(filePath)) return { ok: false, count: 0, error: `missing file: ${filePath}` };
  const rawLines = readFileSync(filePath, "utf8").split("\n");
  let count = 0;
  for (let i = 0; i < rawLines.length; i++) {
    const line = (rawLines[i] ?? "").trim();
    if (line === "") continue;
    count++;
    try {
      const parsed: unknown = JSON.parse(line);
      if (!isPlainRecord(parsed)) return { ok: false, count, error: `line ${i + 1} is not a JSON object` };
    } catch {
      return { ok: false, count, error: `line ${i + 1} is invalid JSON` };
    }
  }
  return { ok: true, count };
}

function resolveDurableRunStorePath(dataDir: string, explicit?: string): string {
  if (explicit !== undefined) return explicit;
  const local = durableRunsPath(dataDir);
  if (existsSync(local)) return local;
  const omegaDefault = join(".omega", "runs.json");
  if (existsSync(omegaDefault)) return omegaDefault;
  return local;
}

function resolveTracePath(dataDir: string, runStorePath: string): string {
  const local = join(dataDir, "omega-trace.jsonl");
  if (existsSync(local)) return local;
  const besideStore = join(dirname(runStorePath), "omega-trace.jsonl");
  if (existsSync(besideStore)) return besideStore;
  return local;
}

const DURABLE_RUNS = "omega-durable-runs";
/** Omega does not export its `StoreKeyError`, so match its name and code. */
function isStoreKeyMismatch(error: unknown): error is Error {
  return error instanceof Error && error.name === "StoreKeyError" && (error as { code?: unknown }).code === "OMEGA_STORE_KEY_MISMATCH";
}
const isHex64 = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{64}$/.test(value);

/**
 * The store is encrypted with a key this machine does not have. Checks the plain export beside it
 * against the encrypted file's SHA-256 and the hash-chained run log; any mismatch fails.
 */
export function checkRunsExport(
  storePath: string,
  logStatuses: ReadonlyMap<string, string>,
  expectedRunIds: readonly string[],
  keyProblem: string,
): StoreCheckResult {
  const exportPath = join(dirname(storePath), RUNS_EXPORT_FILE);
  const fail = (why: string): StoreCheckResult => ({ store: DURABLE_RUNS, path: storePath, ok: false, detail: `${keyProblem} — plain export not usable: ${why}` });
  if (!existsSync(exportPath)) return fail(`no ${RUNS_EXPORT_FILE} beside the store`);
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(exportPath, "utf8"));
  } catch {
    return fail(`${exportPath} is not valid JSON`);
  }
  if (!isPlainRecord(parsed) || parsed["schema"] !== RUNS_EXPORT_SCHEMA) return fail(`schema is not ${RUNS_EXPORT_SCHEMA}`);
  const runs = parsed["runs"];
  if (!Array.isArray(runs) || runs.length === 0) return fail("export has 0 runs");
  const exported = new Map<string, string>();
  for (const run of runs as unknown[]) {
    if (!isPlainRecord(run) || typeof run["id"] !== "string" || typeof run["status"] !== "string") return fail("export has a run without a string id and status");
    exported.set(run["id"], run["status"]);
  }
  if (!isHex64(parsed["storeSha256"])) return fail("storeSha256 is missing or malformed");
  const actual = sha256Hex(readFileSync(storePath));
  if (parsed["storeSha256"] !== actual) return fail("storeSha256 does not match the encrypted store file (store or export was changed)");
  const missing = expectedRunIds.filter((id) => !exported.has(id));
  if (missing.length > 0) return fail(`run-log references durable run(s) missing from the export: ${missing.join(", ")}`);
  for (const [id, status] of exported) {
    const logged = logStatuses.get(id);
    if (logged === undefined) return fail(`exported run ${id} has no durable-run line in the run log`);
    if (logged !== status) return fail(`exported run ${id} is "${status}" but the run log says "${logged}"`);
  }
  return {
    store: DURABLE_RUNS,
    path: storePath,
    ok: true,
    detail: `${exported.size} durable run(s) checked from the plain export, matched to the run log (store is encrypted)`,
  };
}

async function checkDurableRuns(
  storePath: string,
  expectedRunIds: readonly string[],
  logStatuses: ReadonlyMap<string, string> = new Map(),
): Promise<StoreCheckResult> {
  if (!existsSync(storePath)) {
    return { store: "omega-durable-runs", path: storePath, ok: false, detail: `missing store: ${storePath}` };
  }
  try {
    const store = new FileDurableRunStore(storePath);
    const runs = await store.list();
    if (runs.length === 0) {
      return { store: "omega-durable-runs", path: storePath, ok: false, detail: "store contains 0 durable runs" };
    }
    const ids = new Set(runs.map((r) => r.id));
    const missing = expectedRunIds.filter((id) => !ids.has(id));
    if (missing.length > 0) {
      return {
        store: "omega-durable-runs",
        path: storePath,
        ok: false,
        detail: `run-log references durable run(s) missing from store: ${missing.join(", ")}`,
      };
    }
    return { store: "omega-durable-runs", path: storePath, ok: true, detail: `${runs.length} durable run(s) verified` };
  } catch (error) {
    // Only a missing/wrong store key may use the export. A corrupt store or any other error fails.
    if (isStoreKeyMismatch(error)) {
      return checkRunsExport(storePath, logStatuses, expectedRunIds, error.message);
    }
    return {
      store: "omega-durable-runs",
      path: storePath,
      ok: false,
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}

function checkWorkQueue(filePath: string): StoreCheckResult {
  const jsonl = validateJsonlObjects(filePath);
  if (!jsonl.ok) return { store: "work-queue", path: filePath, ok: false, detail: jsonl.error ?? "invalid JSONL" };
  if (jsonl.count === 0) return { store: "work-queue", path: filePath, ok: false, detail: "queue JSONL is empty" };
  try {
    const queue = openJobQueue({ filePath });
    try {
      const items = queue.list().length;
      const events = queue.listEvents().length;
      return { store: "work-queue", path: filePath, ok: true, detail: `${items} item(s), ${events} event(s)` };
    } finally {
      queue.close?.();
    }
  } catch (error) {
    return { store: "work-queue", path: filePath, ok: false, detail: error instanceof Error ? error.message : String(error) };
  }
}

async function checkSagaJournal(filePath: string): Promise<StoreCheckResult> {
  const jsonl = validateJsonlObjects(filePath);
  if (!jsonl.ok) return { store: "saga-journal", path: filePath, ok: false, detail: jsonl.error ?? "invalid JSONL" };
  if (jsonl.count === 0) return { store: "saga-journal", path: filePath, ok: false, detail: "saga journal is empty" };
  try {
    const journal = new FileOmegaDurableTaskJournalStore(filePath);
    const records = await journal.list();
    if (records.length === 0) {
      return { store: "saga-journal", path: filePath, ok: false, detail: "saga journal has 0 records" };
    }
    return { store: "saga-journal", path: filePath, ok: true, detail: `${records.length} step record(s) verified` };
  } catch (error) {
    return { store: "saga-journal", path: filePath, ok: false, detail: error instanceof Error ? error.message : String(error) };
  }
}

function checkOmegaTrace(filePath: string): StoreCheckResult {
  const jsonl = validateJsonlObjects(filePath);
  if (!jsonl.ok) return { store: "omega-trace", path: filePath, ok: false, detail: jsonl.error ?? "invalid JSONL" };
  if (jsonl.count === 0) return { store: "omega-trace", path: filePath, ok: false, detail: "omega trace log is empty" };
  return { store: "omega-trace", path: filePath, ok: true, detail: `${jsonl.count} trace event(s)` };
}

function checkBudgetStore(budgetDir: string): StoreCheckResult {
  if (!existsSync(budgetDir) || !statSync(budgetDir).isDirectory()) {
    return { store: "budget-ledger", path: budgetDir, ok: false, detail: `missing budget directory: ${budgetDir}` };
  }
  const files = readdirSync(budgetDir)
    .filter((f) => (f.startsWith("tirion-runs-") || f.startsWith("map-runs-") || f.startsWith("fallback-runs-")) && f.endsWith(".jsonl"))
    .sort((a, b) => a.localeCompare(b));
  let total = 0;
  for (const file of files) {
    const res = validateJsonlObjects(join(budgetDir, file));
    if (!res.ok) {
      return { store: "budget-ledger", path: join(budgetDir, file), ok: false, detail: `${file}: ${res.error ?? "invalid"}` };
    }
    total += res.count;
  }
  return { store: "budget-ledger", path: budgetDir, ok: true, detail: `${files.length} file(s), ${total} recorded run(s)` };
}

export function formatVerifyReport(checks: readonly StoreCheckResult[]): string {
  const lines = checks.map((c) => `${c.ok ? "PASS" : "FAIL"} [${c.store}] (${c.path}): ${c.detail}`);
  const failed = checks.filter((c) => !c.ok);
  if (failed.length === 0) {
    lines.push(`PASS: verified ${checks.length} store(s)`);
  } else {
    const reasons = failed.map((f) => `${f.store}: ${f.detail}`).join("; ");
    lines.push(`FAIL: ${failed.length} of ${checks.length} store(s) failed — ${reasons}`);
  }
  return lines.join("\n");
}

/**
 * Verifies the tamper-evident hash chain in `run-log.jsonl`, that it spans at least `minDurationMs`
 * (default 6h) from first to last line, and every Omega/nightshift store the run relies on.
 */
export async function verifyNightStores(options: VerifyLogOptions): Promise<VerifyLogResult> {
  const minDurationMs = options.minDurationMs ?? MIN_RUN_DURATION_MS;
  const logFile = runLogPath(options.dataDir);
  const chain = verifyRunLogChain(logFile, { minDurationMs });
  const spanHours = (chain.durationMs / 3_600_000).toFixed(2);
  const logCheck: StoreCheckResult = {
    store: "run-log",
    path: logFile,
    ok: chain.ok,
    detail: chain.ok
      ? `${chain.lines} chained line(s), span ${spanHours}h (${new Date(chain.firstAt ?? 0).toISOString()} to ${new Date(chain.lastAt ?? 0).toISOString()})`
      : chain.problems.join("; "),
  };

  const storePath = resolveDurableRunStorePath(options.dataDir, options.runStorePath);
  const checks: StoreCheckResult[] = [
    logCheck,
    await checkDurableRuns(storePath, chain.durableRunIds, chain.durableRunStatuses),
    checkWorkQueue(queuePath(options.dataDir)),
    await checkSagaJournal(journalPath(options.dataDir)),
    checkOmegaTrace(resolveTracePath(options.dataDir, storePath)),
    checkBudgetStore(join(options.dataDir, "budget")),
  ];

  const ok = checks.every((c) => c.ok);
  return { ok, checks, report: formatVerifyReport(checks) };
}
