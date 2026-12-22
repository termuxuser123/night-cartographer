import { describe, expect, it } from "vitest";
import { dec22, decision, humanAction, incident, quietNight, withSummary } from "./test-report.js";
import type { Report } from "./report.js";
import { ANY_NIGHT, BAD_NIGHT } from "./signoffs.js";
import { ALL_MOODS, joinWords, MAX_STOPS, moodOf, saysLostRuns, tally, tourOf } from "./tour.js";

const says = (report: Report): string[] => tourOf(report).map((s) => s.say);
const lineOn = (report: Report, on: string): string | undefined => tourOf(report).find((s) => s.on === on)?.say;

describe("the counts line", () => {
  it("keeps the lost runs by default, and leaves them out when asked", () => {
    expect(tally(dec22())).toBe("37 PRs to review, 5 calls for you, and 38 runs lost to one error");
    expect(tally(dec22(), true)).toBe("37 PRs to review, 5 calls for you");
    const some = withSummary(quietNight(), { counts: { ...quietNight().summary.counts, prs: 1, yourCall: 0, lostRuns: 2 } });
    expect(tally(some, true)).toBe("1 PR to review");
    expect(tally(withSummary(quietNight(), { counts: { ...quietNight().summary.counts, prs: 0, yourCall: 0, lostRuns: 2 } }), true)).toBe("");
  });

  it("knows when the verdict line already says the lost runs", () => {
    expect(saysLostRuns(dec22())).toBe(true);
    const counts = { ...quietNight().summary.counts, lostRuns: 3 };
    expect(saysLostRuns(withSummary(quietNight(), { counts, reason: "Three runs failed." }))).toBe(false);
    expect(saysLostRuns(withSummary(quietNight(), { counts, reason: "1 run was lost." }))).toBe(false);
    expect(saysLostRuns(withSummary(quietNight(), { counts: { ...counts, lostRuns: 1 }, reason: "1 run was lost." }))).toBe(true);
    expect(saysLostRuns(withSummary(quietNight(), { counts: { ...counts, lostRuns: 0 }, reason: "0 runs." }))).toBe(false);
  });
});

describe("the tour of 22 December", () => {
  it("says the facts of that night", () => {
    expect(says(dec22())).toEqual([
      "Rough night: 37 PRs to review, 5 calls for you, and 38 runs lost to one error.",
      "Look at PR #52 first. It touches the code that sorts things in database migrations. The order is the same today, but check it.",
      "From 10:50 to 12:00, 38 fixes failed with the same error. I should've stopped after three. My bad.",
      "A human switched CI back on at 08:30 and restarted CI on 18 PRs at 08:33. Nothing else is on the human log.",
      "5 issues I didn't fix on purpose. I think 2 of them are false alarms, but that's your call.",
      expect.any(String),
      "Welp, time to sleep!",
    ]);
    expect(BAD_NIGHT).toContain(says(dec22()).at(-2));
    expect(tourOf(dec22())).toHaveLength(MAX_STOPS);
    expect(tourOf(dec22()).at(-1)).toMatchObject({ say: "Welp, time to sleep!", mood: "sigh" });
    expect(tourOf(dec22()).every((s) => (ALL_MOODS as readonly string[]).includes(s.mood))).toBe(true);
    expect(ALL_MOODS).not.toContain("yawn");
    expect(moodOf(dec22())).toEqual({ mood: "frazzled", eyebags: 3 });
  });
});

describe("other nights", () => {
  const { counts } = quietNight().summary;

  it("skips stops without a fact", () => {
    expect(says(quietNight())).toEqual(["A quiet night. I didn't try any SonarQube issues.", expect.any(String), "Welp, time to sleep!"]);
    expect(ANY_NIGHT).toContain(says(quietNight()).at(-2));
    expect(moodOf(quietNight())).toEqual({ mood: "neutral", eyebags: 2 });
  });

  it("keeps a clean night's name, and says one of a thing as one", () => {
    const clean = withSummary(quietNight(), { verdict: "A clean night.", counts: { ...counts, prs: 1, lostRuns: 1 } });
    expect(says(clean)[0]).toBe("Clean night: 1 PR to review and 1 run lost.");
    expect(moodOf(clean).mood).toBe("sip");
  });

  it("says why a PR comes first when no path is risky", () => {
    const look = { prNumber: 7, prUrl: null, file: null, issue: "Remove this", why: "the first one with a green gate" };
    expect(lineOn(withSummary(quietNight(), { lookFirst: look }), "look-first")).toBe("Look at PR #7 first. It's the first one with a green gate.");
    expect(lineOn(withSummary(quietNight(), { lookFirst: { ...look, why: "high risk by path: sync" } }), "look-first")).toBe("Look at PR #7 first. It changes the sync code.");
    expect(lineOn(withSummary(quietNight(), { lookFirst: { ...look, prNumber: null } }), "look-first")).toBeUndefined();
  });

  it("says a sorting fix touches the sorting code and leaves the order as it is", () => {
    const look = { prNumber: 9, prUrl: null, file: null, issue: "Provide a compare function when sorting", why: "high risk by path: sync" };
    const line = lineOn(withSummary(quietNight(), { lookFirst: look }), "look-first");
    expect(line).toBe("Look at PR #9 first. It touches the code that sorts things in sync. The order is the same today, but check it.");
    expect(line).not.toMatch(/changes/);
  });

  it("apologises only when the report lists that mistake", () => {
    const failure = incident({ kind: "failure", count: 3, lostRuns: 3, start: 0, end: null });
    expect(lineOn(withSummary(quietNight(), { incidents: [failure] }), "around")).toBe("From 00:00 to 00:00, 3 fixes failed with the same error.");
    expect(lineOn(withSummary(quietNight(), { incidents: [incident({ title: "I was killed and started again", start: 60_000 })] }), "around")).toBe("I was killed and started again (00:01).");
    expect(lineOn(withSummary(quietNight(), { incidents: [incident({ title: "Held 1 job" })] }), "around")).toBe("Held 1 job.");
  });

  it("counts human actions it has no short words for", () => {
    const human = (...what: string[]): Report => ({ ...quietNight(), humanActions: { sha256: "x", unreadable: 0, actions: what.map((w) => humanAction(w)) } });
    expect(lineOn(human("Restarted the worker"), "human")).toBe("A human stepped in 1 time, first at 08:30. Nothing else is on the human log.");
    expect(lineOn(human("Reopened the window"), "human")).toContain("stepped in 1 time");
    expect(lineOn(human(), "human")).toBeUndefined();
  });

  it.each([
    [["Risky change."], "1 issue I didn't fix on purpose. My reasons are inside, but it's your call."],
    [["False positive."], "1 issue I didn't fix on purpose. I think it's a false alarm, but that's your call."],
    [["A false positive.", "False positive."], "2 issues I didn't fix on purpose. I think they're false alarms, but that's your call."],
    [["False positive.", "Risky."], "2 issues I didn't fix on purpose. I think 1 of them is a false alarm, but that's your call."],
  ])("claims no more false alarms than the reasons do: %j", (reasons, line) => {
    expect(lineOn(quietNight({ forYouToDecide: reasons.map(decision) }), "your-call")).toBe(line);
  });

  it("joins words like a person", () => {
    expect([[], ["a"], ["a", "b"], ["a", "b", "c"]].map(joinWords)).toEqual(["", "a", "a and b", "a, b, and c"]);
  });
});
