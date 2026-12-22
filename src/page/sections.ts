import { claimDecisionItems } from "../map/facts.js";
import { failureCause, type FixJob } from "../report/facts.js";
import { firstSentence, packagePath, plainIssue } from "../report/plain.js";
import { byRisk, filePath, highRisk, sameFile } from "../report/risk.js";
import { isGreen, isUnchecked, REPEAT_LIMIT } from "../report/summary.js";
import { formatClock, formatDay, formatSpan, plural, prSpan } from "../report/text.js";
import { fromMarkdown } from "./html.js";
import { claimsOf, jobsOf, toJob, type Incident, type Report } from "./report.js";

/** The report as sections of rows: one line per item, with everything longer kept for its detail. */

export type Stamp = "READY TO REVIEW" | "CHECK BY HAND" | "YOUR CALL" | "LOST TO OUTAGE" | "A HUMAN DID THIS";

export interface Badge {
  readonly text: string;
  readonly tone: "risk" | "conflict" | "note" | "ai";
}

export interface Link {
  readonly label: string;
  readonly url: string;
}

/** One of several same-kind things inside a row's detail. */
export interface Item {
  readonly title: string;
  readonly where?: string;
  readonly badges: readonly Badge[];
  readonly link?: Link;
  /** The agent's own words, always shown marked as AI-written. */
  readonly ai?: { readonly reason: string; readonly options: readonly string[] };
}

export interface Row extends Item {
  readonly stamp?: Stamp;
  readonly time?: string;
  /** What an incident cost, in a few words, for the incident report's last column. */
  readonly impact?: string;
  readonly facts: readonly (readonly [label: string, text: string])[];
  /** Text exactly as logged. */
  readonly raw?: string;
  readonly items?: readonly Item[];
}

export interface Section {
  readonly id: string;
  readonly heading: string;
  readonly count: number;
  readonly intro?: string;
  readonly rows: readonly Row[];
  /** Rows of lower risk, folded under one line. */
  readonly more?: { readonly label: string; readonly rows: readonly Row[] };
}

const AI_BADGE: Badge = { text: "AI-written", tone: "ai" };

const issueOf = (job: FixJob): string => fromMarkdown(plainIssue(job));
const whereOf = (job: FixJob): { where?: string } => (job.file === undefined ? {} : { where: packagePath(job.file) });
const linkOf = (job: FixJob): { link?: Link } =>
  job.prNumber === undefined || job.prUrl === undefined ? {} : { link: { label: `PR #${job.prNumber}`, url: job.prUrl } };

const openPrs = (jobs: readonly FixJob[]): FixJob[] => jobs.filter((j) => isGreen(j) || isUnchecked(j));

/** The PRs whose gate went green only after a human stepped in. */
const helpedPrs = (report: Report): Set<number> => new Set((report.humanActions?.actions ?? []).flatMap((a) => a.greenAfter));

function riskBadges(job: FixJob, open: readonly FixJob[]): Badge[] {
  const risk = highRisk(job);
  const same = sameFile(job, open);
  return [
    ...(risk === undefined ? [] : [{ text: `high risk: ${risk}`, tone: "risk" } as const]),
    ...(same.length === 0 ? [] : [{ text: `same file as ${prSpan(same)}`, tone: "conflict" } as const]),
  ];
}

function gateText(job: FixJob, tz: string, helped: boolean): string {
  if (job.gates.length === 0) return "no gate result in the log";
  const text = job.gates
    .map((g) => {
      const issues = g.newIssues === undefined ? "" : `, ${plural(g.newIssues, "new issue")}`;
      const failing = g.failing.length === 0 ? "" : ` (${g.failing.join("; ")})`;
      return `round ${g.round} at ${formatClock(g.at, tz)}: ${g.status === "TIMEOUT" ? "no answer in time" : g.status}${issues}${failing}`;
    })
    .join(", then ");
  return helped ? `${text} (green after a human stepped in)` : text;
}

function prFacts(job: FixJob, report: Report, open: readonly FixJob[], helped: boolean): [string, string][] {
  const same = sameFile(job, open);
  const risk = highRisk(job);
  return [
    ["SonarQube said", job.message ?? job.rule ?? job.issueKey],
    ...(job.file === undefined ? [] : [["Where", `\`${job.file}\``] as [string, string]]),
    ...(job.rule === undefined ? [] : [["Rule", job.rule] as [string, string]]),
    ["Gate", gateText(job, report.timeZone, helped)],
    ...(risk === undefined ? [] : [["Why it's risky", `by its path only: ${risk}`] as [string, string]]),
    ...(same.length === 0 ? [] : [["May conflict with", `${prSpan(same)}, which fix an issue in the same file`] as [string, string]]),
    ["Written by", "The agent wrote the code in this PR. I never merge."],
  ];
}

function readyRow(job: FixJob, report: Report, open: readonly FixJob[]): Row {
  const helped = job.prNumber !== undefined && helpedPrs(report).has(job.prNumber);
  return {
    stamp: isUnchecked(job) ? "CHECK BY HAND" : "READY TO REVIEW",
    title: issueOf(job),
    ...whereOf(job),
    ...linkOf(job),
    badges: riskBadges(job, open),
    facts: prFacts(job, report, open, helped),
  };
}

/** The row to read before any other, or undefined when there is no open PR. */
export function lookFirstRow(report: Report): Row | undefined {
  const jobs = jobsOf(report);
  const { lookFirst } = report.summary;
  const job = lookFirst === null ? undefined : jobs.find((j) => j.prNumber !== undefined && j.prNumber === lookFirst.prNumber && j.prUrl === (lookFirst.prUrl ?? undefined));
  return job === undefined ? undefined : readyRow(job, report, openPrs(jobs));
}

/** "#53 and #68 …" for each set of high-risk open PRs that touch one file. */
export function riskyConflicts(report: Report): string[] {
  const open = openPrs(jobsOf(report));
  const seen = new Set<string>();
  return byRisk(open).flatMap((job) => {
    const same = sameFile(job, open);
    if (seen.has(job.jobId) || same.length === 0 || highRisk(job) === undefined) return [];
    for (const j of [job, ...same]) seen.add(j.jobId);
    return [`${prSpan([job, ...same]).replace(/, (?=#\d+$)/, " and ")} fix issues in the same file (\`${packagePath(filePath(job) ?? "")}\`), so they may conflict.`];
  });
}

function readySection(report: Report): Section {
  const jobs = jobsOf(report);
  const open = openPrs(jobs);
  const green = byRisk(jobs.filter(isGreen));
  const { greenUnaided, greenAfterHuman } = report.summary.counts;
  const split = greenAfterHuman === 0 ? "" : ` ${greenUnaided} got there without help, ${greenAfterHuman} after a human stepped in.`;
  const high = green.filter((j) => highRisk(j) !== undefined);
  const rest = green.filter((j) => highRisk(j) === undefined);
  const row = (job: FixJob): Row => readyRow(job, report, open);
  const fold = high.length > 0 && rest.length > 1;
  return {
    id: "ready",
    heading: "Case file: ready to review",
    count: green.length,
    intro: `Their quality gate was green.${split} Riskiest first, judged by file path. I never merge.`,
    rows: (fold ? high : green).map(row),
    ...(fold ? { more: { label: `${rest.length} more PRs, none in a high-risk path`, rows: rest.map(row) } } : {}),
  };
}

const asItem = (job: FixJob, open: readonly FixJob[]): Item => ({ title: issueOf(job), ...whereOf(job), ...linkOf(job), badges: riskBadges(job, open) });

function byHandSection(report: Report): Section {
  const jobs = jobsOf(report);
  const open = openPrs(jobs);
  const unchecked = byRisk(jobs.filter(isUnchecked));
  const high = unchecked.filter((j) => highRisk(j) !== undefined).length;
  const [only] = unchecked;
  const one = only === undefined || unchecked.length > 1 ? undefined : readyRow(only, report, open);
  const all: Row = {
    stamp: "CHECK BY HAND",
    title: `${unchecked.length} PRs got no SonarQube verdict during the night: ${prSpan(unchecked)}`,
    badges: high === 0 ? [] : [{ text: `${high} high risk`, tone: "risk" }],
    facts: [["What that means", "They are open, but nothing had checked them when the shift ended."]],
    items: unchecked.map((job) => asItem(job, open)),
  };
  return { id: "by-hand", heading: "Check by hand", count: unchecked.length, rows: unchecked.length === 0 ? [] : [one ?? all] };
}

/** The jobs an incident stopped, matched by the cause of their error. */
function jobsHitBy(incident: Incident, jobs: readonly FixJob[]): FixJob[] {
  const { kind, rawError } = incident;
  if (kind === "budget") return jobs.filter((j) => j.notFinished !== undefined || j.waiting !== undefined);
  if (kind === "gate timeout") return jobs.filter(isUnchecked);
  if (kind !== "failure" || rawError === null) return [];
  return jobs.filter((j) => j.error !== undefined && failureCause(j.error) === failureCause(rawError));
}

function incidentStamp({ kind, lostRuns }: Incident): { stamp?: Stamp } {
  if (kind === "gate timeout") return { stamp: "CHECK BY HAND" };
  return kind === "failure" && lostRuns >= REPEAT_LIMIT ? { stamp: "LOST TO OUTAGE" } : {};
}

/** What an incident cost, in a few words. */
function impactOf({ kind, budgetPercent }: Incident, hit: number): string {
  if (budgetPercent !== null) return `${budgetPercent}% of the run budget`;
  if (kind === "budget") return `${plural(hit, "fix", "fixes")} had to wait`;
  if (kind === "gate timeout") return `${plural(hit, "PR")} unchecked`;
  return hit === 0 ? "" : `${plural(hit, "job")} hit`;
}

function incidentRow(incident: Incident, report: Report): Row {
  const { start, end, title, text, budgetPercent, rawError, count } = incident;
  const jobs = jobsOf(report);
  const items = byRisk(jobsHitBy(incident, jobs)).map((job) => asItem(job, openPrs(jobs)));
  return {
    ...incidentStamp(incident),
    ...(start === null ? {} : { time: formatSpan(start, end ?? start, report.timeZone) }),
    title,
    badges: budgetPercent === null ? [] : [{ text: `${budgetPercent}% of the run budget`, tone: "risk" }],
    facts: [
      ["What happened", text],
      ["How often", plural(count, "time")],
    ],
    ...(rawError === null ? {} : { raw: rawError }),
    items,
    impact: impactOf(incident, items.length),
  };
}

/** The part before the first colon, when there is one: the rest of the sentence is in the detail. */
function headline(text: string): string {
  const first = firstSentence(text);
  const colon = first.indexOf(": ");
  return (colon < 0 ? first : first.slice(0, colon)).replaceAll("**", "").replace(/\.$/, "");
}

const mistakeRow = ({ text, aiWritten }: Report["summary"]["mistakes"][number]): Row => ({
  title: headline(text),
  badges: aiWritten ? [AI_BADGE] : [],
  facts: [["In full", text.replaceAll("**", "")]],
});

function humanRows(report: Report): Row[] {
  const { humanActions, timeZone } = report;
  const when = (iso: string): string => `${formatDay(Date.parse(iso), timeZone)} ${formatClock(Date.parse(iso), timeZone)}`;
  return (humanActions?.actions ?? []).map((a) => ({
    stamp: "A HUMAN DID THIS",
    time: formatClock(Date.parse(a.at), timeZone),
    title: a.what,
    badges: a.recordedAfterTheFact ? [{ text: "recorded after the fact", tone: "note" }] : [],
    facts: [
      ["Who", a.who],
      ["What", a.what],
      ["Affects", a.affects],
      ...(a.greenAfter.length === 0 ? [] : [["Green after this", a.greenAfter.map((n) => `#${n}`).join(", ")] as const]),
      ["Evidence", a.evidence],
      ["Recorded", when(a.recorded_at)],
      ...(a.confirmed_by === undefined ? [] : [["Confirmed by", a.confirmed_by] as const]),
      ["Proof", `human-actions.jsonl, sha256 \`${humanActions?.sha256 ?? ""}\``],
    ],
  }));
}

function decisionItem(job: FixJob): Item {
  const { decision } = job;
  return { title: issueOf(job), ...whereOf(job), ...linkOf(job), badges: [], ...(decision === undefined ? {} : { ai: { reason: decision.reason, options: decision.options } }) };
}

/** One row per question; questions about the same rule in the same file share a row. */
function decisionRows(jobs: readonly FixJob[]): Row[] {
  const groups = Map.groupBy(jobs, (j) => [j.repo, j.rule ?? j.issueKey, filePath(j) ?? j.jobId].join("\n"));
  return [...groups.values()].map((group) => {
    const items = group.map(decisionItem);
    const [first] = items;
    const same: Badge[] = items.length < 2 ? [] : [{ text: `${items.length} alike in this file`, tone: "note" }];
    return { stamp: "YOUR CALL", title: first?.title ?? "", ...(first?.where === undefined ? {} : { where: first.where }), badges: same, facts: [], items };
  });
}

function docsRows(report: Report): Row[] {
  return claimDecisionItems(claimsOf(report)).map(({ text, aiWritten }) => ({
    title: text.replace(/ \(`[^`]+`\)/g, "").replace(/\.$/, ""),
    badges: aiWritten ? [AI_BADGE] : [],
    facts: [["In full", text]],
  }));
}

const section = (id: string, heading: string, rows: readonly Row[], intro?: string, count = rows.length): Section => ({
  id, heading, rows, count, ...(intro === undefined ? {} : { intro }),
});

/** Every section that has something to show, in reading order. */
export function sectionsOf(report: Report): Section[] {
  const { incidents, mistakes, counts } = report.summary;
  const decisions = jobsOf(report).filter((j) => j.decision !== undefined);
  return [
    readySection(report),
    byHandSection(report),
    section("around", "Incident report", incidents.map((i) => incidentRow(i, report))),
    section("mistakes", "Memo: what I got wrong", mistakes.map(mistakeRow)),
    section("human", "Visitor sign-in sheet", humanRows(report), "People write this list, never me. It changes none of my counts."),
    section("your-call", "Your call", decisionRows(decisions), "I changed nothing for these. My reasons are inside.", counts.yourCall),
    section("docs", "Docs vs code", docsRows(report), `From ${plural(report.facts.claims.checked, "checked claim")}. I open no PR for these.`),
  ].filter((s) => s.count > 0);
}
