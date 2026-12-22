import { parseFixJobId, type FixJob, type NightFacts } from "./facts.js";

/** Small wording helpers shared by the report's summary and its renderer. */

export const AI_WRITTEN = "_(AI-written)_";

export function formatClock(ms: number, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(ms);
}

export function formatDay(ms: number, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(ms);
}

export function formatDuration(ms: number): string {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 1) return "under a minute";
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}

/** `10:50–12:00`, or one time when both ends show the same minute. */
export function formatSpan(from: number, to: number, timeZone: string): string {
  const [a, b] = [formatClock(from, timeZone), formatClock(to, timeZone)];
  return a === b ? a : `${a}–${b}`;
}

/** Throws a RangeError naming the zone when Intl does not know it. */
export function checkTimeZone(timeZone: string): string {
  try {
    formatClock(0, timeZone);
  } catch {
    throw new RangeError(`unknown time zone "${timeZone}"`);
  }
  return timeZone;
}

export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** `47.5%`, `50%`. */
export const percent = (part: number, whole: number): string => `${Number(((part / whole) * 100).toFixed(1))}%`;

export const issueName = (job: FixJob): string => `${job.rule ?? job.issueKey} in ${job.repo}`;

export const prRef = (job: FixJob): string =>
  job.prNumber === undefined ? "no PR" : job.prUrl === undefined ? `PR #${job.prNumber}` : `[PR #${job.prNumber}](${job.prUrl})`;

export const jobName = (facts: NightFacts, jobId: string): string => {
  const job = facts.fixJobs.find((j) => j.jobId === jobId);
  if (job !== undefined) return `the fix for ${issueName(job)}`;
  return jobId.startsWith("sonar-fix:") ? `the fix for ${parseFixJobId(jobId).issueKey}` : `job ${jobId}`;
};

function numberRanges(numbers: readonly number[]): string {
  const ranges: [number, number][] = [];
  for (const n of [...new Set(numbers)].sort((a, b) => a - b)) {
    const last = ranges.at(-1);
    if (last !== undefined && n === last[1] + 1) last[1] = n;
    else ranges.push([n, n]);
  }
  return ranges.map(([a, b]) => (a === b ? `#${a}` : `#${a}–#${b}`)).join(", ");
}

/** The PRs as ranges: `#36–#50`; with the repo name when there are several repos. */
export function prSpan(jobs: readonly FixJob[]): string {
  const repos = [...new Set(jobs.map((j) => j.repo))];
  return repos
    .map((repo) => {
      const ranges = numberRanges(jobs.filter((j) => j.repo === repo).flatMap((j) => (j.prNumber === undefined ? [] : [j.prNumber])));
      return repos.length === 1 ? ranges : `${repo} ${ranges}`;
    })
    .join(", ");
}

export const list = (items: readonly string[], max: number, more: (n: number) => string): string[] =>
  items.length <= max ? [...items] : [...items.slice(0, max), more(items.length - max)];
