import type { FixJob } from "./facts.js";

/**
 * How careful a review should be, judged only by the path of the file the issue is in. The first rule
 * that matches wins, so the order is also the order to look in.
 */
const PATH_RULES: readonly { readonly why: string; readonly path: RegExp }[] = [
  { why: "database migrations", path: /migrat/i },
  { why: "database", path: /(^|\/)(db|database|aql)(\/|\.)/i },
  { why: "sign-in and keys", path: /(^|[/-])(auth|login|session|openid|api-keys?)([/.-]|$)/i },
  { why: "bank import", path: /enablebanking|gocardless|akahu|simplefin|(^|\/)(banks?|import)(\/|\.)/i },
  { why: "sync", path: /(^|\/)(app-)?sync(\/|\.)/i },
  { why: "dependencies", path: /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml)$/i },
  { why: "CI", path: /(^|\/)\.github\// },
  { why: "public API", path: /(^|\/)api(\/|\.)/i },
];

export const filePath = (job: FixJob): string | undefined => job.file?.replace(/:\d+$/, "");

function ruleIndex(job: FixJob): number {
  const path = filePath(job);
  const index = path === undefined ? -1 : PATH_RULES.findIndex((rule) => rule.path.test(path));
  return index < 0 ? PATH_RULES.length : index;
}

/** Why the file is high risk, or undefined when no path rule matches. */
export const highRisk = (job: FixJob): string | undefined => PATH_RULES[ruleIndex(job)]?.why;

/** Riskiest first; jobs under the same rule keep their order. */
export const byRisk = (jobs: readonly FixJob[]): FixJob[] => [...jobs].sort((a, b) => ruleIndex(a) - ruleIndex(b));

/** The other jobs whose issue is in the same file: their PRs may conflict. */
export function sameFile(job: FixJob, jobs: readonly FixJob[]): FixJob[] {
  const path = filePath(job);
  return path === undefined ? [] : jobs.filter((j) => j.jobId !== job.jobId && j.repo === job.repo && filePath(j) === path);
}
