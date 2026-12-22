import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { FileDurableRunStore, type DurableRunRecord } from "@future-agi/omega-core";
import { parseFlags, requireFlag } from "../cli/flags.js";

export const RUNS_EXPORT_SCHEMA = "nightshift.durable-runs-export/v1";
/** File name `verify-log` looks for beside the encrypted store. */
export const RUNS_EXPORT_FILE = "runs.export.json";

/** The only fields of a durable run that leave the encrypted store: no inputs, outputs, metadata or paths. */
export interface ExportedRun {
  readonly id: string;
  readonly status: string;
  readonly createdAt: string;
  readonly startedAt?: string;
  readonly endedAt?: string;
}

export interface RunsExport {
  readonly schema: typeof RUNS_EXPORT_SCHEMA;
  readonly storeSha256: string;
  readonly runs: readonly ExportedRun[];
}

export interface ExportRunsArgs {
  readonly runStorePath: string;
  readonly outPath: string;
}

export function parseExportRunsArgs(argv: readonly string[]): ExportRunsArgs {
  const flags = parseFlags(argv, { values: ["run-store", "out"] });
  return { runStorePath: requireFlag(flags, "run-store"), outPath: requireFlag(flags, "out") };
}

export const sha256Hex = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");

/** Copies the allowlisted fields of one run; optional times are left out when the run has none. */
export function toExportedRun(run: DurableRunRecord): ExportedRun {
  return {
    id: run.id,
    status: run.status,
    createdAt: run.createdAt,
    ...(run.startedAt === undefined ? {} : { startedAt: run.startedAt }),
    ...(run.endedAt === undefined ? {} : { endedAt: run.endedAt }),
  };
}

export function buildRunsExport(runs: readonly DurableRunRecord[], storeBytes: Uint8Array): RunsExport {
  return { schema: RUNS_EXPORT_SCHEMA, storeSha256: sha256Hex(storeBytes), runs: runs.map(toExportedRun) };
}

/**
 * Opens the store with the key this process has, and writes the plain export. Writes nothing and
 * returns `ok: false` when the store cannot be opened or holds no runs.
 */
export async function runExportRuns(args: ExportRunsArgs): Promise<{ readonly ok: boolean; readonly report: string }> {
  try {
    const storeBytes = readFileSync(args.runStorePath);
    const runs = await new FileDurableRunStore(args.runStorePath).list();
    if (runs.length === 0) return { ok: false, report: `FAIL: ${args.runStorePath} holds 0 durable runs; nothing exported` };
    writeFileSync(args.outPath, `${JSON.stringify(buildRunsExport(runs, storeBytes), null, 2)}\n`);
    return { ok: true, report: `exported ${runs.length} durable run(s) to ${args.outPath}` };
  } catch (error) {
    return { ok: false, report: `FAIL: cannot export ${args.runStorePath}: ${error instanceof Error ? error.message : String(error)}` };
  }
}
