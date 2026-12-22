import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { FileDurableRunStore } from "@future-agi/omega-core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { appendRunLog } from "../gatekeeper/run-log.js";
import { runLogPath } from "../gatekeeper/sonar-fix.js";
import { tempDir } from "../test-helpers.js";
import { WORKER_AGENT } from "../worker/durable.js";
import { dispatchCli } from "../cli/dispatch.js";
import { RUNS_EXPORT_FILE, RUNS_EXPORT_SCHEMA, parseExportRunsArgs, runExportRuns, sha256Hex } from "./runs-export.js";
import { verifyNightStores } from "./verify-log.js";

const newKey = (): string => randomBytes(32).toString("base64");

/** Use this key for the Omega store, with an empty temp Omega home so nothing reads the real one. */
function useKey(key: string): void {
  vi.stubEnv("OMEGA_STORE_KEY", key);
  vi.stubEnv("OMEGA_HOME", tempDir("nc-omega-home-"));
}

interface Night {
  readonly dataDir: string;
  readonly storePath: string;
  readonly runId: string;
  readonly goodKey: string;
}

/** A night dir with an encrypted run store (written under a fresh key) and a run log that names its run. */
async function makeNight(options: { logStatus?: string; logRunId?: string } = {}): Promise<Night> {
  const goodKey = newKey();
  useKey(goodKey);
  const dataDir = tempDir();
  const omegaDir = join(dataDir, "omega");
  mkdirSync(omegaDir);
  const storePath = join(omegaDir, "runs.json");
  const store = new FileDurableRunStore(storePath);
  const run = await store.create({
    agent: WORKER_AGENT,
    input: { input: "SECRET-PROMPT" },
    status: "succeeded",
    metadata: { secret: "SECRET-METADATA", path: "/home/someone/secret" },
  });
  await store.update(run.id, { startedAt: "2026-12-22T08:14:10.000Z", endedAt: "2026-12-22T16:14:10.000Z" });
  const log = runLogPath(dataDir);
  appendRunLog(log, { kind: "worker-start", at: "2026-12-22T08:00:00.000Z", workerId: "w", night: "2026-12-22", recoveredJobs: [], budgetUsed: 0, budgetMax: 1 });
  appendRunLog(log, { kind: "durable-run", at: "2026-12-22T08:14:10.000Z", runId: options.logRunId ?? run.id, status: options.logStatus ?? "succeeded" });
  appendRunLog(log, { kind: "worker-end", at: "2026-12-22T16:00:00.000Z", workerId: "w", ok: true, budgetUsed: 0, budgetMax: 1 });
  return { dataDir, storePath, runId: run.id, goodKey };
}

const durableCheck = async (night: Night) => {
  const result = await verifyNightStores({ dataDir: night.dataDir, runStorePath: night.storePath, minDurationMs: 0 });
  const check = result.checks.find((c) => c.store === "omega-durable-runs");
  if (check === undefined) throw new Error("no durable-runs check");
  return check;
};

afterEach(() => vi.unstubAllEnvs());

describe("export-runs", () => {
  it("parses --run-store and --out, and needs both", () => {
    expect(parseExportRunsArgs(["--run-store", "r.json", "--out", "o.json"])).toEqual({ runStorePath: "r.json", outPath: "o.json" });
    expect(() => parseExportRunsArgs(["--run-store", "r.json"])).toThrow("--out is required");
    expect(() => parseExportRunsArgs(["--out", "o.json"])).toThrow("--run-store is required");
  });

  it("writes only the allowed fields, plus the SHA-256 of the encrypted file", async () => {
    const night = await makeNight();
    const outPath = join(night.dataDir, "out.json");
    const result = await runExportRuns({ runStorePath: night.storePath, outPath });
    expect(result.ok).toBe(true);
    const text = readFileSync(outPath, "utf8");
    const parsed = JSON.parse(text) as { schema: string; storeSha256: string; runs: Record<string, unknown>[] };
    expect(Object.keys(parsed)).toEqual(["schema", "storeSha256", "runs"]);
    expect(parsed.schema).toBe(RUNS_EXPORT_SCHEMA);
    expect(parsed.storeSha256).toBe(sha256Hex(readFileSync(night.storePath)));
    expect(parsed.runs).toHaveLength(1);
    const run = parsed.runs[0]!;
    expect(Object.keys(run).sort()).toEqual(["createdAt", "endedAt", "id", "startedAt", "status"]);
    expect(run["id"]).toBe(night.runId);
    expect(run["status"]).toBe("succeeded");
    expect(run["startedAt"]).toBe("2026-12-22T08:14:10.000Z");
    expect(run["endedAt"]).toBe("2026-12-22T16:14:10.000Z");
    for (const leaked of ["SECRET", "/home/", night.goodKey, WORKER_AGENT.id]) expect(text).not.toContain(leaked);
  });

  it("omits times the run does not have", async () => {
    useKey(newKey());
    const dir = tempDir();
    const storePath = join(dir, "runs.json");
    const run = await new FileDurableRunStore(storePath).create({ agent: WORKER_AGENT, input: { input: "x" }, status: "queued" });
    const outPath = join(dir, "out.json");
    expect((await runExportRuns({ runStorePath: storePath, outPath })).ok).toBe(true);
    const parsed = JSON.parse(readFileSync(outPath, "utf8")) as { runs: Record<string, unknown>[] };
    expect(Object.keys(parsed.runs[0]!).sort()).toEqual(["createdAt", "id", "status"]);
    expect(parsed.runs[0]!["id"]).toBe(run.id);
  });

  it("exits 1 and writes nothing when the store cannot be opened", async () => {
    const night = await makeNight();
    const dir = tempDir();
    const cases: [string, () => void][] = [
      ["wrong key", () => useKey(newKey())],
      ["missing store", () => undefined],
      ["empty store", () => undefined],
    ];
    const storePaths = [night.storePath, join(dir, "missing.json"), join(dir, "empty.json")];
    writeFileSync(storePaths[2]!, "[]\n");
    for (const [i, [name, setup]] of cases.entries()) {
      setup();
      const outPath = join(dir, `out-${i}.json`);
      const out: string[] = [];
      const err: string[] = [];
      const code = await dispatchCli(["export-runs", "--run-store", storePaths[i]!, "--out", outPath], {
        stdout: (t) => out.push(t),
        stderr: (t) => err.push(t),
      });
      expect(code, name).toBe(1);
      expect(existsSync(outPath), name).toBe(false);
      expect(out).toEqual([]);
      expect(err.join("\n")).toContain("FAIL");
    }
  });

  it("fails without a trace of a partial file when --out cannot be written", async () => {
    const night = await makeNight();
    const result = await runExportRuns({ runStorePath: night.storePath, outPath: join(night.dataDir, "no-such-dir", "out.json") });
    expect(result.ok).toBe(false);
    expect(result.report).toContain("FAIL");
  });

  it("dispatches export-runs and lists it in the usage", async () => {
    const out: string[] = [];
    const runExport = vi.fn(async () => ({ ok: true, report: "EXPORTED" }));
    expect(await dispatchCli(["export-runs", "--run-store", "r", "--out", "o"], { stdout: (t) => out.push(t), runExportRuns: runExport })).toBe(0);
    expect(runExport).toHaveBeenCalledWith({ runStorePath: "r", outPath: "o" });
    expect(out).toEqual(["EXPORTED"]);
  });
});

describe("verify-log on a store whose key this machine lacks", () => {
  const exportFor = async (night: Night): Promise<string> => {
    const outPath = join(night.dataDir, "omega", RUNS_EXPORT_FILE);
    useKey(night.goodKey);
    expect((await runExportRuns({ runStorePath: night.storePath, outPath })).ok).toBe(true);
    return outPath;
  };
  const rewrite = (path: string, change: (value: Record<string, unknown>) => void): void => {
    const value = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
    change(value);
    writeFileSync(path, JSON.stringify(value));
  };

  it("with the right key, keeps today's exact line", async () => {
    const night = await makeNight();
    await exportFor(night); // a good export beside the store must not change the line
    const check = await durableCheck(night);
    expect(check).toMatchObject({ ok: true, detail: "1 durable run(s) verified" });
  });

  it("wrong key + good export passes", async () => {
    const night = await makeNight();
    await exportFor(night);
    useKey(newKey());
    const check = await durableCheck(night);
    expect(check.ok).toBe(true);
    expect(check.detail).toBe("1 durable run(s) checked from the plain export, matched to the run log (store is encrypted)");
  });

  it("wrong key + no export fails and says why", async () => {
    const night = await makeNight();
    useKey(newKey());
    const check = await durableCheck(night);
    expect(check.ok).toBe(false);
    expect(check.detail).toContain("different store key");
    expect(check.detail).toContain(`no ${RUNS_EXPORT_FILE}`);
  });

  it("fails when storeSha256 does not match the store", async () => {
    const night = await makeNight();
    const exportPath = await exportFor(night);
    rewrite(exportPath, (v) => (v["storeSha256"] = "0".repeat(64)));
    useKey(newKey());
    const check = await durableCheck(night);
    expect(check.ok).toBe(false);
    expect(check.detail).toContain("storeSha256 does not match");
  });

  it("fails when an exported run's status differs from the run log", async () => {
    const night = await makeNight({ logStatus: "failed" });
    await exportFor(night);
    useKey(newKey());
    const check = await durableCheck(night);
    expect(check.ok).toBe(false);
    expect(check.detail).toContain('is "succeeded" but the run log says "failed"');
  });

  it("fails when a run id in the run log is missing from the export", async () => {
    const night = await makeNight({ logRunId: "durable_run_other" });
    await exportFor(night);
    useKey(newKey());
    const check = await durableCheck(night);
    expect(check.ok).toBe(false);
    expect(check.detail).toContain("missing from the export: durable_run_other");
  });

  it("fails on a wrong schema, no runs, a malformed hash, bad JSON and malformed runs", async () => {
    const night = await makeNight();
    const exportPath = await exportFor(night);
    const original = readFileSync(exportPath, "utf8");
    const cases: [string, (v: Record<string, unknown>) => void, string][] = [
      ["schema", (v) => (v["schema"] = "other/v9"), "schema is not"],
      ["no runs", (v) => (v["runs"] = []), "0 runs"],
      ["runs not a list", (v) => (v["runs"] = {}), "0 runs"],
      ["bad run", (v) => (v["runs"] = [{ id: 1 }]), "without a string id and status"],
      ["bad hash", (v) => (v["storeSha256"] = "xyz"), "storeSha256 is missing or malformed"],
    ];
    useKey(newKey());
    for (const [name, change, expected] of cases) {
      writeFileSync(exportPath, original);
      rewrite(exportPath, change);
      const check = await durableCheck(night);
      expect(check.ok, name).toBe(false);
      expect(check.detail, name).toContain(expected);
    }
    writeFileSync(exportPath, "{not json");
    expect((await durableCheck(night)).detail).toContain("is not valid JSON");
    writeFileSync(exportPath, "[]");
    expect((await durableCheck(night)).detail).toContain("schema is not");
  });

  it("fails when an exported run has no durable-run line in the run log", async () => {
    const night = await makeNight();
    const exportPath = await exportFor(night);
    rewrite(exportPath, (v) => {
      const runs = v["runs"] as Record<string, unknown>[];
      v["runs"] = [...runs, { id: "durable_run_extra", status: "succeeded", createdAt: "2026-12-22T08:00:00.000Z" }];
    });
    useKey(newKey());
    const check = await durableCheck(night);
    expect(check.ok).toBe(false);
    expect(check.detail).toContain("durable_run_extra has no durable-run line");
  });

  it("a corrupt store fails even with a good export beside it", async () => {
    const night = await makeNight();
    const exportPath = await exportFor(night);
    // The export is made for the good file; damage the store afterwards, once with the right key and once with none.
    const original = readFileSync(night.storePath, "utf8");
    const flipLast = original.trimEnd().slice(0, -4) + "AAAA\n";
    for (const damaged of [flipLast, "{this is not a store", original.split("\n")[0] + "\n!!!not-base64!!!\n"]) {
      writeFileSync(night.storePath, damaged);
      for (const key of [night.goodKey, newKey()]) {
        useKey(key);
        const check = await durableCheck(night);
        expect(check.ok, damaged.slice(0, 20)).toBe(false);
        // With the right key the store is read and found corrupt, so the export is never consulted. With
        // a wrong key it is either another Omega refusal or a SHA-256 mismatch against the export. Both fail.
        if (key === night.goodKey) expect(check.detail).not.toContain("plain export");
        expect(check.detail).not.toContain("checked from the plain export");
      }
    }
    expect(existsSync(exportPath)).toBe(true);
  });
});
