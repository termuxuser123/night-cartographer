import { describe, expect, it } from "vitest";
import { dec22, fixJob, incident, quietNight, withSummary } from "./test-report.js";
import { claimsOf, dropNulls } from "./report.js";
import { lookFirstRow, riskyConflicts, sectionsOf, type Row, type Section } from "./sections.js";

const get = (sections: readonly Section[], id: string): Section => {
  const found = sections.find((s) => s.id === id);
  if (found === undefined) throw new Error(`no section ${id}`);
  return found;
};
const prs = (rows: readonly Row[]): string[] => rows.map((r) => r.link?.label ?? "");
const fact = (row: Row | undefined, label: string): string | undefined => row?.facts.find(([l]) => l === label)?.[1];

describe("the sections of 22 December", () => {
  const sections = sectionsOf(dec22());

  it("are in reading order, with the counts of the night", () => {
    expect(sections.map((s) => [s.id, s.count])).toEqual([["ready", 22], ["by-hand", 15], ["around", 3], ["mistakes", 2], ["human", 2], ["your-call", 5], ["docs", 5]]);
  });

  it("puts the riskiest PRs first and folds the rest", () => {
    const ready = get(sections, "ready");
    expect(prs(ready.rows)).toEqual(["PR #52", "PR #56", "PR #53", "PR #63", "PR #64", "PR #68", "PR #71"]);
    expect(ready.rows.every((r) => r.stamp === "READY TO REVIEW" && r.badges[0]?.tone === "risk")).toBe(true);
    expect(ready.more?.label).toBe("15 more PRs, none in a high-risk path");
    expect(ready.more?.rows).toHaveLength(15);
    expect(ready.intro).toContain("19 got there without help, 3 after a human stepped in.");
  });

  it("marks conflicts and the PRs a human helped", () => {
    const row = get(sections, "ready").rows.find((r) => r.link?.label === "PR #53");
    expect(row?.badges.map((b) => b.text)).toEqual(["high risk: bank import", "same file as #68"]);
    expect(fact(row, "Gate")).toMatch(/^round 1 at \d\d:\d\d: OK, 0 new issues \(green after a human stepped in\)$/);
    expect(fact(row, "Why it's risky")).toBe("by its path only: bank import");
    expect(fact(row, "May conflict with")).toBe("#68, which fix an issue in the same file");
    expect(fact(row, "Written by")).toContain("The agent wrote the code");
  });

  it("collapses same-kind items into one row with a count", () => {
    const [byHand] = get(sections, "by-hand").rows;
    expect(byHand).toMatchObject({ stamp: "CHECK BY HAND", badges: [{ text: "3 high risk" }] });
    expect(byHand?.title).toContain("#36–#50");
    expect(byHand?.items).toHaveLength(15);
    const [outage, timeouts, budget] = get(sections, "around").rows;
    expect(outage).toMatchObject({ stamp: "LOST TO OUTAGE", time: "10:50–12:00", badges: [{ text: "47.5% of the run budget" }] });
    expect(outage?.raw).toContain("provider stream failed");
    expect([outage, timeouts, budget].map((r) => r?.items?.length)).toEqual([38, 15, 20]);
    expect(budget?.stamp).toBeUndefined();
  });

  it("groups questions about one rule in one file and keeps the agent's words apart", () => {
    const rows = get(sections, "your-call").rows;
    expect(rows.map((r) => r.items?.length)).toEqual([1, 3, 1]);
    expect(rows[1]?.badges).toEqual([{ text: "3 alike in this file", tone: "note" }]);
    expect(rows.flatMap((r) => r.items ?? []).every((i) => i.ai !== undefined && i.ai.options.length > 1)).toBe(true);
  });

  it("says what the human did, with the evidence", () => {
    const [, restart] = get(sections, "human").rows;
    expect(restart).toMatchObject({ stamp: "A HUMAN DID THIS", time: "08:33", badges: [{ text: "recorded after the fact" }] });
    expect(fact(restart, "Green after this")).toBe("#51, #52, #53");
  });

  it("shortens mistakes and docs rows, with the full text inside", () => {
    const [first] = get(sections, "mistakes").rows;
    expect(first?.title).toBe("I kept starting fixes after the same error");
    expect(fact(first, "In full")).toContain("35 of them started after the third failure");
    const [node] = get(sections, "docs").rows;
    expect(node?.title).toBe("The docs say Node >=22. The code needs >=22.18.0");
    expect(fact(node, "In full")).toContain("`AGENTS.md:556`");
  });

  it("names what to look at first and the risky conflict", () => {
    expect(lookFirstRow(dec22())?.link?.label).toBe("PR #52");
    expect(riskyConflicts(dec22())).toEqual(["#53 and #68 fix issues in the same file (`sync-server/src/app-enablebanking/banks/ing_it.ts`), so they may conflict."]);
  });
});

describe("other nights", () => {
  it("hides sections with nothing in them", () => {
    expect(sectionsOf(quietNight())).toEqual([]);
    expect(lookFirstRow(quietNight())).toBeUndefined();
  });

  it("gives a single unchecked PR its own row, and a green one no fold", () => {
    const jobs = [
      fixJob({ jobId: "a", prNumber: 1, prUrl: "https://github.com/o/r/pull/1", result: "gate timeout", gates: [{ at: 0, atIso: "", round: 1, status: "ERROR", failing: ["coverage 50%"], newIssues: 1 }, { at: 0, atIso: "", round: 2, status: "TIMEOUT", failing: [], newIssues: null }] }),
      fixJob({ jobId: "b", prNumber: 2, prUrl: null, result: "passed", file: null, message: null }),
    ];
    const sections = sectionsOf(quietNight({ fixJobs: jobs }));
    expect(sections.map((s) => s.id)).toEqual(["ready", "by-hand"]);
    expect(get(sections, "ready")).toMatchObject({ rows: [{ title: "SonarQube issue rule", badges: [] }] });
    expect(get(sections, "ready").more).toBeUndefined();
    const [row] = get(sections, "by-hand").rows;
    expect(row).toMatchObject({ stamp: "CHECK BY HAND", link: { label: "PR #1" } });
    expect(fact(row, "Gate")).toBe("round 1 at 00:00: ERROR, 1 new issue (coverage 50%), then round 2 at 00:00: no answer in time");
    expect(fact(get(sections, "ready").rows[0], "Gate")).toBe("no gate result in the log");
  });

  it("stamps no outage on one failure, or on an incident without an error", () => {
    const report = withSummary(quietNight(), { incidents: [incident({ kind: "failure", lostRuns: 1, rawError: "boom" }), incident({ kind: "restart", start: 60_000, end: null })], mistakes: [{ text: "I had verified x; it changed.", aiWritten: true }] });
    const sections = sectionsOf(report);
    expect(get(sections, "around").rows.map((r) => [r.stamp, r.time])).toEqual([[undefined, undefined], [undefined, "00:01"]]);
    expect(get(sections, "mistakes").rows[0]).toMatchObject({ title: "I had verified x; it changed", badges: [{ tone: "ai" }] });
  });
});

describe("reading the JSON back", () => {
  it("drops nulls at every depth and nothing else", () => {
    expect(dropNulls({ a: null, b: [{ c: null, d: 0 }], e: false, f: "" })).toEqual({ b: [{ d: 0 }], e: false, f: "" });
  });

  it("finds the refuted doc claims among the unverified ones", () => {
    const { refutedDocs } = claimsOf(dec22());
    expect(refutedDocs).toHaveLength(4);
    expect(refutedDocs.every((c) => c.repo === "actual")).toBe(true);
    expect(claimsOf(quietNight()).refutedDocs).toEqual([]);
  });
});
