import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { runLogEvent } from "../gatekeeper/run-log.js";
import { StepParked } from "../saga/saga.js";
import { makeGitRepo, tempDir } from "../test-helpers.js";
import { openProviderPause, pauseMs, providerPausePath, readPause } from "./provider-pause.js";
import { decideTirionOutcome } from "./result.js";
import type { TirionRunner } from "./runner.js";
import { TirionLimited, TirionProviderFailed, tirionStep } from "./step.js";

const MIN = 60_000;
const T0 = Date.parse("2026-12-22T05:20:00.000Z");
const PROVIDER_ERROR = "provider stream failed: Claude Code stopped before it answered · try again; gave up after 5 reconnect attempts over 13s; try again";

const result = (exitCode: number, fields: Record<string, unknown>) => ({
  exitCode,
  signal: null,
  stderr: "",
  stdout: JSON.stringify({ schema_version: 1, exit_code: exitCode, exit_classification: exitCode === 0 ? "success" : "failure", session_id: "s", ...fields }),
});
const ANSWER = result(0, { final_text: "ok" });
const PROVIDER_DOWN = result(1, { error: PROVIDER_ERROR });

function pauseIn(dir = tempDir(), night = "2026-12-21") {
  const notes: string[] = [];
  const pause = openProviderPause({ dataDir: dir, night, note: (m) => void notes.push(m) });
  return { dir, notes, pause };
}

describe("decideTirionOutcome", () => {
  it("calls a non-zero exit with a provider stream failure provider-failed, and keeps every other failure failed", () => {
    expect(decideTirionOutcome(PROVIDER_DOWN)).toEqual({ kind: "provider-failed", reason: `tirion exited 1: ${PROVIDER_ERROR}` });
    expect(decideTirionOutcome(result(1, { error: "model refused" })).kind).toBe("failed");
    expect(decideTirionOutcome(result(1, { error: `tests failed: ${PROVIDER_ERROR}` })).kind).toBe("failed");
    expect(decideTirionOutcome(result(1, {})).kind).toBe("failed");
    expect(decideTirionOutcome(result(75, { error: PROVIDER_ERROR })).kind).toBe("retry");
  });

  it("still sees a usage limit first", () => {
    const limited = { ...result(1, { error: `${PROVIDER_ERROR}: You've hit your usage limit` }), stderr: "429" };
    expect(decideTirionOutcome(limited).kind).toBe("limited");
  });
});

describe("the provider pause", () => {
  it("waits 20, then 40, then 60 minutes each time", () => {
    expect([1, 2, 3, 4, 9].map(pauseMs)).toEqual([20 * MIN, 40 * MIN, 60 * MIN, 60 * MIN, 60 * MIN]);
  });

  it("does not pause on failure, failure, answer, failure", () => {
    const { pause, notes } = pauseIn();
    pause.failed(PROVIDER_ERROR, T0);
    pause.failed(PROVIDER_ERROR, T0);
    pause.answered(T0);
    pause.failed(PROVIDER_ERROR, T0);
    expect(pause.until(T0)).toBeUndefined();
    expect(pause.hold(T0)).toBeUndefined();
    expect(notes).toEqual([]);
  });

  it("pauses at three in a row; a test run that answers ends it, one that fails pauses for 40, then 60 minutes", () => {
    const { pause, notes } = pauseIn();
    for (let i = 0; i < 3; i++) pause.failed(PROVIDER_ERROR, T0);
    expect(pause.until(T0)).toBe(T0 + 20 * MIN);
    const held = pause.hold(T0 + 19 * MIN);
    expect(held).toBeInstanceOf(StepParked);
    expect(held).toMatchObject({ resumeAt: T0 + 20 * MIN, countsAsLimit: false });
    expect(notes).toHaveLength(1);
    expect(notes[0]).toContain("3 Tirion runs in a row failed because the provider stopped before it answered (provider stream failed: Claude Code stopped before it answered)");
    expect(notes[0]).not.toContain("· try again");
    expect(notes[0]).toContain("for 20 min, until 2026-12-22T05:40:00.000Z");

    // the pause is over: one test run, which fails
    expect(pause.hold(T0 + 20 * MIN)).toBeUndefined();
    pause.failed(PROVIDER_ERROR, T0 + 20 * MIN);
    expect(pause.until(T0 + 20 * MIN)).toBe(T0 + 60 * MIN);
    pause.failed(PROVIDER_ERROR, T0 + 60 * MIN);
    expect(pause.until(T0 + 60 * MIN)).toBe(T0 + 120 * MIN);
    pause.failed(PROVIDER_ERROR, T0 + 120 * MIN);
    expect(pause.until(T0 + 120 * MIN)).toBe(T0 + 180 * MIN);
    expect(notes.slice(1).map((n) => /for (\d+) min/.exec(n)?.[1])).toEqual(["40", "60", "60"]);

    // the next test run answers: back to normal, said once
    pause.answered(T0 + 180 * MIN);
    pause.answered(T0 + 181 * MIN);
    expect(notes.at(-1)).toBe("A Tirion run answered again after 4 pause(s); new Tirion runs carry on as normal.");
    expect(notes).toHaveLength(5);
    pause.failed(PROVIDER_ERROR, T0 + 182 * MIN);
    expect(pause.until(T0 + 182 * MIN)).toBeUndefined();
  });

  it("keeps the count and the pause across a restart, and starts a new night from zero", () => {
    const first = pauseIn();
    for (let i = 0; i < 3; i++) first.pause.failed(PROVIDER_ERROR, T0);
    expect(existsSync(`${providerPausePath(first.dir)}.tmp`)).toBe(false);
    const restarted = pauseIn(first.dir);
    expect(restarted.pause.until(T0 + MIN)).toBe(T0 + 20 * MIN);
    restarted.pause.failed(PROVIDER_ERROR, T0 + 20 * MIN);
    expect(restarted.pause.until(T0 + 20 * MIN)).toBe(T0 + 60 * MIN);

    expect(pauseIn(first.dir, "2026-12-22").pause.until(T0 + MIN)).toBeUndefined();
    expect(readPause(providerPausePath(first.dir), "2026-12-22")).toEqual({ night: "2026-12-22", failuresInRow: 0, pauses: 0 });
    writeFileSync(providerPausePath(first.dir), "{oops");
    expect(readPause(providerPausePath(first.dir), "2026-12-21").failuresInRow).toBe(0);
    writeFileSync(providerPausePath(first.dir), JSON.stringify({ night: "2026-12-21", failuresInRow: 1.5, pauses: 0 }));
    expect(readPause(providerPausePath(first.dir), "2026-12-21").failuresInRow).toBe(0);
    expect(readPause(join(first.dir, "missing.json"), "2026-12-21").failuresInRow).toBe(0);
  });
});

describe("tirionStep with the provider pause", () => {
  function setup(answers: (() => ReturnType<typeof result>)[]) {
    const worktree = makeGitRepo();
    const stateDir = tempDir();
    const { pause, notes, dir } = pauseIn();
    let runs = 0;
    const runner: TirionRunner = async () => {
      writeFileSync(join(worktree, "README.md"), "half done\n");
      writeFileSync(join(worktree, "stray.txt"), "x\n");
      return (answers[runs++] ?? (() => ANSWER))();
    };
    const step = tirionStep({ stepId: "fix-0", worktree, promptFile: "p.md", stateDir, runner, pause, jobKey: "sonar-fix:shop:A", now: () => T0 });
    const run = (n: number) => step.run({ stepId: "fix-0", idempotencyKey: `sonar-fix:shop:A::epoch-1::fix-0::${n}` });
    return { worktree, pause, notes, dir, run, runs: () => runs };
  }

  it("resets the worktree and sends the job back to the queue; the third provider failure of a job fails it with the real error", async () => {
    const s = setup([() => PROVIDER_DOWN, () => PROVIDER_DOWN, () => PROVIDER_DOWN]);
    const first = await s.run(1).catch((e: unknown) => e);
    expect(first).toBeInstanceOf(TirionProviderFailed);
    expect(first).toMatchObject({ countsAsLimit: false, resumeAt: T0 });
    expect((first as TirionProviderFailed).runError).toBe(`fix-0: tirion exited 1: ${PROVIDER_ERROR} (provider failure 1 of 3 for this job)`);
    expect(readFileSync(join(s.worktree, "README.md"), "utf8")).toBe("# demo\n");
    expect(existsSync(join(s.worktree, "stray.txt"))).toBe(false);

    // the run log keeps it as a failed (lost) run with its error, not as a wait
    const event = runLogEvent({ jobId: "sonar-fix:shop:A", step: "fix-0", at: T0, durationMs: 1, prior: {}, error: first });
    expect(event).toMatchObject({ outcome: "failed", error: (first as TirionProviderFailed).runError });

    await expect(s.run(2)).rejects.toBeInstanceOf(TirionProviderFailed);
    const third = await s.run(3).catch((e: unknown) => e);
    expect(third).not.toBeInstanceOf(StepParked);
    expect((third as Error).message).toBe(`fix-0: tirion exited 1: ${PROVIDER_ERROR} (provider failure 3 of 3 for this job)`);
    // that third failure started a pause: the next run is held without calling Tirion
    expect(s.pause.until(T0)).toBe(T0 + 20 * MIN);
    await expect(s.run(4)).rejects.toMatchObject({ resumeAt: T0 + 20 * MIN, countsAsLimit: false });
    expect(s.runs()).toBe(3);
  });

  it("does not count a usage limit or an ordinary failure, and an answer sets the count to 0", async () => {
    const limited = () => ({ ...result(1, { error: "You've hit your usage limit" }), stderr: "429" });
    const s = setup([() => PROVIDER_DOWN, () => PROVIDER_DOWN, limited, () => result(1, { error: "model refused" }), () => ANSWER, () => PROVIDER_DOWN]);
    await expect(s.run(1)).rejects.toBeInstanceOf(TirionProviderFailed);
    await expect(s.run(2)).rejects.toBeInstanceOf(TirionProviderFailed);
    await expect(s.run(3)).rejects.toBeInstanceOf(TirionLimited);
    await expect(s.run(4)).rejects.toThrow("tirion exited 1: model refused");
    expect(readPause(providerPausePath(s.dir), "2026-12-21").failuresInRow).toBe(2);
    expect(s.pause.until(T0)).toBeUndefined();
    await expect(s.run(5)).resolves.toMatchObject({ session_id: "s" });
    expect(readPause(providerPausePath(s.dir), "2026-12-21").failuresInRow).toBe(0);
    // the job's own count is not reset by an answer: this is its third provider failure
    await expect(s.run(6)).rejects.toThrow("provider failure 3 of 3 for this job");
    expect(s.pause.until(T0)).toBeUndefined();
    expect(s.notes).toEqual([]);
  });
});
