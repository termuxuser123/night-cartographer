import type { NightFacts, Sweep } from "./facts.js";
import { formatClock, formatDuration, formatSpan, issueName, jobName, plural } from "./text.js";

export interface Timed {
  readonly at: number;
  readonly text: string;
}

/** Repeated sweeps of one repo are one line with a count. */
function sweepEvents(sweeps: readonly Sweep[], tz: string): Timed[] {
  return [...new Set(sweeps.map((s) => s.repo))].flatMap((repo) => {
    const own = sweeps.filter((s) => s.repo === repo);
    const [first] = own;
    const last = own.at(-1);
    if (first === undefined || last === undefined) return [];
    const found = last.openIssues === undefined ? "" : `: ${plural(last.openIssues, "open issue")}`;
    const picked = own.reduce((sum, s) => sum + (s.picked ?? 0), 0);
    const text =
      own.length === 1
        ? `checked SonarQube for ${repo}${found}${first.picked === undefined ? "" : `, picked the top ${picked}`}.`
        : `checked SonarQube for ${repo} ${own.length} times${found}${found === "" ? "" : " at the last check"}, picked ${picked} in total.`;
    return [{ at: first.at, text: `${formatSpan(first.at, last.at, tz)}: ${text}` }];
  });
}

/** What happened, in order, one line each. */
export function timeline(facts: NightFacts, tz: string): Timed[] {
  const t = (ms: number) => formatClock(ms, tz);
  const items: Timed[] = sweepEvents(facts.sweeps, tz);
  for (const job of facts.fixJobs) {
    const rejected = job.gates.find((g) => g.status === "ERROR");
    const passed = job.gates.filter((g) => g.status === "OK").at(-1);
    if (rejected !== undefined && passed !== undefined && job.result === "passed") {
      items.push({ at: rejected.at, text: `${t(rejected.at)}: SonarQube rejected my fix for ${issueName(job)}. I repaired it on round ${passed.round}.` });
    } else if (rejected !== undefined && job.gateStory !== undefined) {
      items.push({ at: rejected.at, text: `${t(rejected.at)}: ${issueName(job)}: ${job.gateStory}.` });
    }
  }
  for (const restart of facts.restarts) {
    const down = restart.downAt === undefined ? "" : `${t(restart.downAt)}: I was killed. `;
    const [first, ...rest] = restart.jobs;
    let up = `${t(restart.upAt)}: back up.`;
    if (first !== undefined) {
      const from = first.resumedStep === undefined ? "" : ` from step ${first.resumedStep.index} of ${first.resumedStep.count}`;
      const twice = first.repeated.length === 0 ? ", nothing done twice" : `; ${first.repeated.join(", ")} ran twice`;
      const others = rest.length === 0 ? "" : ` (plus ${plural(rest.length, "other job")})`;
      up = `${t(restart.upAt)}: picked up ${jobName(facts, first.jobId)} again${from}${twice}${others}.`;
    }
    items.push({ at: restart.downAt ?? restart.upAt, text: `${down}${up}` });
  }
  for (const wait of facts.limits) {
    const times = wait.times > 1 ? ` (${wait.times} times)` : "";
    const note = wait.note === undefined ? "" : `${wait.note}; `;
    const after =
      wait.resumedAt !== undefined
        ? `waited ${formatDuration(wait.resumedAt - wait.at)}, then carried on.`
        : wait.until === undefined
          ? "still waiting when the log ends."
          : `still waiting when the log ends (until ${t(wait.until)}).`;
    items.push({ at: wait.at, text: `${t(wait.at)}: hit the usage limit on ${wait.model ?? "my model"}${times} during ${jobName(facts, wait.jobId)}; ${note}${after}` });
  }
  for (const fallback of facts.fallbacks) {
    const after = fallback.limitedForMs === undefined ? "" : ` after ${formatDuration(fallback.limitedForMs)}`;
    items.push({ at: fallback.at, text: `${t(fallback.at)}: still limited${after}, so I switched ${jobName(facts, fallback.jobId)} to ${fallback.model}.` });
  }
  const budgetHolds = facts.holds.filter((h) => h.reason.includes("spend budget"));
  const firstBudget = budgetHolds[0];
  if (firstBudget !== undefined) {
    const waiting = new Set(budgetHolds.map((h) => h.jobId)).size;
    const max = facts.budget === undefined ? "" : ` of ${facts.budget.max} Tirion runs`;
    items.push({ at: firstBudget.at, text: `${t(firstBudget.at)}: used up tonight's budget${max}; ${plural(waiting, "fix job")} had to wait.` });
  }
  for (const hold of facts.holds.filter((h) => !h.reason.includes("spend budget"))) {
    items.push({ at: hold.at, text: `${t(hold.at)}: held ${jobName(facts, hold.jobId)}: ${hold.reason}.` });
  }
  return items.sort((a, b) => a.at - b.at);
}
