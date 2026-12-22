import { copyFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { runLogPath } from "../gatekeeper/sonar-fix.js";
import { tempDir } from "../test-helpers.js";
import { generateReport, type GeneratedReport } from "./generate.js";

/**
 * The night of 22 December 2026, from its real run log. The fixture keeps whole lines of that log as they
 * were and leaves out the ones the report does not read (waits, skipped steps), so its hash chain is broken
 * on purpose: the report has to say so.
 */
const fixture = (name: string): string => fileURLToPath(new URL(`../../test/fixtures/report/${name}`, import.meta.url));

let r: GeneratedReport;
let unaided: GeneratedReport;

beforeAll(async () => {
  const dataDir = tempDir();
  copyFileSync(fixture("dec22-night.jsonl"), runLogPath(dataDir));
  const options = { dataDir, timeZone: "Asia/Kolkata", now: Date.parse("2026-12-22T10:00:00Z") };
  unaided = await generateReport({ ...options, outDir: tempDir() });
  r = await generateReport({ ...options, humanActionsPath: fixture("dec22-human-actions.jsonl") });
});

const rows = (heading: string): string[] => {
  const [, rest = ""] = r.main.split(`## ${heading}`);
  return (rest.split("\n## ")[0] ?? "").split("\n").filter((l) => l.startsWith("- "));
};

describe("the report of 22 December", () => {
  it("has the counts of that night", () => {
    expect(r.json.summary.counts).toEqual({
      queued: 100,
      tried: 80,
      prs: 37,
      greenGates: 22,
      greenUnaided: 19,
      greenAfterHuman: 3,
      gateTimeouts: 15,
      yourCall: 5,
      lostRuns: 38,
      lostBudgetPercent: 47.5,
      waiting: 20,
    });
  });

  it("opens with the verdict, the shift, three numbers and where to look first", () => {
    expect(r.main.split("\n## ")[0]).toBe(
      [
        "# Morning report, 2026-12-22",
        "",
        "**A bad night.** 38 runs were lost to the same error, and the run budget ran out at 12:00.",
        "",
        "- On shift 05:44–13:44 (8h 00m), times are Asia/Kolkata. Used 80 of 80 Tirion runs.",
        "- **37** PRs opened · **5** your call · **38** runs lost (47.5% of the budget)",
        "- **Look first:** [PR #52](https://github.com/antonyjoseph2111/actual/pull/52) · `src/migrations.ts:26`, high risk by path: database migrations.",
        "",
      ].join("\n"),
    );
  });

  it("owns only its own mistakes, and none of the false claim changes", () => {
    expect(rows("What I got wrong")).toEqual([
      "- I kept starting fixes after the same error: 38 runs failed from 10:50 to 12:00, and 35 of them started after the third failure. I should've stopped after three. My bad.",
      "- I never switched to the fallback model: it only starts on a usage limit, and this error wasn't one. 0 of 10 fallback runs used.",
    ]);
    expect(r.markdown).not.toContain("I had verified");
    expect(r.json.facts.claims.wrong).toEqual([]);
  });

  it("has one incident card per cause", () => {
    expect(r.json.summary.incidents.map((i) => [i.kind, i.count, i.budgetPercent, i.startIso?.slice(11, 16), i.endIso?.slice(11, 16)])).toEqual([
      ["failure", 38, 47.5, "05:20", "06:30"],
      ["gate timeout", 15, null, "00:29", "03:13"],
      ["budget", 1, null, "06:30", "08:14"],
    ]);
    expect(rows("What went wrong around me")).toHaveLength(3);
    expect(r.details).toContain("- Share of the budget: 47.5% (38 of 80 runs)");
  });

  it("annotates PRs #51-#53 from the human's file without changing what the agents did", () => {
    expect(rows("What a human did")).toHaveLength(2);
    expect(rows("What a human did").every((l) => l.endsWith("_(recorded after the fact)_"))).toBe(true);
    expect(r.json.humanActions?.actions.map((a) => a.greenAfter)).toEqual([[], [51, 52, 53]]);
    expect(rows("Ready to review").filter((l) => l.includes("after a human stepped in")).map((l) => /#\d+/.exec(l)?.[0]).sort()).toEqual(["#51", "#52", "#53"]);
    expect(r.main).toContain("22 green gates: 19 without help, 3 after a human stepped in (#51–#53).");
    expect(r.json.facts).toEqual(unaided.json.facts);
    expect(unaided.main).not.toContain("What a human did");
  });

  it("has lists as long as their counts say", () => {
    expect(rows("Ready to review (22)")).toHaveLength(22);
    expect(rows("For you to decide (5)")).toHaveLength(5);
    const [, docs = ""] = r.details.split("<summary>Docs and code that disagree (5)</summary>");
    expect((docs.split("</details>")[0] ?? "").split("\n").filter((l) => l.startsWith("- "))).toHaveLength(5);
    expect(r.details.match(/\| gate never answered \|/g)).toHaveLength(15);
    expect(r.details.match(/\| failed \|/g)).toHaveLength(38);
    expect(r.details).toContain("<summary>All fix jobs (100)</summary>");
  });

  it("says 'ready to review', marks the agent's reasons, and collapses the sweeps", () => {
    // an agent's quoted reason may say "fixed"; the report's own words never do
    const ownWords = r.markdown.split("\n").filter((l) => !l.includes("(AI-written)")).join("\n");
    expect(ownWords).toContain("## Ready to review (22)");
    expect(ownWords).not.toMatch(/\bfixed\b/i);
    const [, reasons = ""] = r.details.split("<summary>For you to decide: reasons and options (5)</summary>");
    expect((reasons.split("</details>")[0] ?? "").match(/_\(AI-written\)_/g)).toHaveLength(5);
    expect(r.json.facts.forYouToDecide.every((d) => d.aiWritten)).toBe(true);
    expect(r.markdown.match(/checked SonarQube/g)).toHaveLength(1);
    expect(r.details).toContain("- 05:44–11:51: checked SonarQube for actual 4 times: 372 open issues at the last check, picked 100 in total.");
  });

  it("gives timed-out gates no issue count, and admits a log that was cut", () => {
    const gates = r.json.facts.fixJobs.flatMap((j) => j.gates);
    expect(gates.filter((g) => g.status === "TIMEOUT").map((g) => g.newIssues)).toEqual(Array.from({ length: 15 }, () => null));
    expect(gates.filter((g) => g.status === "OK").every((g) => g.newIssues === 0)).toBe(true);
    expect(r.main).toContain("Run log chain NOT verified");
    expect(r.json.logChain?.ok).toBe(false);
  });
});
