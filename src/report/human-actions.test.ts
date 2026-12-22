import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { appendRunLog } from "../gatekeeper/run-log.js";
import { runLogPath } from "../gatekeeper/sonar-fix.js";
import { tempDir } from "../test-helpers.js";
import { generateReport } from "./generate.js";
import type { FixJob } from "./facts.js";
import { HUMAN_ACTIONS_PATH, actionsOfNight, affectsPr, parseHumanActions, prNumbersIn, readHumanActions, recordedAfter, type HumanAction } from "./human-actions.js";

const action: HumanAction = {
  at: "2026-12-20T02:00:00Z",
  recorded_at: "2026-12-20T09:00:00Z",
  who: "Sam",
  kind: "infra",
  what: "Restarted CI",
  affects: "PRs #3-#5",
  evidence: "ci.txt",
};

describe("reading human actions", () => {
  it("sorts complete lines by time and counts the rest as unreadable", () => {
    const later = { ...action, at: "2026-12-20T03:00:00Z", confirmed_by: "Kim" };
    const { who: _who, ...noName } = action;
    const text = [later, action, noName, { ...action, at: "last night" }].map((a) => JSON.stringify(a)).join("\n");
    expect(parseHumanActions(`${text}\nnot json\n[]\nnull\n\n`)).toEqual({ actions: [action, later], unreadable: 5 });
  });

  it("hashes the file's bytes, and a missing file is no file", () => {
    const path = join(tempDir(), "human-actions.jsonl");
    expect(readHumanActions(path)).toBeUndefined();
    const text = `${JSON.stringify(action)}\n`;
    writeFileSync(path, text);
    expect(readHumanActions(path)).toEqual({ path, sha256: createHash("sha256").update(text).digest("hex"), actions: [action], unreadable: 0 });
  });

  it("can read every line of the committed file", () => {
    expect(readHumanActions(HUMAN_ACTIONS_PATH)?.unreadable).toBe(0);
  });

  it("finds PR numbers in ranges and lists", () => {
    expect([...prNumbersIn("PRs #3-#5, #7 and #9–10")]).toEqual([3, 4, 5, 7, 9, 10]);
    expect(prNumbersIn("CI on acme/shop").size).toBe(0);
  });

  it("matches an action to a PR by number, or by repo when it names no PR", () => {
    const job: FixJob = {
      jobId: "a", repo: "shop", issueKey: "a", rule: undefined, message: undefined, file: undefined, tried: true, prNumber: 4, prUrl: "https://github.com/acme/shop/pull/4",
      rounds: 1, result: "gate timeout", gates: [], error: undefined, waiting: undefined,
    };
    const affects = (text: string): boolean => affectsPr({ ...action, affects: text }, job);
    expect(affects("PRs #3-#5")).toBe(true);
    expect(affects("CI on acme/shop.")).toBe(true);
    expect(affects("CI on acme/shop-two")).toBe(false);
    expect(affects("PR #9 on acme/shop")).toBe(false);
    expect(affectsPr({ ...action, affects: "CI on acme/shop" }, { ...job, prUrl: undefined })).toBe(false);
  });

  it("keeps to the night, and knows what was written down late", () => {
    const at = (iso: string) => ({ ...action, at: iso });
    const night = { night: "2026-12-19", start: Date.parse("2026-12-20T01:00:00Z"), end: Date.parse("2026-12-20T03:00:00Z") };
    const all = [at("2026-12-19T11:59:00Z"), at("2026-12-19T12:00:00Z"), at("2026-12-20T11:59:00Z"), at("2026-12-20T12:00:00Z")];
    expect(actionsOfNight(all, night)).toEqual(all.slice(1, 3));
    expect(actionsOfNight([action, ...all], { ...night, night: undefined })).toEqual([action]);
    expect(actionsOfNight(all, { night: undefined, start: undefined, end: undefined })).toEqual([]);
    expect(recordedAfter(action)).toBe(true);
    expect(recordedAfter({ ...action, recorded_at: action.at })).toBe(false);
  });
});

describe("human actions in the report", () => {
  it("are their own section with the file's hash next to the log chain, and change no count", async () => {
    const dataDir = tempDir();
    appendRunLog(runLogPath(dataDir), { kind: "worker-start", at: "2026-12-20T01:00:00Z", workerId: "w", night: "2026-12-19", recoveredJobs: [], budgetUsed: 0, budgetMax: 5 });
    appendRunLog(runLogPath(dataDir), { kind: "worker-end", at: "2026-12-20T03:00:00Z", workerId: "w", ok: true, budgetUsed: 0, budgetMax: 5 });
    const humanActionsPath = join(dataDir, "human.jsonl");
    writeFileSync(humanActionsPath, `${JSON.stringify({ ...action, confirmed_by: "Kim" })}\nbroken\n`);
    const options = { dataDir, timeZone: "UTC", now: Date.parse("2026-12-20T10:00:00Z") };
    const plain = await generateReport(options);
    const r = await generateReport({ ...options, humanActionsPath });
    expect(r.main).toContain("## What a human did\n\n- 02:00 · Sam: Restarted CI. _(recorded after the fact)_\n- 1 line of human-actions.jsonl couldn't be read.\n");
    expect(r.main).toContain(`Run log chain verified ✓ (2 lines) · human-actions.jsonl sha256 \`${r.json.humanActions?.sha256}\``);
    expect(r.details).toContain("- Recorded: 2026-12-20 09:00, after the fact\n- Confirmed by: Kim");
    expect(r.json.summary.counts).toEqual(plain.json.summary.counts);
    expect(r.json.facts).toEqual(plain.json.facts);
    expect(plain.json.humanActions).toBeNull();
    expect(plain.main).not.toContain("human");
  });
});
