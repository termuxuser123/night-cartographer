import { describe, expect, it, vi } from "vitest";
import { CLI_USAGE, dispatchCli, runPreflightCli, runVerifyLogCli } from "./dispatch.js";

describe("CLI dispatch", () => {
  it("prints usage for --help, -h, no command, and unknown command", async () => {
    const out: string[] = [];
    const err: string[] = [];
    expect(await dispatchCli(["--help"], { stdout: (t) => out.push(t) })).toBe(0);
    expect(await dispatchCli(["-h"], { stdout: (t) => out.push(t) })).toBe(0);
    expect(await dispatchCli([], { stdout: (t) => out.push(t) })).toBe(1);
    expect(out).toEqual([CLI_USAGE, CLI_USAGE, CLI_USAGE]);

    expect(await dispatchCli(["bogus"], { stderr: (t) => err.push(t) })).toBe(1);
    expect(err[0]).toContain("Unknown command: bogus");
    expect(err[0]).toContain(CLI_USAGE);
  });

  it("dispatches preflight and verify-log with exit code matching ok", async () => {
    const out: string[] = [];
    const runPreflight = vi.fn(async () => ({ ok: true, checks: [], report: "PF OK" }));
    expect(await dispatchCli(["preflight", "--config", "c.yaml"], { stdout: (t) => out.push(t), runPreflight })).toBe(0);
    expect(runPreflight).toHaveBeenCalledWith(expect.objectContaining({ configPath: "c.yaml" }));

    const runPreflightFail = vi.fn(async () => ({ ok: false, checks: [], report: "PF FAIL" }));
    expect(await runPreflightCli([], { stdout: (t) => out.push(t), runPreflight: runPreflightFail })).toBe(1);

    const verifyNightStores = vi.fn(async () => ({ ok: true, checks: [], report: "VL OK" }));
    expect(
      await dispatchCli(["verify-log", "--data", "d", "--run-store", "r.json", "--min-hours", "6"], {
        stdout: (t) => out.push(t),
        verifyNightStores,
      }),
    ).toBe(0);
    expect(verifyNightStores).toHaveBeenCalledWith({ dataDir: "d", runStorePath: "r.json", minDurationMs: 6 * 3_600_000 });

    const verifyFail = vi.fn(async () => ({ ok: false, checks: [], report: "VL FAIL" }));
    expect(await runVerifyLogCli(["--data", "d"], { stdout: (t) => out.push(t), verifyNightStores: verifyFail })).toBe(1);
    expect(out).toEqual(["PF OK", "PF FAIL", "VL OK", "VL FAIL"]);
  });

  it("dispatches worker, report, check-run, and tirion-smoke", async () => {
    const out: string[] = [];
    const err: string[] = [];
    const installSignalHandlers = vi.fn();
    const runWorker = vi.fn(async () => []);
    expect(await dispatchCli(["worker", "--data", "d", "--exit-when-idle"], { installSignalHandlers, runWorker })).toBe(0);
    expect(installSignalHandlers).toHaveBeenCalledOnce();
    expect(runWorker).toHaveBeenCalledWith(expect.objectContaining({ dataDir: "d", exitWhenIdle: true }));

    const runReport = vi.fn(async (_args, log) => {
      log("wrote report");
      return { main: "# Morning" };
    });
    expect(await dispatchCli(["report", "--data", "d"], { stdout: (t) => out.push(t), stderr: (t) => err.push(t), runReport })).toBe(0);
    expect(err).toEqual(["wrote report"]);

    const runCheck = vi.fn(() => ({ ok: false, report: "CHECK FAIL" }));
    expect(await dispatchCli(["check-run", "--data", "d", "--job", "j"], { stdout: (t) => out.push(t), runCheck })).toBe(1);
    expect(runCheck).toHaveBeenCalledWith(expect.objectContaining({ dataDir: "d", jobId: "j" }));

    const runSmoke = vi.fn(async () => ({ ok: true, report: "SMOKE OK" }));
    expect(
      await dispatchCli(["tirion-smoke", "--worktree", "w", "--prompt-file", "p", "--state", "s"], {
        stdout: (t) => out.push(t),
        runSmoke,
      }),
    ).toBe(0);
    expect(runSmoke).toHaveBeenCalledWith({ worktree: "w", promptFile: "p", stateDir: "s" });

    expect(out).toEqual(["# Morning", "CHECK FAIL", "SMOKE OK"]);
  });

  it("dispatches post-report: a dry run prints the card, a real post stays quiet", async () => {
    const out: string[] = [];
    const err: string[] = [];
    const card = { title: "t", color: 1, description: "d", fields: [], footer: { text: "f" } };
    const runPostReport = vi.fn(async (args: { dryRun: boolean }, log: (m: string) => void) => {
      log("posted");
      return { card, posted: !args.dryRun };
    });
    const io = { stdout: (t: string) => out.push(t), stderr: (t: string) => err.push(t), runPostReport };
    expect(await dispatchCli(["post-report", "--report", "r.json", "--note", "n", "--dry-run"], io)).toBe(0);
    expect(runPostReport).toHaveBeenLastCalledWith(expect.objectContaining({ reportPath: "r.json", note: "n", dryRun: true }), expect.any(Function));
    expect(out).toEqual([JSON.stringify(card, null, 2)]);
    expect(await dispatchCli(["post-report", "--report", "r.json"], io)).toBe(0);
    expect(out).toHaveLength(1);
    expect(err).toEqual(["posted", "posted"]);
    expect(CLI_USAGE).toContain("post-report");
  });
});
