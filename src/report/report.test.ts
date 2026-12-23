import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { readRunLog, type RunLogLine } from "../gatekeeper/run-log.js";
import { runLogPath } from "../gatekeeper/sonar-fix.js";
import { tempDir } from "../test-helpers.js";
import type { TirionRunner } from "../tirion/runner.js";
import { discordCard, type DiscordEmbed } from "./card.js";
import { parseReportArgs, runReport } from "./cli.js";
import { nightFacts, parseFixJobId, selectNight } from "./facts.js";
import { aiOpener, cleanOpener, generateReport, onboardingPath, openerFacts, postToDiscord, reportJsonPath, reportPath, reportSiteDir, type PostFetch } from "./generate.js";
import { MORNING_REPORT_SCHEMA } from "./json.js";
import { MAX_LIST, checkTimeZone, formatDuration, renderReport } from "./render.js";

const NOW = Date.parse("2026-12-20T07:30:00Z");
const fixture = (night: string) => fileURLToPath(new URL(`../../test/fixtures/report/${night}-night.jsonl`, import.meta.url));

/** A data dir holding one sample night's run log (none for `empty`). */
function dataDirWith(night: string): string {
  const dataDir = tempDir();
  if (night !== "empty") copyFileSync(fixture(night), runLogPath(dataDir));
  return dataDir;
}

async function report(night: string, extra: Partial<Parameters<typeof generateReport>[0]> = {}) {
  return generateReport({ dataDir: dataDirWith(night), timeZone: "UTC", now: NOW, ...extra });
}

const section = (main: string, heading: string): string[] => {
  const lines = main.split("\n");
  const start = lines.indexOf(heading);
  const end = lines.findIndex((l, i) => i > start && (l.startsWith("## ") || l.startsWith("— ")));
  return lines.slice(start + 1, end).filter((l) => l.startsWith("- "));
};
/** The top of the report: everything before the first section. */
const glance = (main: string): string[] => {
  const lines = main.split("\n");
  const end = lines.findIndex((l) => l.startsWith("## ") || l.startsWith("Nothing needs you"));
  return lines.slice(0, end);
};
const AROUND = "## What went wrong around me";

describe("every sample night", () => {
  it.each(["good", "restart", "failed", "limit", "empty"])("%s: a glance of at most 12 lines, details folded away, same facts on every run", async (night) => {
    const dataDir = dataDirWith(night);
    const first = await generateReport({ dataDir, timeZone: "UTC", now: NOW });
    const again = await generateReport({ dataDir, timeZone: "UTC", now: NOW + 3_600_000 });
    expect(again.markdown).toBe(first.markdown);
    expect(again.facts).toEqual(first.facts);
    expect(glance(first.main).length).toBeLessThanOrEqual(12);
    expect(first.main).not.toContain("<details>");
    expect(first.markdown).toContain("\n---\n\n<details>");
    expect(first.details.match(/<details>/g)).toHaveLength(first.details.match(/<\/details>/g)?.length ?? 0);
    // an empty section is hidden, not shown as empty
    expect(first.main).not.toMatch(/^## .*\n\n(?:## |— )/m);
    expect(first.path).toBe(reportPath(dataDir, "2026-12-20"));
    expect(first.jsonPath).toBe(reportJsonPath(dataDir, "2026-12-20"));
    expect(readFileSync(first.path, "utf8")).toBe(first.markdown);
    expect(again.json.facts).toEqual(first.json.facts);
    const writtenJson = JSON.parse(readFileSync(first.jsonPath, "utf8")) as Record<string, unknown>;
    expect(writtenJson).toEqual(again.json);
    expect(writtenJson["schema"]).toBe(MORNING_REPORT_SCHEMA);
    expect(writtenJson["date"]).toBe(first.date);
    expect(first.markdown).not.toContain("AI-written)_");
    expect(first.posted).toBe(false);
  });
});

describe("a good night", () => {
  it("counts the fixes, lists the repaired gate rejection, and links the PRs", async () => {
    const r = await report("good");
    expect(r.facts.fixJobs.map((j) => [j.jobId, j.repo, j.rule, j.result, j.rounds, j.prNumber, j.gates.map((g) => g.status)])).toEqual([
      ["sonar-fix:shop:AY-1", "shop", "typescript:S2259", "passed", 1, 7, ["OK"]],
      ["sonar-fix:api:AY-2", "api", "typescript:S5332", "passed", 2, 3, ["ERROR", "OK"]],
    ]);
    expect(r.facts).toMatchObject({
      night: "2026-12-19",
      start: Date.parse("2026-12-20T01:00:00.000Z"),
      end: Date.parse("2026-12-20T02:58:10.000Z"),
      ending: "clean",
      budget: { used: 3, max: 20 },
      models: ["claude-plan/claude-sonnet-5-5"],
      durableRuns: [{ runId: "durable_run_good", status: "succeeded" }],
      restarts: [],
      limits: [],
      unreadable: 0,
    });
    expect(r.main).toContain("**A clean night.** I tried 2 SonarQube issues; 2 PRs are ready to review.");
    expect(glance(r.main).filter((l) => l.startsWith("- "))).toEqual([
      "- On shift 01:00–02:58 (1h 58m), times are UTC. Used 3 of 20 Tirion runs.",
      "- **2** PRs opened · **0** your call · **0** runs lost",
      "- **Look first:** [PR #3](https://github.com/acme/api/pull/3) · Using http protocol is insecure, in `src/auth.ts:12`. High risk by path: sign-in and keys.",
    ]);
    expect(r.details).toContain("- 01:00: checked SonarQube for shop: 12 open issues, picked the top 1.\n- 01:01: checked SonarQube for api: 4 open issues, picked the top 1.");
    expect(r.details).toContain("- 02:41: SonarQube rejected my fix for typescript:S5332 in api. I repaired it on round 2.");
    for (const hidden of ["## What I got wrong", AROUND, "## What a human did", "## Needs you", "## For you to decide"]) expect(r.main).not.toContain(hidden);
    expect(section(r.main, "## Ready to review (2)")).toEqual([
      "- Using http protocol is insecure · [PR #3](https://github.com/acme/api/pull/3) · api `src/auth.ts:12` · **high risk: sign-in and keys**",
      '- TypeError can be thrown as "item" might be null here · [PR #7](https://github.com/acme/shop/pull/7) · shop `src/cart.ts:88`',
    ]);
    expect(r.markdown).not.toMatch(/\bfixed\b/);
    expect(r.details).toContain("| api | typescript:S5332: Using http protocol is insecure. Use https instead. | 2 | ERROR → OK | ready to review | [PR #3](https://github.com/acme/api/pull/3) |");
    expect(r.details).toContain("- Omega durable run: `durable_run_good` (succeeded)");
    expect(r.details).toContain("- Tirion runs used: 3 of 20");
  });

  it("shows times in the chosen time zone", async () => {
    const r = await report("good", { timeZone: "Europe/Berlin" });
    expect(r.details).toContain("- 03:41: SonarQube rejected my fix");
    expect(r.main).toContain("times are Europe/Berlin.");
  });
});

describe("decisions for a human", () => {
  it("lists one row each with the start of the reason, and the whole of it in the details, both marked", () => {
    const lines = Array.from({ length: 7 }, (_, i) => ({
      kind: "step" as const,
      at: "2026-12-20T02:00:00.000Z",
      jobId: `sonar-fix:shop:K${i}`,
      step: "done",
      outcome: "needs human",
      durationMs: 0,
      model: null,
      sessionId: null,
      prNumber: null,
      gateStatus: null,
      data: { repo: "shop", rule: `ts:S${i}`, needs_human: { reason: `why ${i}. And more.`, options: ["a"] } },
    }));
    const r = renderReport(nightFacts(lines), { timeZone: "UTC", now: NOW });
    expect(section(r.main, "## For you to decide (7)")).toHaveLength(7);
    expect(r.main).toContain('**Look first:** the 7 questions under "For you to decide".');
    expect(r.main).toContain("- **SonarQube issue ts:S6** · no PR · why 6. _(AI-written)_\n");
    expect(r.details).toContain("- **ts:S6 in shop**: why 6. And more. Options: (1) a _(AI-written)_ No PR.");
  });
});

describe("a night with a kill and a restart", () => {
  it("says when I went down, which step I resumed from, and that nothing ran twice", async () => {
    const r = await report("restart");
    expect(r.facts.restarts).toEqual([
      {
        downAt: Date.parse("2026-12-20T01:12:00.000Z"),
        upAt: Date.parse("2026-12-20T01:13:00.000Z"),
        jobs: [{ jobId: "sonar-fix:shop:AY-1", resumedStep: { step: "test-0", index: 3, count: 14 }, compensated: [], repeated: [] }],
      },
    ]);
    expect(r.json.facts.restarts).toEqual([
      {
        downAt: Date.parse("2026-12-20T01:12:00.000Z"),
        downAtIso: "2026-12-20T01:12:00.000Z",
        upAt: Date.parse("2026-12-20T01:13:00.000Z"),
        upAtIso: "2026-12-20T01:13:00.000Z",
        jobs: [{ jobId: "sonar-fix:shop:AY-1", resumedStep: { step: "test-0", index: 3, count: 14 }, compensated: [], repeated: [] }],
      },
    ]);
    expect(r.facts.unreadable).toBe(1);
    expect(r.facts.durableRuns).toEqual([{ runId: "durable_run_r", status: "succeeded" }]);
    expect(r.details).toContain(
      "- 01:12: I was killed. 01:13: picked up the fix for typescript:S2259 in shop again from step 3 of 14, nothing done twice.",
    );
    // the torn line is admitted, not hidden; neither is my own mistake
    expect(section(r.main, AROUND)).toEqual([
      '- **I was killed and started again**, 01:12–01:13: I picked up the fix for "TypeError can be thrown as "item" might be null here" in shop again from step 3 of 14, nothing done twice.',
      "- **1 line of my log couldn't be read**: Probably cut off by a kill, so this report may miss something.",
    ]);
    expect(r.main).not.toContain("## What I got wrong");
    expect(r.details).toContain("- Restarts recovered: 1");
  });

  it("admits a step that ran twice", () => {
    const step = (at: string, name: string) =>
      ({ kind: "step", at, jobId: "sonar-fix:shop:K", step: name, outcome: "ok", durationMs: 0, model: null, sessionId: null, prNumber: null, gateStatus: null, stepIndex: 3, stepCount: 14 }) as const;
    const start = (at: string, recoveredJobs: string[]) =>
      ({ kind: "worker-start", at, workerId: "w", night: "2026-12-19", recoveredJobs, budgetUsed: 0, budgetMax: 5 }) as const;
    const lines: RunLogLine[] = [start("2026-12-20T01:00:00Z", []), step("2026-12-20T01:01:00Z", "test-0"), start("2026-12-20T01:02:00Z", ["sonar-fix:shop:K"]), step("2026-12-20T01:03:00Z", "test-0")];
    const r = renderReport(nightFacts(lines), { timeZone: "UTC", now: NOW });
    expect(r.details).toContain("- 01:01: I was killed. 01:02: picked up the fix for K in shop again from step 3 of 14; test-0 ran twice.");
    expect(section(r.main, "## What I got wrong")).toContain("- After the restart at 01:02, test-0 of the fix for SonarQube issue K in shop ran twice.");
    // the log stops without a sign-off, and the report says so
    expect(section(r.main, AROUND)).toContain("- **My log stops without a sign-off**, 01:03: I was probably killed and not restarted, so anything after that is missing.");
    expect(section(r.main, "## Needs you")).toContain("- Check whether the worker is still running: it never signed off.");
  });
});

describe("a night where everything failed", () => {
  it("lists every failure plainly, with no PR to praise", async () => {
    const r = await report("failed");
    expect(r.main).toContain("**A rough night.** I tried");
    expect(r.main).toContain("0 PRs are ready to review.");
    expect(section(r.main, "## What I got wrong")).toEqual([
      "- **TypeError can be thrown as \"item\" might be null here** in shop (`src/cart.ts:88`): SonarQube still rejected it after 3 rounds (new_coverage 52.0 (LT 80)). I closed [PR #4](https://github.com/acme/shop/pull/4) and kept the branch.",
      "- **Refactor this function to reduce its Cognitive Complexity from 38 to the 15 allowed** in shop (`src/cart.ts:40`): the tests still failed after 3 rounds, so I never opened a PR.",
    ]);
    // what the outside world did to me is not my mistake
    expect(section(r.main, AROUND)).toEqual([
      expect.stringMatching(/^- \*\*The fix for SonarQube issue AY-4 in shop failed: I couldn't sign in to git\*\*, .*: The error text is in its incident card\.$/),
      expect.stringMatching(/^- \*\*SonarQube gave no verdict in time on 1 PR\*\*, .*: #5\. It is open, but unchecked\.$/),
    ]);
    expect(r.main).not.toContain("exit 128");
    expect(r.details).toContain("- Error text: `git fetch failed (exit 128): fatal: could not read Username for 'https://github.com'`");
    const timedOut = r.json.facts.fixJobs.flatMap((j) => j.gates).filter((g) => g.status === "TIMEOUT");
    expect(timedOut.map((g) => g.newIssues)).toEqual([null]);
    expect(section(r.main, "## Needs you")).toEqual([
      "- Check [PR #5](https://github.com/acme/shop/pull/5) by hand: no gate verdict.",
      "- Decide on the closed [PR #4](https://github.com/acme/shop/pull/4): finish it by hand, or delete the branch.",
      "- Decide whether to re-queue the 1 failed job.",
    ]);
    expect(r.main).not.toContain("## Ready to review");
    expect(r.details).toContain("| shop | AY-4 | — | — | failed | — |");
    expect(r.details).toContain("| shop | typescript:S1854: Remove this useless assignment to variable \"total\". | 1 | TIMEOUT | gate never answered | [PR #5](https://github.com/acme/shop/pull/5) |");
    expect(r.details).toMatch(/\| typescript:S3776: Refactor this function to reduce its Cognitive [^|]{5,}… \| 3 \|/);
    expect(openerFacts(r.facts)).toMatchObject({ failed: 2, gate_never_answered: 1 });
  });

  it("moves a long list of mistakes below the divider instead of growing the main report", () => {
    const lines: RunLogLine[] = Array.from({ length: 8 }, (_, i) => ({
      kind: "step" as const, at: `2026-12-20T01:0${i}:00Z`, jobId: `sonar-fix:shop:K${i}`, step: "done", outcome: "tests failing",
      durationMs: 0, model: null, sessionId: null, prNumber: null, gateStatus: null,
    }));
    const r = renderReport(nightFacts(lines), { timeZone: "UTC", now: NOW });
    expect(section(r.main, "## What I got wrong")).toHaveLength(MAX_LIST + 1);
    expect(r.main).toContain('…and 3 more under "Everything I got wrong" below.');
    expect(r.details).toContain("<summary>Everything I got wrong (8)</summary>");
    expect(r.details.match(/: the tests still failed, so I never opened a PR\./g)).toHaveLength(8);
  });

  it("makes one incident of one cause, and keeps different causes apart", () => {
    const failed = (i: number, reason: string): RunLogLine => ({ kind: "job-outcome", at: `2026-12-20T01:0${i}:00Z`, jobId: `sonar-fix:shop:K${i}`, outcome: "failed", reason });
    const lines = [failed(0, "fix-0: no answer after 13s · try again"), failed(1, "fix-1: no answer after 21s"), failed(2, "git failed (exit 1)"), failed(3, "git failed (exit 128)")];
    const r = renderReport(nightFacts(lines), { timeZone: "UTC", now: NOW });
    expect(section(r.main, AROUND)).toEqual([
      "- **2 fixes failed (same error each time)**, 01:00–01:01: The error text is in its incident card.",
      "- **The fix for SonarQube issue K2 in shop failed**, 01:02: The error text is in its incident card.",
      "- **The fix for SonarQube issue K3 in shop failed**, 01:03: The error text is in its incident card.",
    ]);
    expect(r.details).toContain("- Error text (the first one): `fix-0: no answer after 13s · try again`");
    expect(r.details).toContain("- Error text: `git failed (exit 128)`");
  });
});

describe("an empty night", () => {
  it("says nothing ran instead of inventing a night", async () => {
    const r = await report("empty");
    expect(r.facts).toMatchObject({ lines: 0, fixJobs: [], ending: "unknown", start: undefined });
    expect(r.main).toBe(
      "# Morning report, 2026-12-20\n\n**Nothing ran.** My log for this night is empty, so there's nothing to hand over.\n\nNothing needs you this morning. The coffee's all yours.\n\n— your night shift",
    );
    expect(r.details).toContain("- Omega durable run: none recorded");
    expect(r.date).toBe("2026-12-20");
  });
});

describe("a night with a usage-limit wait", () => {
  it("reports how long each wait took, the fallback and the spent budget", async () => {
    const r = await report("limit");
    expect(r.facts.limits).toEqual([
      {
        jobId: "sonar-fix:shop:AY-1",
        at: Date.parse("2026-12-20T01:05:00.100Z"),
        times: 2,
        model: "claude-plan/claude-sonnet-5-5",
        reason: "fix-0: usage limit: You've hit your usage limit for claude-sonnet-5-5",
        until: Date.parse("2026-12-20T01:45:00.000Z"),
        resumedAt: Date.parse("2026-12-20T01:45:00.000Z"),
      },
      {
        jobId: "sonar-fix:shop:AY-2",
        at: Date.parse("2026-12-20T01:09:00.100Z"),
        times: 1,
        model: "claude-plan/claude-sonnet-5-5",
        reason: "fix-0: usage limit: You've hit your usage limit for claude-sonnet-5-5; resets at 2026-12-20T06:00:00Z",
        until: Date.parse("2026-12-20T01:54:00.100Z"),
        resumedAt: Date.parse("2026-12-20T01:54:00.000Z"),
      },
    ]);
    expect(r.facts.fallbacks).toEqual([
      { jobId: "sonar-fix:shop:AY-2", at: Date.parse("2026-12-20T01:54:00.000Z"), model: "google/gemini-3.8-flash", limitedForMs: 2_699_900 },
    ]);
    expect(r.facts.holds.map((h) => h.jobId)).toEqual(["sonar-fix:shop:AY-3"]);
    expect(r.main).toContain("**A bad night.** The run budget ran out at 03:30.");
    expect(section(r.main, AROUND)).toEqual([
      "- **The run budget ran out**, 03:30: 2 of 2 Tirion runs were used, so 1 fix had to wait and I started no new ones.",
      "- **Hit the usage limit on claude-plan/claude-sonnet-5-5**, 01:05–01:54: 2 jobs had to wait, the longest for 45 min. I switched 1 of them to google/gemini-3.8-flash.",
    ]);
    expect(r.details.split("\n").filter((l) => /^- \d\d:\d\d: /.test(l))).toEqual([
      "- 01:00: checked SonarQube for shop: 3 open issues, picked the top 3.",
      "- 01:05: hit the usage limit on claude-plan/claude-sonnet-5-5 (2 times) during the fix for typescript:S2259 in shop; waited 40 min, then carried on.",
      "- 01:09: hit the usage limit on claude-plan/claude-sonnet-5-5 during the fix for typescript:S5332 in shop; waited 45 min, then carried on.",
      "- 01:54: still limited after 45 min, so I switched the fix for typescript:S5332 in shop to google/gemini-3.8-flash.",
      "- 03:30: used up tonight's budget of 2 Tirion runs; 1 fix job had to wait.",
    ]);
    expect(section(r.main, "## Needs you")).toContain("- 1 fix job is still waiting in the queue; it runs when the worker next starts.");
    expect(r.details).toContain("- Models: claude-plan/claude-sonnet-5-5, google/gemini-3.8-flash");
  });

  it("reports when fallback budget is used up and jobs wait for the Claude limit to reset", () => {
    const lines: RunLogLine[] = [
      {
        kind: "worker-start",
        at: "2026-12-20T01:00:00Z",
        workerId: "w",
        night: "2026-12-19",
        recoveredJobs: [],
        budgetUsed: 12,
        budgetMax: 80,
        fallbackBudgetUsed: 10,
        fallbackBudgetMax: 10,
      },
      {
        kind: "job-outcome",
        at: "2026-12-20T02:00:00Z",
        jobId: "sonar-fix:shop:K1",
        outcome: "limited",
        reason: "fix-0: usage limit",
        until: "2026-12-20T06:00:00Z",
        why: "fallback budget used up (10/10), waiting for the Claude limit to reset",
      },
    ];
    const r = renderReport(nightFacts(lines), { timeZone: "UTC", now: NOW });
    expect(r.main).toContain("Fallback budget used up (10/10), waiting for the Claude limit to reset.");
    expect(r.details).toContain("- Fallback runs used: 10 of 10");
  });

  it("a wait still open when the log ends is reported as still waiting", () => {
    const lines: RunLogLine[] = [
      { kind: "job-outcome", at: "2026-12-20T04:05:00Z", jobId: "sonar-fix:shop:K", outcome: "limited", reason: "usage limit", until: "2026-12-20T04:20:00Z" },
      { kind: "job-outcome", at: "2026-12-20T04:06:00Z", jobId: "sonar-fix:shop:J", outcome: "limited", reason: "usage limit" },
    ];
    const r = renderReport(nightFacts(lines), { timeZone: "UTC", now: NOW });
    expect(r.main).toContain("2 still waiting when the log ends.");
    expect(r.details).toContain("- 04:05: hit the usage limit on my model during the fix for K in shop; still waiting when the log ends (until 04:20).");
    expect(r.details).toContain("- 04:06: hit the usage limit on my model during the fix for J in shop; still waiting when the log ends.");
  });

  it("collapses the same hold into one row with a count", () => {
    const lines: RunLogLine[] = Array.from({ length: 9 }, (_, i) => ({
      kind: "job-outcome" as const,
      at: `2026-12-20T02:0${i}:00Z`,
      jobId: `sonar-fix:shop:K${i}`,
      outcome: "held" as const,
      reason: "queue paused",
    }));
    const r = renderReport(nightFacts(lines), { timeZone: "UTC", now: NOW });
    expect(section(r.main, AROUND)).toEqual(["- **Held 9 jobs**, 02:00–02:08: queue paused."]);
    expect(r.details.match(/: held the fix for K\d in shop: queue paused\./g)).toHaveLength(9);
  });
});

describe("selecting a night", () => {
  it("reports the latest night by default, or the one asked for", () => {
    const start = (at: string, night: string) => ({ kind: "worker-start", at, workerId: "w", night, recoveredJobs: [], budgetUsed: 0, budgetMax: 1 }) as const;
    const lines: RunLogLine[] = [start("2026-12-19T01:00:00Z", "2026-12-18"), start("2026-12-20T01:00:00Z", "2026-12-19")];
    expect(selectNight(lines).lines).toHaveLength(1);
    expect(selectNight(lines, "2026-12-18").lines).toHaveLength(2);
    expect(selectNight(lines, "2026-01-01").lines).toEqual([]);
    expect(nightFacts([], {}).night).toBeUndefined();
    expect(parseFixJobId("sonar-fix:shop:a:b")).toEqual({ repo: "shop", issueKey: "a:b" });
  });

  it("an error at the end is admitted", () => {
    const lines: RunLogLine[] = [
      { kind: "worker-start", at: "2026-12-20T01:00:00Z", workerId: "w", night: "2026-12-19", recoveredJobs: [], budgetUsed: 0, budgetMax: 1 },
      { kind: "worker-end", at: "2026-12-20T01:30:00Z", workerId: "w", ok: false, budgetUsed: 0, budgetMax: 1, error: "queue file corrupt" },
    ];
    const r = renderReport(nightFacts(lines), { timeZone: "UTC", now: NOW });
    expect(section(r.main, AROUND)).toEqual(["- **I stopped on an error**, 01:30: The error text is in its incident card."]);
    expect(r.details).toContain("- Error text: `queue file corrupt`");
  });

  it("reads a log written before `kind` existed and counts junk lines", () => {
    const path = join(tempDir(), "run-log.jsonl");
    writeFileSync(path, '{"at":"2026-12-20T01:00:00Z","jobId":"x","step":"s","outcome":"ok","durationMs":0}\n[1]\n{"at":3}\n{"at":"x"}\nnot json\n');
    const { lines, unreadable } = readRunLog(path);
    expect(lines.map((l) => l.kind)).toEqual(["step"]);
    expect(unreadable).toBe(4);
  });
});

describe("Discord", () => {
  const capture = () => {
    const sent: { url: string; body: string }[] = [];
    const fetch: PostFetch = async (url, init) => {
      sent.push({ url, body: init.body });
      return { ok: true, status: 204 };
    };
    return { sent, fetch };
  };

  const CARD: DiscordEmbed = { title: "t", color: 1, description: "d", fields: [], footer: { text: "f" } };
  const SITE = "https://site.test/night/";

  it("posts one card built from the JSON it just wrote, and nothing else, when a webhook is set", async () => {
    const { sent, fetch } = capture();
    const messages: string[] = [];
    const r = await report("good", { discordWebhookUrl: "https://discord.test/hook/secret", siteUrl: SITE, discordFetch: fetch, log: (m) => void messages.push(m) });
    expect(r.posted).toBe(true);
    expect(sent).toHaveLength(1);
    const body = JSON.parse(sent[0]?.body ?? "{}") as { content: string; embeds: DiscordEmbed[]; allowed_mentions: unknown };
    expect(body).toEqual({ content: "", embeds: [discordCard(JSON.parse(readFileSync(r.jsonPath, "utf8")) as typeof r.json, { siteUrl: SITE })], allowed_mentions: { parse: [] } });
    expect(body.embeds[0]?.url).toBe(SITE);
    expect(messages.join("\n")).not.toContain("secret");
  });

  it("posts a card without a link or thumbnail when no site URL is configured", async () => {
    const { sent, fetch } = capture();
    await report("good", { discordWebhookUrl: "https://discord.test/hook/secret", discordFetch: fetch });
    const [card] = (JSON.parse(sent[0]?.body ?? "{}") as { embeds: DiscordEmbed[] }).embeds;
    expect(card).toBeDefined();
    expect(card).not.toHaveProperty("url");
    expect(card).not.toHaveProperty("thumbnail");
  });

  it("logs a failed post by status only, never the URL, and still writes the file", async () => {
    const messages: string[] = [];
    const r = await report("failed", {
      discordWebhookUrl: "https://discord.test/hook/secret",
      discordFetch: async () => ({ ok: false, status: 401 }),
      log: (m) => void messages.push(m),
    });
    expect(r.posted).toBe(false);
    expect(existsSync(r.path)).toBe(true);
    expect(messages).toContain("discord post failed: the webhook answered 401");
    await expect(postToDiscord("https://discord.test/hook/secret", CARD, () => Promise.reject(new Error("https://discord.test/hook/secret unreachable")))).rejects.toThrow(
      /^discord post failed: the webhook could not be reached$/,
    );
  });

  it("passes an AbortSignal timeout and reports timeouts without leaking the URL", async () => {
    let sawSignal = false;
    await postToDiscord(
      "https://discord.test/hook/secret",
      CARD,
      async (_url, init) => {
        sawSignal = init.signal instanceof AbortSignal;
        return { ok: true, status: 204 };
      },
      5_000,
    );
    expect(sawSignal).toBe(true);
    const timeoutError = Object.assign(new Error("The operation was aborted due to timeout: https://discord.test/hook/secret"), { name: "TimeoutError" });
    await expect(postToDiscord("https://discord.test/hook/secret", CARD, () => Promise.reject(timeoutError), 250)).rejects.toThrow(
      /^discord post failed: timed out after 250 ms$/,
    );
  });
});

describe("the AI-written opening line", () => {
  const runnerReplying = (finalText: string | null, exitCode = 0): TirionRunner => async () => ({
    exitCode,
    signal: null,
    stderr: "",
    stdout: JSON.stringify({ schema_version: 1, outcome: { status: exitCode === 0 ? "succeeded" : "failed" }, exit_code: exitCode, exit_classification: exitCode === 0 ? "success" : "failure", session_id: "s", final_text: finalText, error: "boom" }),
  });
  const model = { profile: "claude-plan", model: "claude-haiku-5-5" };

  it("is labelled, and the facts around it are unchanged", async () => {
    const { facts } = await report("good");
    const plain = renderReport(facts, { timeZone: "UTC", now: NOW });
    const opener = await aiOpener(facts, { runner: runnerReplying("\n  **Two for two** — smooth shift!\nsecond line"), model, stateDir: tempDir() });
    expect(opener).toBe("Two for two — smooth shift!");
    const withOpener = renderReport(facts, { timeZone: "UTC", now: NOW, opener: opener ?? "" });
    expect(withOpener.main).toContain("> Two for two — smooth shift! _(AI-written)_");
    expect(withOpener.main.replace("\n> Two for two — smooth shift! _(AI-written)_\n", "")).toBe(plain.main);
  });

  it("gets only counts, and the report works without it when the model fails", async () => {
    const { facts } = await report("good");
    expect(openerFacts(facts)).toEqual({
      issues_tried: 2, prs_ready_to_review: 2, rejected_by_gate: 0, repaired_after_gate_rejection: 1, failed: 0, restarts: 0, usage_limit_waits: 0, ending: "clean",
    });
    expect(await aiOpener(facts, { runner: runnerReplying("hi", 1), model, stateDir: tempDir() })).toBeUndefined();
    expect(await aiOpener(facts, { runner: () => Promise.reject(new Error("no tirion")), model, stateDir: tempDir() })).toBeUndefined();
    const r = await report("good", { opener: async () => undefined });
    expect(r.main).not.toContain("AI-written");
    expect(r.json.opener).toBeNull();
    const withJsonOpener = await report("good", { opener: async () => "Two for two!" });
    expect(withJsonOpener.json.opener).toBe("Two for two!");
    expect(cleanOpener(null)).toBeUndefined();
    expect(cleanOpener("**")).toBeUndefined();
    expect(cleanOpener("x".repeat(300))).toHaveLength(160);
  });
});

describe("the report command", () => {
  it("parses its flags", () => {
    expect(parseReportArgs(["--data", "d"], {})).toEqual({ dataDir: "d", timeZone: "UTC", configPath: "nightshift.yaml", aiOpener: false });
    expect(parseReportArgs(["--data", "d", "--night", "2026-12-19", "--tz", "Europe/London", "--config", "c", "--ai-opener", "--tirion-bin", "/t"], {})).toEqual({
      dataDir: "d", night: "2026-12-19", timeZone: "Europe/London", configPath: "c", aiOpener: true, tirionBin: "/t",
    });
    expect(parseReportArgs(["--data", "d", "--out", "o", "--human-actions", "h.jsonl"], {})).toMatchObject({ outDir: "o", humanActionsPath: "h.jsonl" });
    expect(parseReportArgs(["--data", "d"], { NIGHTSHIFT_TZ: "Asia/Tokyo" }).timeZone).toBe("Asia/Tokyo");
    expect(() => parseReportArgs(["--data", "d", "--night", "yesterday"], {})).toThrow("--night must be YYYY-MM-DD, got yesterday");
    expect(() => parseReportArgs(["--data", "d", "--tz", "Mars/Olympus"], {})).toThrow('unknown time zone "Mars/Olympus"');
    expect(checkTimeZone("UTC")).toBe("UTC");
  });

  it("regenerates from the stored log, posts when DISCORD_WEBHOOK_URL is set, and can ask for an opener", async () => {
    const dataDir = dataDirWith("good");
    const sent: string[] = [];
    const runner: TirionRunner = async (invocation) => {
      sent.push(invocation.args.join(" "));
      return { exitCode: 0, signal: null, stderr: "", stdout: JSON.stringify({ exit_code: 0, exit_classification: "success", session_id: "s", final_text: "Morning!" }) };
    };
    const r = await runReport(
      { dataDir, timeZone: "UTC", configPath: join(dataDir, "none.yaml"), aiOpener: true, night: "2026-12-19" },
      () => undefined,
      { env: { DISCORD_WEBHOOK_URL: " https://discord.test/h " }, now: () => NOW, discordFetch: async () => ({ ok: true, status: 204 }), tirionRunner: runner },
    );
    expect(r.posted).toBe(true);
    expect(r.main).toContain("> Morning! _(AI-written)_");
    expect(sent[0]).toContain("--build-provider-profile claude-plan --build-base-model claude-haiku-5-5");
  });
});

describe("formatDuration", () => {
  it("reads like a person", () => {
    expect(formatDuration(10_000)).toBe("under a minute");
    expect(formatDuration(41 * 60_000)).toBe("41 min");
    expect(formatDuration(125 * 60_000)).toBe("2h 05m");
  });
});

describe("worker run log", () => {
  it("a worker run writes start, outcome, durable-run and end lines, and the report with --report", async () => {
    const { parseWorkerArgs } = await import("../worker/args.js");
    const { runWorker } = await import("../worker/run.js");
    const dataDir = tempDir();
    mkdirSync(dataDir, { recursive: true });
    const args = parseWorkerArgs(["--data", dataDir, "--step-ms", "0", "--demo-job", "demo-1", "--exit-when-idle", "--report", "--config", join(dataDir, "none.yaml")]);
    await runWorker(args, () => undefined, { env: {} });
    const { lines } = readRunLog(runLogPath(dataDir));
    expect(lines.map((l) => (l.kind === "durable-run" ? `${l.kind}:${l.status}` : l.kind))).toEqual([
      "worker-start", "run-manifest", "durable-run:queued", "job-outcome", "durable-run:succeeded", "worker-end",
    ]);
    const facts = nightFacts(lines);
    expect(facts.otherJobs).toEqual([{ jobId: "demo-1", outcome: "done", error: undefined }]);
    expect(facts.ending).toBe("clean");
    const date = renderReport(facts, { timeZone: "UTC", now: NOW }).date;
    expect(readFileSync(reportPath(dataDir, date), "utf8")).toContain("- Other jobs run: 1");
    const writtenJson = JSON.parse(readFileSync(join(dataDir, "reports", `morning-${date}.json`), "utf8")) as Record<string, unknown>;
    expect(writtenJson["runLogHash"]).toMatch(/^[0-9a-f]{64}$/);
    const jsonFacts = writtenJson["facts"] as Record<string, unknown>;
    expect(jsonFacts["manifest"]).toMatchObject({ nodeVersion: process.version });
    const writtenMd = readFileSync(reportPath(dataDir, date), "utf8");
    expect(writtenMd).toContain(`Run log hash (SHA-256): \`${writtenJson["runLogHash"]}\``);
    expect(writtenMd).toContain(`Run manifest: Node ${process.version}`);
  }, 30_000);

  it("a worker that stops on an error signs off with it, so the report can admit it", async () => {
    const { parseWorkerArgs } = await import("../worker/args.js");
    const { runWorker } = await import("../worker/run.js");
    const dataDir = tempDir();
    const args = parseWorkerArgs(["--data", dataDir, "--job", join(dataDir, "missing.json"), "--config", join(dataDir, "none.yaml")]);
    await expect(runWorker(args, () => undefined, { env: {} })).rejects.toThrow("ENOENT");
    const facts = nightFacts(readRunLog(runLogPath(dataDir)).lines);
    expect(facts.ending).toBe("error");
    expect(facts.endError).toContain("ENOENT");
  });

  it("records every job outcome kind", async () => {
    const { outcomeEvent } = await import("../worker/run.js");
    const at = "2026-12-20T01:00:00.000Z";
    expect(outcomeEvent({ kind: "idle" }, at)).toBeUndefined();
    expect(outcomeEvent({ kind: "limited", jobId: "j", reason: "r", until: 0, why: "w" }, at)).toEqual({
      kind: "job-outcome", at, jobId: "j", outcome: "limited", reason: "r", until: "1970-01-01T00:00:00.000Z", why: "w",
    });
    expect(outcomeEvent({ kind: "held", jobId: "j", reason: "r", until: 0 }, at)).toMatchObject({ outcome: "held", until: "1970-01-01T00:00:00.000Z" });
    expect(outcomeEvent({ kind: "failed", jobId: "j", error: "e" }, at)).toEqual({ kind: "job-outcome", at, jobId: "j", outcome: "failed", reason: "e" });
  });
});

describe("gate rejection story on failed jobs and real Rounds column", () => {
  it("tells the gate rejection condition, repair action and ending even when the job later failed, and counts real rounds", async () => {
    const dataDir = tempDir();
    const lines: RunLogLine[] = [
      { kind: "worker-start", at: "2026-12-20T01:00:00Z", workerId: "w", night: "2026-12-19", recoveredJobs: [], budgetUsed: 0, budgetMax: 20 },
      { kind: "step", at: "2026-12-20T01:01:00Z", jobId: "sonar-fix:shop:K1", step: "worktree", outcome: "ok", durationMs: 10, model: null, sessionId: null, prNumber: null, gateStatus: null, data: { repo: "shop", issue: "K1", rule: "ts:S1", message: "msg", file: "src/a.ts:10" } },
      { kind: "step", at: "2026-12-20T01:05:00Z", jobId: "sonar-fix:shop:K1", step: "fix-0", outcome: "ok", durationMs: 10, model: "claude-plan/claude-sonnet-5-5", sessionId: "s1", prNumber: null, gateStatus: null, data: { round: 0 } },
      { kind: "step", at: "2026-12-20T01:06:00Z", jobId: "sonar-fix:shop:K1", step: "test-0", outcome: "ok", durationMs: 10, model: null, sessionId: "s1", prNumber: null, gateStatus: null, data: { round: 0, passed: true, exit_code: 0 } },
      { kind: "step", at: "2026-12-20T01:07:00Z", jobId: "sonar-fix:shop:K1", step: "pr-0", outcome: "ok", durationMs: 10, model: null, sessionId: "s1", prNumber: 12, gateStatus: null, data: { round: 0, pr_url: "https://github.com/acme/shop/pull/12", reused: false } },
      { kind: "step", at: "2026-12-20T01:12:00Z", jobId: "sonar-fix:shop:K1", step: "gate-0", outcome: "ok", durationMs: 10, model: null, sessionId: "s1", prNumber: 12, gateStatus: "ERROR", data: { round: 0, failing: ["new_coverage 53.3 (LT 80)"], new_issues: 0 } },
      { kind: "step", at: "2026-12-20T01:15:00Z", jobId: "sonar-fix:shop:K1", step: "fix-1", outcome: "ok", durationMs: 10, model: "claude-plan/claude-sonnet-5-5", sessionId: "s1", prNumber: 12, gateStatus: null, data: { round: 1 } },
      { kind: "step", at: "2026-12-20T01:16:00Z", jobId: "sonar-fix:shop:K1", step: "test-1", outcome: "ok", durationMs: 10, model: null, sessionId: "s1", prNumber: 12, gateStatus: null, data: { round: 1, passed: true, exit_code: 0 } },
      { kind: "step", at: "2026-12-20T01:17:00Z", jobId: "sonar-fix:shop:K1", step: "pr-1", outcome: "failed", durationMs: 10, model: null, sessionId: "s1", prNumber: 12, gateStatus: null, error: "git push rejected" },
      { kind: "job-outcome", at: "2026-12-20T01:17:01Z", jobId: "sonar-fix:shop:K1", outcome: "failed", reason: "git push rejected" },
      { kind: "worker-end", at: "2026-12-20T01:17:05Z", workerId: "w", ok: true, budgetUsed: 2, budgetMax: 20 },
    ];
    writeFileSync(runLogPath(dataDir), lines.map((l) => JSON.stringify(l)).join("\n") + "\n");
    const r = await generateReport({ dataDir, timeZone: "UTC", now: NOW });
    expect(r.facts.fixJobs[0]?.rounds).toBe(2);
    expect(r.facts.fixJobs[0]?.gateStory).toBe(
      "SonarQube rejected round 1: coverage on new code 53.3%, needs 80%; round 2 patched and passed tests, push/PR failed (git push rejected); ended failed",
    );
    expect(r.details).toContain("| shop | ts:S1: msg | 2 | ERROR | failed | [PR #12](https://github.com/acme/shop/pull/12) |");
    expect(r.details).toContain("SonarQube rejected round 1: coverage on new code 53.3%, needs 80%; round 2 patched and passed tests, push/PR failed (git push rejected); ended failed.");
    expect(r.main).toContain("SonarQube rejected round 1: coverage on new code 53.3%, needs 80%");
    expect(r.json.facts.fixJobs[0]?.rounds).toBe(2);
    expect(r.json.facts.fixJobs[0]?.gateStory).toContain("coverage on new code 53.3%, needs 80%");
    expect(existsSync(onboardingPath(dataDir))).toBe(true);
  });
});

describe("claims, contradictions and onboarding in morning report", () => {
  it("reports checked/verified/unverified claims, contradictions, wrong claims, and onboarding.md", async () => {
    const dataDir = tempDir();
    const earlier = {
      source: "module",
      target: "src/a.ts",
      subject: "a.unit",
      property: "unit",
      value: "cents",
      file: "src/a.ts",
      line: 1,
      quote: "const u = 'cents'",
      status: "verified",
      cited: true,
      refuted: false,
      reason: "confirmed",
    };
    const nowWrong = { ...earlier, status: "unverified", refuted: true, reason: "disproved at src/a.ts:1" };
    const docSide = {
      source: "doc",
      target: "README.md",
      subject: "cart.total",
      property: "unit",
      value: "dollars",
      file: "README.md",
      line: 2,
      quote: "amounts are dollars",
      status: "unverified",
      cited: true,
      refuted: true,
      reason: "disproved at src/cart.ts:5",
    };
    const codeSide = {
      source: "module",
      target: "src/cart.ts",
      subject: "cart.total",
      property: "unit",
      value: "cents",
      file: "src/cart.ts",
      line: 5,
      quote: "return cents;",
      status: "verified",
      cited: true,
      refuted: false,
      reason: "confirmed",
    };
    const lines: RunLogLine[] = [
      { kind: "worker-start", at: "2026-12-19T01:00:00Z", workerId: "w", night: "2026-12-18", recoveredJobs: [], budgetUsed: 0, budgetMax: 10 },
      { kind: "step", at: "2026-12-19T01:05:00Z", jobId: "map:shop:2026-12-18:module:src/a.ts", step: "verify", outcome: "ok", durationMs: 10, model: null, sessionId: null, prNumber: null, gateStatus: null, data: { repo: "shop", target: "src/a.ts", claims: [earlier] } },
      { kind: "worker-start", at: "2026-12-20T01:00:00Z", workerId: "w", night: "2026-12-19", recoveredJobs: [], budgetUsed: 0, budgetMax: 10 },
      { kind: "step", at: "2026-12-20T01:05:00Z", jobId: "map:shop:2026-12-19:module:src/a.ts", step: "verify", outcome: "ok", durationMs: 10, model: null, sessionId: null, prNumber: null, gateStatus: null, data: { repo: "shop", target: "src/a.ts", claims: [nowWrong] } },
      { kind: "step", at: "2026-12-20T01:10:00Z", jobId: "map:shop:2026-12-19:doc:README.md", step: "verify", outcome: "ok", durationMs: 10, model: null, sessionId: null, prNumber: null, gateStatus: null, data: { repo: "shop", target: "README.md", claims: [docSide] } },
      { kind: "step", at: "2026-12-20T01:15:00Z", jobId: "map:shop:2026-12-19:module:src/cart.ts", step: "verify", outcome: "ok", durationMs: 10, model: null, sessionId: null, prNumber: null, gateStatus: null, data: { repo: "shop", target: "src/cart.ts", claims: [codeSide] } },
      { kind: "worker-end", at: "2026-12-20T01:20:00Z", workerId: "w", ok: true, budgetUsed: 0, budgetMax: 10 },
    ];
    writeFileSync(runLogPath(dataDir), lines.map((l) => JSON.stringify(l)).join("\n") + "\n");
    const r = await generateReport({ dataDir, timeZone: "UTC", now: NOW });
    expect(r.details).toContain("- Claims checked: 3 (1 verified, 2 unverified)");
    expect(section(r.main, "## Docs and code that disagree")).toEqual(["- 1 place to correct, from 3 checked claims. I open no PR for these."]);
    expect(r.details).toContain(
      '- The docs say cart.total unit is dollars (`README.md:2`). The code does "return cents;" (`src/cart.ts:5`). _(AI-written)_',
    );
    expect(section(r.main, "## What I got wrong")).toEqual([
      "- I had verified a.unit · unit = cents (`src/a.ts:1`); disproved at src/a.ts:1. _(AI-written)_",
    ]);
    expect(r.json.facts.claims.checked).toBe(3);
    expect(r.json.facts.claims.verified).toBe(1);
    expect(r.json.facts.claims.unverifiedCount).toBe(2);
    expect(r.json.facts.claims.contradictions).toHaveLength(1);
    expect(r.json.facts.claims.wrong).toHaveLength(1);
    const onboard = readFileSync(r.onboardingPath, "utf8");
    // the checked sections hold only what passed; a claim that failed is shown, labelled, in the last section
    const [checked = "", notVerified = ""] = onboard.split("## 6. Not verified");
    expect(checked).toContain("cart.total · unit: cents (`src/cart.ts:5`)");
    expect(checked).not.toContain("amounts are dollars");
    expect(checked).not.toContain("a.unit");
    expect(notVerified).toContain("Not verified: ");
  });
});

describe("handover page for every run", () => {
  const root = fileURLToPath(new URL("../../", import.meta.url));

  it("writes the page folder with index.html, app.js, assets and that night's data regardless of cwd", async () => {
    const dataDir = dataDirWith("good");
    const messages: string[] = [];
    const prevCwd = process.cwd();
    const otherCwd = tempDir();
    let r: Awaited<ReturnType<typeof generateReport>>;
    try {
      process.chdir(otherCwd);
      r = await generateReport({ dataDir, timeZone: "UTC", now: NOW, log: (m) => void messages.push(m) });
    } finally {
      process.chdir(prevCwd);
    }
    const pageDir = reportSiteDir(dataDir, r.date);
    expect(r.siteDir).toBe(pageDir);
    expect(messages).toContain(`handover page written to ${join(pageDir, "index.html")}`);
    for (const file of ["index.html", "style.css", "app.js", "report-data.js", "scene.js", "morning-report.md", "onboarding.md", "onboarding.html"]) {
      expect(existsSync(join(pageDir, file)), file).toBe(true);
    }
    expect(readFileSync(join(pageDir, "app.js"), "utf8")).toBe(readFileSync(join(root, "site", "app.js"), "utf8"));
    expect(readFileSync(join(pageDir, "index.html"), "utf8")).toBe(readFileSync(join(root, "site", "index.html"), "utf8"));
    expect(readFileSync(join(pageDir, "style.css"), "utf8")).toBe(readFileSync(join(root, "site", "style.css"), "utf8"));
    expect(existsSync(join(pageDir, "assets", "scene.svg"))).toBe(true);
    expect(existsSync(join(pageDir, "assets", "fonts", "CourierPrime-Regular.ttf"))).toBe(true);
    expect(existsSync(join(pageDir, "assets", "william", "neutral-1.svg"))).toBe(true);
    const png = readFileSync(join(pageDir, "assets", "william-card.png"));
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([256, 256]);
    const reportData = readFileSync(join(pageDir, "report-data.js"), "utf8");
    expect(reportData).toContain(`"date":"${r.date}"`);
    expect(reportData).toContain('"prNumber":3');
    expect(reportData).toContain('window.NIGHTSHIFT_LINKS = {"report":"morning-report.md","onboarding":"onboarding.html"};');
    expect(readFileSync(join(pageDir, "morning-report.md"), "utf8")).toBe(r.markdown);
  });

  it("replaces an earlier page for the same date without deleting anything outside site-<date>/", async () => {
    const dataDir = dataDirWith("good");
    const first = await generateReport({ dataDir, timeZone: "UTC", now: NOW });
    const pageDir = reportSiteDir(dataDir, first.date);
    const staleInPage = join(pageDir, "old-file.txt");
    const siblingReport = join(dataDir, "reports", "morning-2026-12-19.md");
    const otherSite = join(dataDir, "reports", "site-2026-12-19");
    mkdirSync(otherSite, { recursive: true });
    writeFileSync(staleInPage, "stale");
    writeFileSync(siblingReport, "keep me");
    writeFileSync(join(otherSite, "index.html"), "keep other night");

    await generateReport({ dataDir, timeZone: "UTC", now: NOW + 60_000 });
    expect(existsSync(staleInPage)).toBe(false);
    expect(existsSync(join(pageDir, "index.html"))).toBe(true);
    expect(readFileSync(siblingReport, "utf8")).toBe("keep me");
    expect(readFileSync(join(otherSite, "index.html"), "utf8")).toBe("keep other night");
  });

  it("still writes reports, posts to Discord, and logs one line when the handover page cannot be made", async () => {
    const dataDir = dataDirWith("good");
    const messages: string[] = [];
    const sent: string[] = [];
    const r = await generateReport({
      dataDir,
      timeZone: "UTC",
      now: NOW,
      siteSourceDir: join(tempDir(), "missing-site"),
      discordWebhookUrl: "https://discord.test/hook/secret",
      discordFetch: async (_url, init) => {
        sent.push(init.body);
        return { ok: true, status: 204 };
      },
      log: (m) => void messages.push(m),
    });
    expect(r.siteDir).toBeUndefined();
    expect(existsSync(r.path)).toBe(true);
    expect(existsSync(r.jsonPath)).toBe(true);
    expect(existsSync(r.onboardingPath)).toBe(true);
    expect(r.posted).toBe(true);
    expect(sent).toHaveLength(1);
    const failLines = messages.filter((m) => m.startsWith("handover page not written: "));
    expect(failLines).toHaveLength(1);
    expect(failLines[0]).not.toContain("\n");

    // Also survives a dynamic import() failure (for example when a devDependency is missing).
    vi.resetModules();
    vi.doMock("@resvg/resvg-js", () => ({
      get Resvg() {
        throw new Error("Cannot find package '@resvg/resvg-js'\nsecond line");
      },
    }));
    try {
      const { generateReport: generateWithBrokenImport } = await import("./generate.js");
      const importMsgs: string[] = [];
      const importSent: string[] = [];
      const r2 = await generateWithBrokenImport({
        dataDir: dataDirWith("good"),
        timeZone: "UTC",
        now: NOW,
        discordWebhookUrl: "https://discord.test/hook/secret",
        discordFetch: async (_url, init) => {
          importSent.push(init.body);
          return { ok: true, status: 204 };
        },
        log: (m) => void importMsgs.push(m),
      });
      expect(r2.siteDir).toBeUndefined();
      expect(existsSync(r2.path)).toBe(true);
      expect(existsSync(r2.jsonPath)).toBe(true);
      expect(existsSync(r2.onboardingPath)).toBe(true);
      expect(r2.posted).toBe(true);
      expect(importSent).toHaveLength(1);
      const importFailLines = importMsgs.filter((m) => m.startsWith("handover page not written: "));
      expect(importFailLines).toHaveLength(1);
      expect(importFailLines[0]).not.toContain("\n");
      expect(importFailLines[0]).toContain("@resvg/resvg-js");
    } finally {
      vi.doUnmock("@resvg/resvg-js");
      vi.resetModules();
    }
  });

  it("writes the handover page when invoked via nightshift report (runReport)", async () => {
    const dataDir = dataDirWith("good");
    const r = await runReport({ dataDir, timeZone: "UTC", configPath: join(dataDir, "none.yaml"), aiOpener: false }, () => undefined, { env: {}, now: () => NOW });
    expect(r.siteDir).toBe(reportSiteDir(dataDir, r.date));
    expect(existsSync(join(r.siteDir!, "index.html"))).toBe(true);
    expect(existsSync(join(r.siteDir!, "report-data.js"))).toBe(true);
  });
});
