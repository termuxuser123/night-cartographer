import type { ClaimFacts } from "../map/facts.js";
import type { FixJob } from "../report/facts.js";
import type { MorningReportFixJobJson, MorningReportJson } from "../report/json.js";

/** The report as the page gets it, and the way back from its JSON to what the report code works on. */

export type Report = MorningReportJson;
export type Incident = Report["summary"]["incidents"][number];

/** Where the plain copies are, next to index.html; null when that night has none. */
export interface ReportLinks {
  readonly report: string | null;
  readonly onboarding: string | null;
}

/** The same value without its `null` properties: the JSON writes null where the report code has undefined. */
export function dropNulls(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(dropNulls);
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(Object.entries(value).flatMap(([key, v]) => (v === null ? [] : [[key, dropNulls(v)]])));
}

export const toJob = (job: MorningReportFixJobJson): FixJob => dropNulls(job) as FixJob;

export const jobsOf = (report: Report): FixJob[] => report.facts.fixJobs.map(toJob);

/** The claims with the refuted doc claims picked out again: the JSON keeps those among the unverified ones. */
export function claimsOf(report: Report): ClaimFacts {
  const claims = dropNulls(report.facts.claims) as Omit<ClaimFacts, "refutedDocs" | "onboarding">;
  const repo = report.facts.fixJobs[0]?.repo ?? "";
  const repoOf = (file: string, line: number): string => claims.contradictions.find((c) => c.a.file === file && c.a.line === line)?.repo ?? repo;
  const refutedDocs = claims.unverified.filter((c) => c.source === "doc" && c.refuted).map((c) => ({ ...c, repo: repoOf(c.file, c.line) }));
  return { ...claims, refutedDocs, onboarding: [] };
}
