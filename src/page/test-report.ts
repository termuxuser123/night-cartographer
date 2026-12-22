import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { MorningReportDecisionJson, MorningReportFixJobJson } from "../report/json.js";
import type { Incident, Report } from "./report.js";

/** Reports for the page's tests: the real night of 22 December, and an empty one to build on. */

export const dec22 = (): Report => JSON.parse(readFileSync(join(process.cwd(), "runs/2026-12-22/morning-2026-12-22.json"), "utf8")) as Report;

export function quietNight(facts: Partial<Report["facts"]> = {}): Report {
  return {
    schema: "nightshift.morning-report/v1", date: "2026-01-05", timeZone: "UTC", generatedAt: "2026-01-05T06:00:00.000Z", opener: null, humanActions: null, logChain: null, runLogHash: null,
    summary: {
      verdict: "A quiet night.", reason: "I didn't try any SonarQube issues.", lookFirst: null, mistakes: [], incidents: [],
      counts: { queued: 0, tried: 0, prs: 0, greenGates: 0, greenUnaided: 0, greenAfterHuman: 0, gateTimeouts: 0, yourCall: 0, lostRuns: 0, lostBudgetPercent: null, waiting: 0 },
    },
    facts: {
      night: null, start: null, startIso: null, end: null, endIso: null, durationMs: null, ending: "unknown", endError: null, budget: null, models: [], durableRuns: [], sweeps: [], fixJobs: [], forYouToDecide: [],
      restarts: [], limits: [], fallbacks: [], holds: [], otherJobs: [], claims: { checked: 0, verified: 0, unverifiedCount: 0, unverified: [], contradictions: [], brokenLinks: [], wrong: [] }, manifest: null, lines: 0, unreadable: 0,
      ...facts,
    },
  };
}

export const withSummary = (report: Report, summary: Partial<Report["summary"]>): Report => ({ ...report, summary: { ...report.summary, ...summary } });

export const fixJob = (job: Partial<MorningReportFixJobJson>): MorningReportFixJobJson => ({
  jobId: "job", repo: "shop", issueKey: "key", rule: "rule", message: "Fix this.", file: "src/a.ts:1", tried: true, prNumber: null, prUrl: null, rounds: 1, result: null, rejection: null, decision: null, gates: [], gateStory: null, error: null, waiting: null, notFinished: null, ...job,
});

export const incident = (part: Partial<Incident>): Incident => ({ kind: "hold", title: "Something", text: "It happened.", start: null, startIso: null, end: null, endIso: null, count: 1, lostRuns: 0, budgetPercent: null, rawError: null, ...part });

export const decision = (reason: string): MorningReportDecisionJson => ({ jobId: "job", repo: "shop", issueKey: "key", rule: null, file: null, reason, options: [], prUrl: null, aiWritten: true });

export const humanAction = (what: string): NonNullable<Report["humanActions"]>["actions"][number] => ({
  at: "2026-01-05T08:30:00Z", recorded_at: "2026-01-05T09:00:00Z", who: "Sam", kind: "infra", what, affects: "CI", evidence: "none", recordedAfterTheFact: true, greenAfter: [],
});
