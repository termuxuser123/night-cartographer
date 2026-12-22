import { wrongClaimText } from "../map/facts.js";
import { isFixJob, type FixJob, type NightFacts, type RunFailure } from "./facts.js";
import { actionsOfNight, affectsPr, helpedBy, type HumanAction } from "./human-actions.js";
import { packagePath, plainCause, plainIssue, plainJobName } from "./plain.js";
import { byRisk, highRisk } from "./risk.js";
import { formatClock, formatDuration, formatSpan, list, percent, plural, prRef, prSpan } from "./text.js";

/** What the night adds up to: the counts, the verdict, my own mistakes and the incidents around me. */

/** This many identical failures are a pattern: the point where I should stop trying. */
export const REPEAT_LIMIT = 3;

export interface NightCounts {
  readonly queued: number;
  readonly tried: number;
  readonly prs: number;
  readonly greenGates: number;
  readonly greenUnaided: number;
  readonly greenAfterHuman: number;
  readonly gateTimeouts: number;
  readonly yourCall: number;
  readonly lostRuns: number;
  /** Lost runs as a share of the night's Tirion budget, in percent with one decimal. */
  readonly lostBudgetPercent: number | undefined;
  readonly waiting: number;
}

export interface Mistake {
  readonly text: string;
  readonly aiWritten: boolean;
}

export type IncidentKind = "failure" | "gate timeout" | "usage limit" | "restart" | "budget" | "hold" | "worker error" | "no sign-off" | "log damage";

/** One cause, however often it struck. */
export interface Incident {
  readonly kind: IncidentKind;
  readonly title: string;
  readonly text: string;
  readonly from: number | undefined;
  readonly to: number | undefined;
  readonly count: number;
  /** Tirion fix runs it used up for nothing. */
  readonly lostRuns: number;
  /** The first error as the log has it: for the details only. */
  readonly rawError?: string;
}

export interface NightSummary {
  readonly verdict: string;
  readonly reason: string;
  readonly counts: NightCounts;
  readonly lookFirst: { readonly job: FixJob; readonly why: string } | undefined;
  readonly mistakes: readonly Mistake[];
  readonly incidents: readonly Incident[];
  readonly actions: readonly HumanAction[];
}

export const isGreen = (job: FixJob): boolean => job.result === "passed" && job.prNumber !== undefined;
export const isUnchecked = (job: FixJob): boolean => (job.result === "gate timeout" || job.result === "gate never answered") && job.prNumber !== undefined;

const isBudgetHold = (reason: string): boolean => reason.includes("spend budget");
const budgetRanOut = ({ budget, holds }: NightFacts): boolean =>
  (budget !== undefined && budget.max > 0 && budget.used >= budget.max) || holds.some((h) => isBudgetHold(h.reason));

export function nightCounts(facts: NightFacts, actions: readonly HumanAction[]): NightCounts {
  const green = facts.fixJobs.filter(isGreen);
  const helped = green.filter((j) => helpedBy(j, actions) !== undefined).length;
  const lostRuns = facts.failures.filter((f) => f.lostRun).length;
  const max = facts.budget?.max ?? 0;
  return {
    queued: facts.fixJobs.length,
    tried: facts.fixJobs.filter((j) => j.tried).length,
    prs: facts.fixJobs.filter((j) => j.prNumber !== undefined).length,
    greenGates: green.length,
    greenUnaided: green.length - helped,
    greenAfterHuman: helped,
    gateTimeouts: facts.fixJobs.filter(isUnchecked).length,
    yourCall: facts.fixJobs.filter((j) => j.decision !== undefined).length,
    lostRuns,
    lostBudgetPercent: max === 0 ? undefined : Number(((lostRuns / max) * 100).toFixed(1)),
    waiting: facts.fixJobs.filter((j) => j.notFinished !== undefined || j.waiting !== undefined).length,
  };
}

function groupBy<T>(items: readonly T[], key: (item: T) => string): T[][] {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(key(item), [...(groups.get(key(item)) ?? []), item]);
  return [...groups.values()];
}

/** Causes that cost at least `REPEAT_LIMIT` runs. */
const repeatedLosses = (facts: NightFacts): RunFailure[][] =>
  groupBy(facts.failures.filter((f) => f.lostRun), (f) => f.cause).filter((group) => group.length >= REPEAT_LIMIT);

const spanOf = (group: readonly RunFailure[]): { from: number; to: number } => ({
  from: Math.min(...group.map((f) => f.startedAt)),
  to: Math.max(...group.map((f) => f.at)),
});

function verdict(facts: NightFacts, tz: string): Pick<NightSummary, "verdict" | "reason"> {
  if (facts.lines === 0) return { verdict: "Nothing ran.", reason: "My log for this night is empty, so there's nothing to hand over." };
  const tried = facts.fixJobs.filter((j) => j.tried);
  const green = tried.filter((j) => j.result === "passed").length;
  const failed = tried.filter((j) => j.error !== undefined || ["tests failing", "change rejected", "rejected by gate"].includes(j.result ?? "")).length;
  const losses = repeatedLosses(facts);
  const outOfBudget = budgetRanOut(facts);
  if (losses.length > 0 || outOfBudget) {
    const reasons: string[] = [];
    if (losses.length > 0) reasons.push(`${losses.flat().length} runs were lost to ${losses.length === 1 ? "the same error" : "errors that kept repeating"}`);
    if (outOfBudget) {
      const hold = facts.holds.find((h) => isBudgetHold(h.reason));
      reasons.push(`the run budget ran out${hold === undefined ? "" : ` at ${formatClock(hold.at, tz)}`}`);
    }
    const reason = reasons.join(", and ");
    return { verdict: "A bad night.", reason: `${reason.charAt(0).toUpperCase()}${reason.slice(1)}.` };
  }
  if (tried.length === 0) return { verdict: "A quiet night.", reason: "I didn't try any SonarQube issues." };
  const reason = `I tried ${plural(tried.length, "SonarQube issue")}; ${plural(green, "PR is", "PRs are")} ready to review.`;
  if (green === tried.length) return { verdict: "A clean night.", reason };
  return { verdict: green > 0 || failed === 0 ? "A mixed night." : "A rough night.", reason };
}

/** What a job itself got wrong, as one line; undefined when the job is fine or the trouble came from outside. */
function jobMistake(job: FixJob): string | undefined {
  const name = `**${plainIssue(job)}** in ${job.repo}${job.file === undefined ? "" : ` (\`${packagePath(job.file)}\`)`}`;
  const rounds = job.rounds === undefined ? "" : ` after ${plural(job.rounds, "round")}`;
  if (job.result === "rejected by gate") {
    const failing = job.gates.at(-1)?.failing ?? [];
    return `${name}: SonarQube still rejected it${rounds}${failing.length === 0 ? "" : ` (${failing.join("; ")})`}. I closed ${prRef(job)} and kept the branch.`;
  }
  if (job.result === "change rejected") {
    const why = list(job.rejection ?? ["no reason recorded"], 3, (n) => `and ${n} more`).join("; ");
    const pr = job.prNumber === undefined ? "I pushed nothing and opened no PR" : `I never pushed that change, closed ${prRef(job)} and kept the branch`;
    return `${name}: I found no fix that keeps to the rules${rounds}: ${why}. ${pr}.`;
  }
  if (job.result === "tests failing") return `${name}: the tests still failed${rounds}, so I never opened a PR.`;
  if (job.error !== undefined && job.gateStory !== undefined) return `${name}: ${job.gateStory}.`;
  return undefined;
}

function mistakes(facts: NightFacts, tz: string): Mistake[] {
  const plain = (text: string): Mistake => ({ text, aiWritten: false });
  const repeated = repeatedLosses(facts).flatMap((group) => {
    const third = group[REPEAT_LIMIT - 1];
    const late = third === undefined ? 0 : group.filter((f) => f.startedAt >= third.at).length;
    if (late === 0) return [];
    const { from, to } = spanOf(group);
    return [plain(`I kept starting fixes after the same error: ${group.length} runs failed from ${formatClock(from, tz)} to ${formatClock(to, tz)}, and ${late} of them started after the third failure. I should've stopped after three. My bad.`)];
  });
  const { fallbackBudget } = facts;
  const noFallback =
    repeated.length > 0 && facts.fallbacks.length === 0 && fallbackBudget !== undefined && fallbackBudget.used === 0 && fallbackBudget.max > 0
      ? [plain(`I never switched to the fallback model: it only starts on a usage limit, and this error wasn't one. 0 of ${fallbackBudget.max} fallback runs used.`)]
      : [];
  const twice = facts.restarts.flatMap((restart) =>
    restart.jobs
      .filter((j) => j.repeated.length > 0)
      .map((j) => plain(`After the restart at ${formatClock(restart.upAt, tz)}, ${j.repeated.join(", ")} of ${plainJobName(facts, j.jobId)} ran twice.`)),
  );
  return [
    ...repeated,
    ...noFallback,
    ...facts.fixJobs.map(jobMistake).filter((m): m is string => m !== undefined).map(plain),
    ...facts.claims.wrong.map((w) => ({ text: wrongClaimText(w), aiWritten: true })),
    ...twice,
  ];
}

const SEE_CARD = "The error text is in its incident card.";

function failureIncident(facts: NightFacts, group: readonly RunFailure[]): Incident {
  const lostRuns = group.filter((f) => f.lostRun).length;
  const [first] = group;
  const max = facts.budget?.max ?? 0;
  const cost = lostRuns === 0 || max === 0 ? undefined : `That used ${percent(lostRuns, max)} of the ${max}-run budget.`;
  const cause = plainCause(first?.cause ?? "");
  const eachOnce = new Set(group.map((f) => f.jobId)).size === group.length;
  const name = plainJobName(facts, first?.jobId ?? "");
  const what = group.length === 1 ? `${name.charAt(0).toUpperCase()}${name.slice(1)}` : `${group.length} ${eachOnce && group.every((f) => isFixJob(f.jobId)) ? "fixes" : "steps"}`;
  const same = group.length === 1 ? "" : " (same error each time)";
  return {
    kind: "failure",
    title: `${what} failed${cause === undefined ? "" : `: ${cause}`}${same}`,
    text: [cost, cause === undefined || cost === undefined ? SEE_CARD : undefined].filter((t) => t !== undefined).join(" "),
    ...spanOf(group),
    count: group.length,
    lostRuns,
    ...(first === undefined ? {} : { rawError: first.error }),
  };
}

function timeoutIncident(facts: NightFacts, actions: readonly HumanAction[], tz: string): Incident[] {
  const jobs = facts.fixJobs.filter(isUnchecked);
  if (jobs.length === 0) return [];
  const ends = jobs.flatMap((j) => j.gates.filter((g) => g.status === "TIMEOUT").map((g) => g.at));
  const starts = jobs.flatMap((j) => (j.prOpenedAt === undefined ? [] : [j.prOpenedAt]));
  // The first thing a human did about these PRs says best what was wrong; later entries are follow-ups.
  const firstOpened = Math.min(...starts);
  const action = actions.find((a) => Date.parse(a.at) >= firstOpened && jobs.every((j) => affectsPr(a, j)));
  const note = action === undefined ? "" : ` Likely cause (from "What a human did", ${formatClock(Date.parse(action.at), tz)}): ${action.what}.`;
  return [
    {
      kind: "gate timeout",
      title: `SonarQube gave no verdict in time on ${plural(jobs.length, "PR")}`,
      text: `${prSpan(jobs)}. ${jobs.length === 1 ? "It is open, but unchecked" : "They are open, but unchecked"}.${note}`,
      from: starts.length === 0 ? undefined : firstOpened,
      to: ends.length === 0 ? undefined : Math.max(...ends),
      count: jobs.length,
      lostRuns: 0,
    },
  ];
}

function limitIncidents(facts: NightFacts): Incident[] {
  return groupBy(facts.limits, (l) => l.model ?? "my model").map((group) => {
    const model = group[0]?.model ?? "my model";
    const jobs = new Set(group.map((l) => l.jobId));
    const open = group.filter((l) => l.resumedAt === undefined).length;
    const switched = facts.fallbacks.filter((f) => jobs.has(f.jobId));
    const longest = Math.max(0, ...group.map((l) => (l.resumedAt === undefined ? 0 : l.resumedAt - l.at)));
    const parts = [`${plural(jobs.size, "job")} had to wait${longest === 0 ? "" : `, the longest for ${formatDuration(longest)}`}.`];
    if (switched.length > 0) parts.push(`I switched ${switched.length} of them to ${[...new Set(switched.map((f) => f.model))].join(", ")}.`);
    if (open > 0) parts.push(`${open} still waiting when the log ends.`);
    const note = group.find((l) => l.note !== undefined)?.note;
    if (note !== undefined) parts.push(`${note.charAt(0).toUpperCase()}${note.slice(1)}.`);
    return {
      kind: "usage limit",
      title: `Hit the usage limit on ${model}`,
      text: parts.join(" "),
      from: Math.min(...group.map((l) => l.at)),
      to: Math.max(...group.map((l) => l.resumedAt ?? l.at)),
      count: group.reduce((sum, l) => sum + l.times, 0),
      lostRuns: 0,
    };
  });
}

function restartIncident(facts: NightFacts): Incident[] {
  const [first] = facts.restarts;
  if (first === undefined) return [];
  const [job, ...rest] = first.jobs;
  const n = facts.restarts.length;
  let text = "Nothing was running at the time.";
  if (n > 1) text = "Each restart is in the timeline below.";
  else if (job !== undefined) {
    const from = job.resumedStep === undefined ? "" : ` from step ${job.resumedStep.index} of ${job.resumedStep.count}`;
    const twice = job.repeated.length === 0 ? ", nothing done twice" : `; ${job.repeated.join(", ")} ran twice`;
    text = `I picked up ${plainJobName(facts, job.jobId)} again${from}${twice}${rest.length === 0 ? "" : ` (plus ${plural(rest.length, "other job")})`}.`;
  }
  return [
    {
      kind: "restart",
      title: n === 1 ? "I was killed and started again" : `I was killed and started again ${n} times`,
      text,
      from: first.downAt ?? first.upAt,
      to: facts.restarts.at(-1)?.upAt,
      count: n,
      lostRuns: 0,
    },
  ];
}

function budgetIncident(facts: NightFacts): Incident[] {
  if (!budgetRanOut(facts)) return [];
  const holds = facts.holds.filter((h) => isBudgetHold(h.reason));
  const waiting = new Set(holds.map((h) => h.jobId)).size;
  const used = facts.budget === undefined ? "All Tirion runs were used" : `${facts.budget.used} of ${facts.budget.max} Tirion runs were used`;
  const after = waiting === 0 ? "" : `, so ${plural(waiting, "fix", "fixes")} had to wait and I started no new ones`;
  return [{ kind: "budget", title: "The run budget ran out", text: `${used}${after}.`, from: holds[0]?.at, to: holds.length === 0 ? undefined : facts.end, count: 1, lostRuns: 0 }];
}

function holdIncidents(facts: NightFacts): Incident[] {
  return groupBy(facts.holds.filter((h) => !isBudgetHold(h.reason)), (h) => h.reason).map((group) => ({
    kind: "hold",
    title: `Held ${plural(new Set(group.map((h) => h.jobId)).size, "job")}`,
    text: `${group[0]?.reason ?? ""}.`,
    from: group[0]?.at,
    to: group.at(-1)?.at,
    count: group.length,
    lostRuns: 0,
  }));
}

function endIncidents(facts: NightFacts): Incident[] {
  const { ending, end, endError, unreadable, fixJobs } = facts;
  const at = { from: end, to: end, count: 1, lostRuns: 0 };
  const found: Incident[] = [];
  const vanished = fixJobs.filter((j) => j.tried && [j.result, j.waiting, j.notFinished, j.error].every((v) => v === undefined));
  if (vanished.length > 0) {
    const names = list(vanished.map((j) => plainJobName(facts, j.jobId)), 3, (n) => `and ${n} more`).join(", ");
    found.push({ kind: "failure", title: `${plural(vanished.length, "fix", "fixes")} started but never finished`, text: `The log doesn't say why: ${names}.`, from: undefined, to: undefined, count: vanished.length, lostRuns: 0 });
  }
  if (ending === "error") found.push({ kind: "worker error", title: "I stopped on an error", text: SEE_CARD, ...at, rawError: endError ?? "no message" });
  if (ending === "no sign-off") {
    found.push({ kind: "no sign-off", title: "My log stops without a sign-off", text: "I was probably killed and not restarted, so anything after that is missing.", ...at });
  }
  if (unreadable > 0) {
    found.push({
      kind: "log damage",
      title: `${plural(unreadable, "line")} of my log couldn't be read`,
      text: "Probably cut off by a kill, so this report may miss something.",
      from: undefined,
      to: undefined,
      count: unreadable,
      lostRuns: 0,
    });
  }
  return found;
}

function incidents(facts: NightFacts, actions: readonly HumanAction[], tz: string): Incident[] {
  const failures = groupBy(facts.failures, (f) => f.cause)
    .map((group) => failureIncident(facts, group))
    .sort((a, b) => b.count - a.count);
  return [
    ...failures,
    ...timeoutIncident(facts, actions, tz),
    ...budgetIncident(facts),
    ...limitIncidents(facts),
    ...restartIncident(facts),
    ...holdIncidents(facts),
    ...endIncidents(facts),
  ];
}

/** The open PR to read before any other: the riskiest path, green gates before unchecked ones. */
function lookFirst(facts: NightFacts): NightSummary["lookFirst"] {
  const open = [...facts.fixJobs.filter(isGreen), ...facts.fixJobs.filter(isUnchecked)];
  const [job] = byRisk(open);
  if (job === undefined) return undefined;
  const risk = highRisk(job);
  if (risk !== undefined) return { job, why: `high risk by path: ${risk}` };
  return { job, why: isGreen(job) ? "the first one with a green gate" : "no gate verdict, so nothing has checked it" };
}

export function summarize(facts: NightFacts, options: { readonly timeZone: string; readonly humanActions?: readonly HumanAction[] }): NightSummary {
  const tz = options.timeZone;
  const actions = actionsOfNight(options.humanActions ?? [], facts);
  return {
    ...verdict(facts, tz),
    counts: nightCounts(facts, actions),
    lookFirst: lookFirst(facts),
    mistakes: mistakes(facts, tz),
    incidents: incidents(facts, actions, tz),
    actions,
  };
}

/** One incident as one line: what, when, and what it cost. */
export function incidentLine(incident: Incident, tz: string): string {
  const { from, to, title, text } = incident;
  const when = from === undefined ? "" : `, ${formatSpan(from, to ?? from, tz)}`;
  return `**${title}**${when}: ${text}`;
}

export const failedJobs = (facts: NightFacts): number =>
  facts.fixJobs.filter((j) => j.error !== undefined).length + facts.otherJobs.filter((j) => j.outcome === "failed" && !isFixJob(j.jobId)).length;
