import { claimDecisionItems, factText } from "../map/facts.js";
import { isMapJob, isSweepJob, type FixJob, type NightFacts } from "./facts.js";
import { helpedBy, recordedAfter, type HumanAction, type HumanActionsFile } from "./human-actions.js";
import { firstSentence, packagePath, plainIssue, shorten } from "./plain.js";
import { byRisk, highRisk, sameFile } from "./risk.js";
import { failedJobs, incidentLine, isGreen, isUnchecked, summarize, type Incident, type NightSummary } from "./summary.js";
import { AI_WRITTEN, formatClock, formatDay, formatDuration, issueName, list, percent, plural, prRef, prSpan } from "./text.js";
import { timeline } from "./timeline.js";

export { checkTimeZone, formatClock, formatDay, formatDuration } from "./text.js";

/**
 * The morning report, written from `NightFacts` by plain templates in three layers: a glance (verdict,
 * shift, three numbers, where to look first), one line per item, then everything else inside `<details>`.
 * Text that came from a model is marked "(AI-written)".
 */

export interface RenderOptions {
  /** IANA time zone for every time shown, e.g. `UTC` or `Europe/London`. */
  readonly timeZone: string;
  /** Used only for the date of an empty night, which has no times of its own. */
  readonly now: number;
  /** One line from a model, shown labelled; the report is complete without it. */
  readonly opener?: string;
  readonly humanActions?: HumanActionsFile;
  readonly logChain?: LogChain;
  /** Final SHA-256 chain hash of `run-log.jsonl`, shown under Run facts for verification. */
  readonly runLogHash?: string;
}

/** What checking the run log's hash chain found. */
export interface LogChain {
  readonly ok: boolean;
  readonly lines: number;
  readonly problems: readonly string[];
}

export interface MorningReport {
  readonly date: string;
  /** The glance and the one-line rows: what Discord gets. */
  readonly main: string;
  readonly details: string;
  readonly markdown: string;
}

/** At most this many of my mistakes, PR links or PRs to review before the rest moves to the details. */
export const MAX_LIST = 5;

const DAY_MS = 24 * 3_600_000;

/** The morning the report is for: the day after its night, else the day of its last line, else today. */
export function morningDate(facts: NightFacts, options: Pick<RenderOptions, "timeZone" | "now">): string {
  if (facts.night !== undefined) return new Date(Date.parse(`${facts.night}T12:00:00Z`) + DAY_MS).toISOString().slice(0, 10);
  return formatDay(facts.end ?? options.now, options.timeZone);
}

/** Where the issue is: the path from its package on, after the repo's name when the night had several repos. */
function whereTag(job: FixJob, facts: NightFacts): string {
  const repo = new Set(facts.fixJobs.map((j) => j.repo)).size > 1 ? [job.repo] : [];
  const parts = [...repo, ...(job.file === undefined ? [] : [`\`${packagePath(job.file)}\``])];
  return parts.length === 0 ? "" : ` · ${parts.join(" ")}`;
}

const bulleted = (items: readonly string[]): string[] => items.map((item) => `- ${item}`);

const section = (heading: string, rows: readonly string[], intro?: string): string[] =>
  rows.length === 0 ? [] : [`## ${heading}`, "", ...(intro === undefined ? [] : [intro, ""]), ...bulleted(rows), ""];

const block = (summary: string, lines: readonly string[]): string[] =>
  lines.length === 0 ? [] : ["<details>", `<summary>${summary}</summary>`, "", ...lines, "", "</details>", ""];

// Layer 1: the glance

function shiftLine(facts: NightFacts, tz: string): string[] {
  if (facts.start === undefined || facts.end === undefined) return [];
  const budget = facts.budget === undefined ? "" : ` Used ${facts.budget.used} of ${facts.budget.max} Tirion runs.`;
  return [`On shift ${formatClock(facts.start, tz)}–${formatClock(facts.end, tz)} (${formatDuration(facts.end - facts.start)}), times are ${tz}.${budget}`];
}

function numbersLine({ counts }: NightSummary, facts: NightFacts): string[] {
  if (facts.fixJobs.length === 0) return [];
  const share = counts.lostRuns === 0 || counts.lostBudgetPercent === undefined ? "" : ` (${counts.lostBudgetPercent}% of the budget)`;
  return [`**${counts.prs}** ${counts.prs === 1 ? "PR" : "PRs"} opened · **${counts.yourCall}** your call · **${counts.lostRuns}** ${counts.lostRuns === 1 ? "run" : "runs"} lost${share}`];
}

function lookFirstLine({ lookFirst, counts }: NightSummary): string[] {
  if (lookFirst !== undefined) {
    const { job, why } = lookFirst;
    const where = job.file === undefined ? "" : `, in \`${packagePath(job.file)}\``;
    return [`**Look first:** ${prRef(job)} · ${plainIssue(job)}${where}. ${why.charAt(0).toUpperCase()}${why.slice(1)}.`];
  }
  return counts.yourCall === 0 ? [] : [`**Look first:** the ${plural(counts.yourCall, "question")} under "For you to decide".`];
}

function glance(facts: NightFacts, summary: NightSummary, options: RenderOptions, date: string): string[] {
  const lines = [...shiftLine(facts, options.timeZone), ...numbersLine(summary, facts), ...lookFirstLine(summary)];
  return [
    `# Morning report, ${date}`,
    "",
    ...(options.opener === undefined ? [] : [`> ${options.opener} ${AI_WRITTEN}`, ""]),
    `**${summary.verdict}** ${summary.reason}`,
    "",
    ...(lines.length === 0 ? [] : [...bulleted(lines), ""]),
  ];
}

// Layer 2: one line per item

const ALL_MISTAKES = "Everything I got wrong";

const mistakeRows = ({ mistakes }: NightSummary): string[] => mistakes.map((m) => (m.aiWritten ? `${m.text} ${AI_WRITTEN}` : m.text));

function humanRows({ actions }: NightSummary, file: HumanActionsFile | undefined, tz: string): string[] {
  const rows = actions.map((a) => `${formatClock(Date.parse(a.at), tz)} · ${a.who}: ${a.what}.${recordedAfter(a) ? " _(recorded after the fact)_" : ""}`);
  const bad = file?.unreadable ?? 0;
  return bad === 0 ? rows : [...rows, `${plural(bad, "line")} of human-actions.jsonl couldn't be read.`];
}

const decisionJobs = (facts: NightFacts): FixJob[] => facts.fixJobs.filter((j) => j.decision !== undefined);

const MAX_REASON = 100;

const decisionRows = (facts: NightFacts): string[] =>
  decisionJobs(facts).map((job) => {
    const pr = job.prNumber === undefined ? "no PR" : `I closed ${prRef(job)}`;
    return `**${plainIssue(job)}**${whereTag(job, facts)} · ${pr} · ${shorten(firstSentence(job.decision?.reason ?? ""), MAX_REASON)} ${AI_WRITTEN}`;
  });

function readyRows(facts: NightFacts, actions: readonly HumanAction[]): string[] {
  const open = facts.fixJobs.filter((j) => isGreen(j) || isUnchecked(j));
  return byRisk(facts.fixJobs.filter(isGreen)).map((job) => {
    const risk = highRisk(job);
    const same = sameFile(job, open);
    const badges = [
      ...(risk === undefined ? [] : [`**high risk: ${risk}**`]),
      ...(same.length === 0 ? [] : [`same file as ${prSpan(same)}`]),
      ...(helpedBy(job, actions) === undefined ? [] : ["green after a human stepped in"]),
    ];
    return `${plainIssue(job)} · ${prRef(job)}${whereTag(job, facts)}${badges.map((b) => ` · ${b}`).join("")}`;
  });
}

const restTitle = (n: number): string => `Ready to review: the other ${n}`;

/** The riskiest rows, then where the rest is and how many of those are high risk too. */
function topReady(facts: NightFacts, ready: readonly string[]): string[] {
  const highInRest = byRisk(facts.fixJobs.filter(isGreen)).slice(MAX_LIST).filter((j) => highRisk(j) !== undefined).length;
  return list(ready, MAX_LIST, (n) => `…and ${n} more${highInRest === 0 ? "" : `, ${highInRest} of them high risk,`} under "${restTitle(n)}" below.`);
}

function readyIntro({ counts }: NightSummary, facts: NightFacts, actions: readonly HumanAction[]): string {
  const helped = facts.fixJobs.filter((j) => helpedBy(j, actions) !== undefined);
  const split = helped.length === 0 ? "" : `: ${counts.greenUnaided} without help, ${counts.greenAfterHuman} after a human stepped in (${prSpan(helped)})`;
  return `${plural(counts.greenGates, "green gate")}${split}. I never merge. Each row starts with what SonarQube said, riskiest first.`;
}

function prRefs(jobs: readonly FixJob[]): string {
  const [first] = jobs;
  if (first === undefined || jobs.length <= MAX_LIST) return jobs.map(prRef).join(", ");
  return `${jobs.length} PRs (${prSpan(jobs)}, starting with ${prRef(first)})`;
}

function needsYou(facts: NightFacts): string[] {
  const items: string[] = [];
  const unchecked = facts.fixJobs.filter(isUnchecked);
  const closed = facts.fixJobs.filter((j) => (j.result === "rejected by gate" || j.result === "change rejected") && j.prNumber !== undefined);
  const notFinished = facts.fixJobs.filter((j) => j.notFinished !== undefined).length;
  const waiting = facts.fixJobs.filter((j) => j.waiting !== undefined && j.notFinished === undefined);
  const failed = failedJobs(facts);
  if (unchecked.length > 0) items.push(`Check ${prRefs(unchecked)} by hand: no gate verdict.`);
  if (closed.length > 0) items.push(`Decide on the closed ${prRefs(closed)}: finish it by hand, or delete the branch.`);
  if (waiting.length > 0) {
    const when = waiting.length === 1 ? "it runs" : "they run";
    items.push(`${plural(waiting.length, "fix job is", "fix jobs are")} still waiting in the queue; ${when} when the worker next starts.`);
  }
  if (notFinished > 0) items.push(`${plural(notFinished, "fix job")} not finished when the night ended (not failed); still in the queue for the next start.`);
  if (failed > 0) items.push(`Decide whether to re-queue the ${plural(failed, "failed job")}.`);
  if (facts.ending === "no sign-off") items.push("Check whether the worker is still running: it never signed off.");
  return items;
}

function docsRow(facts: NightFacts): string[] {
  const n = claimDecisionItems(facts.claims).length;
  return n === 0 ? [] : [`${plural(n, "place")} to correct, from ${plural(facts.claims.checked, "checked claim")}. I open no PR for these.`];
}

/** The worker's log and the people's file, each with its own proof, side by side. */
function receiptLine({ logChain, humanActions }: RenderOptions): string[] {
  const parts: string[] = [];
  if (logChain !== undefined && logChain.lines > 0) {
    const lines = plural(logChain.lines, "line");
    parts.push(logChain.ok ? `Run log chain verified ✓ (${lines})` : `Run log chain NOT verified (${plural(logChain.problems.length, "problem")} in ${lines})`);
  }
  if (humanActions !== undefined) parts.push(`human-actions.jsonl sha256 \`${humanActions.sha256}\``);
  return parts.length === 0 ? [] : [parts.join(" · "), ""];
}

// Layer 3: details

function decisionDetails(facts: NightFacts): string[] {
  return decisionJobs(facts).map((job) => {
    const options = (job.decision?.options ?? []).map((option, i) => `(${i + 1}) ${option}`).join(" ");
    const pr = job.prNumber === undefined ? "No PR." : `I closed ${prRef(job)}.`;
    return `**${issueName(job)}**${job.file === undefined ? "" : ` (${job.file})`}: ${job.decision?.reason ?? ""} Options: ${options} ${AI_WRITTEN} ${pr}`;
  });
}

/** Text shown exactly as logged, on one line. */
const code = (text: string): string => `\`${text.replace(/\s+/g, " ").trim().replaceAll("`", "'")}\``;

function incidentCard({ from, to, count, lostRuns, title, text, rawError }: Incident, facts: NightFacts, tz: string): string[] {
  const max = facts.budget?.max ?? 0;
  return [
    `**${title}**`,
    "",
    ...(from === undefined ? [] : [`- Start: ${formatClock(from, tz)}`, `- End: ${formatClock(to ?? from, tz)}`]),
    `- Count: ${count}`,
    ...(lostRuns === 0 || max === 0 ? [] : [`- Share of the budget: ${percent(lostRuns, max)} (${lostRuns} of ${max} runs)`]),
    ...(rawError === undefined ? [`- What happened: ${text}`] : [`- Error text${count === 1 ? "" : " (the first one)"}: ${code(rawError)}`]),
    "",
  ];
}

function humanDetails({ actions }: NightSummary, facts: NightFacts, tz: string): string[] {
  if (actions.length === 0) return [];
  const stamp = (iso: string): string => `${formatDay(Date.parse(iso), tz)} ${formatClock(Date.parse(iso), tz)}`;
  const cards = actions.flatMap((a) => {
    const helped = facts.fixJobs.filter((j) => helpedBy(j, [a]) !== undefined);
    return [
      `**${stamp(a.at)}, ${a.who}** (${a.kind}): ${a.what}.`,
      "",
      `- Affects: ${a.affects}`,
      ...(helped.length === 0 ? [] : [`- Gates that went green after this: ${prSpan(helped)}`]),
      `- Evidence: ${a.evidence}`,
      `- Recorded: ${stamp(a.recorded_at)}${recordedAfter(a) ? ", after the fact" : ""}`,
      ...(a.confirmed_by === undefined ? [] : [`- Confirmed by: ${a.confirmed_by}`]),
      "",
    ];
  });
  return [...cards, "People write this file, never the worker. It changes none of the counts taken from the run log."];
}

const cell = (value: string | number | undefined): string => {
  if (value === undefined) return "—";
  const flat = String(value).replaceAll("\n", " ");
  const short = flat.length > 80 ? `${flat.slice(0, 79)}…` : flat;
  return short.replaceAll("|", "\\|");
};

const RESULT_NAMES: Readonly<Record<string, string>> = { passed: "ready to review", "gate timeout": "gate never answered" };

function resultText(job: FixJob): string {
  if (job.result !== undefined) return RESULT_NAMES[job.result] ?? job.result;
  if (job.notFinished !== undefined) return `not finished (${job.notFinished.reason})`;
  if (job.waiting !== undefined) return `waiting (${job.waiting.kind})`;
  if (job.error !== undefined) return "failed";
  return job.tried ? "unfinished" : "not started";
}

function jobTable(facts: NightFacts): string[] {
  if (facts.fixJobs.length === 0) return [];
  const rows = facts.fixJobs.map((job) => {
    const gate = job.gates.length === 0 ? undefined : job.gates.map((g) => g.status).join(" → ");
    const rule = job.message === undefined ? (job.rule ?? job.issueKey) : `${job.rule ?? job.issueKey}: ${job.message}`;
    return `| ${cell(job.repo)} | ${cell(rule)} | ${cell(job.rounds)} | ${cell(gate)} | ${cell(resultText(job))} | ${job.prNumber === undefined ? "—" : prRef(job)} |`;
  });
  return ["| Repo | Rule and message | Rounds | Gate | Result | PR |", "|---|---|---|---|---|---|", ...rows];
}

function claimLines({ claims }: NightFacts): string[] {
  if (claims.checked + claims.contradictions.length + claims.brokenLinks.length + claims.wrong.length === 0) return [];
  return [
    `- Claims checked: ${claims.checked} (${claims.verified} verified, ${claims.unverified.length} unverified)`,
    `- Contradictions: ${claims.contradictions.length}`,
    `- Dead links in docs: ${claims.brokenLinks.length}`,
    `- Earlier claims proved wrong: ${claims.wrong.length}`,
    ...claims.unverified.map((c) => `- Unverified \`${c.file}:${c.line}\` (${factText(c)}): ${c.reason} ${AI_WRITTEN}`),
  ];
}

/** The startup manifest of the run (Node, omega-core, config hash), when the worker logged one. */
function manifestLines({ manifest }: NightFacts): string[] {
  if (manifest === undefined) return [];
  const parts = [`Node ${manifest.nodeVersion}`];
  if (manifest.omegaVersion !== null) parts.push(`omega-core ${manifest.omegaVersion}`);
  if (manifest.configHash !== null) parts.push(`config \`${manifest.configHash.slice(0, 12)}\``);
  return [`- Run manifest: ${parts.join(", ")}`];
}

function runFacts(facts: NightFacts, options: RenderOptions): string[] {
  const tz = options.timeZone;
  const t = (ms: number | undefined) => (ms === undefined ? "—" : `${formatDay(ms, tz)} ${formatClock(ms, tz)}`);
  const runs = facts.durableRuns.map((r) => `\`${r.runId}\` (${r.status})`).join(", ");
  const ended = { clean: "signed off cleanly", error: `stopped on an error: ${facts.endError ?? "no message"}`, "no sign-off": "no sign-off (log just stops)", unknown: "unknown (no worker events)" }[facts.ending];
  const others = facts.otherJobs.filter((j) => !isSweepJob(j.jobId) && !isMapJob(j.jobId)).length;
  const { logChain } = options;
  return [
    `- Night: ${facts.night ?? "unknown"} (a night runs from 12:00 UTC to 12:00 UTC and is named after the day it starts)`,
    `- Start: ${t(facts.start)}`,
    `- End: ${t(facts.end)}, ${ended}`,
    `- Duration: ${facts.start === undefined || facts.end === undefined ? "—" : formatDuration(facts.end - facts.start)}`,
    `- Tirion runs used: ${facts.budget === undefined ? "unknown" : `${facts.budget.used} of ${facts.budget.max}`}`,
    ...(facts.fallbackBudget === undefined ? [] : [`- Fallback runs used: ${facts.fallbackBudget.used} of ${facts.fallbackBudget.max}`]),
    `- Models: ${facts.models.length === 0 ? "none" : facts.models.join(", ")}`,
    `- Omega durable run: ${runs === "" ? "none recorded" : runs}`,
    `- Restarts recovered: ${facts.restarts.length}`,
    ...(others === 0 ? [] : [`- Other jobs run: ${others}`]),
    `- Run log: ${plural(facts.lines, "line")} read, ${facts.unreadable} unreadable`,
    ...(options.runLogHash === undefined ? [] : [`- Run log hash (SHA-256): \`${options.runLogHash}\``]),
    ...manifestLines(facts),
    ...(logChain === undefined || logChain.ok || logChain.lines === 0 ? [] : [`- First problem in the run log chain: ${logChain.problems[0] ?? "unknown"}`]),
  ];
}

function details(facts: NightFacts, summary: NightSummary, options: RenderOptions): string {
  const tz = options.timeZone;
  const mistakes = mistakeRows(summary);
  const decisions = decisionDetails(facts);
  const docs = claimDecisionItems(facts.claims).map((d) => (d.aiWritten ? `${d.text} ${AI_WRITTEN}` : d.text));
  const stories = facts.fixJobs.flatMap((j) => (j.gateStory === undefined ? [] : [`**${issueName(j)}** (${prRef(j)}): ${j.gateStory}.`]));
  const events = timeline(facts, tz).map((e) => e.text);
  const rest = readyRows(facts, summary.actions).slice(MAX_LIST);
  return [
    ...block(restTitle(rest.length), bulleted(rest)),
    ...(mistakes.length > MAX_LIST ? block(`${ALL_MISTAKES} (${mistakes.length})`, bulleted(mistakes)) : []),
    ...block(`Incident cards (${summary.incidents.length})`, summary.incidents.flatMap((i) => incidentCard(i, facts, tz))),
    ...block(`What a human did: evidence (${summary.actions.length})`, humanDetails(summary, facts, tz)),
    ...block(`For you to decide: reasons and options (${decisions.length})`, bulleted(decisions)),
    ...block(`Docs and code that disagree (${docs.length})`, bulleted(docs)),
    ...block(`All fix jobs (${facts.fixJobs.length})`, jobTable(facts)),
    ...block(`Gate rejections (${stories.length})`, bulleted(stories)),
    ...block("Map and verification", claimLines(facts)),
    ...block(`Timeline (${events.length})`, bulleted(events)),
    ...block("Run facts", runFacts(facts, options)),
    "Every fact here comes from `run-log.jsonl` by plain code, except what a human did, which comes from `human-actions.jsonl`. Only text marked (AI-written) comes from a model.",
  ].join("\n");
}

export function renderReport(facts: NightFacts, options: RenderOptions): MorningReport {
  const tz = options.timeZone;
  const date = morningDate(facts, options);
  const { humanActions } = options;
  const summary = summarize(facts, { timeZone: tz, humanActions: humanActions?.actions ?? [] });
  const mistakes = list(mistakeRows(summary), MAX_LIST, (n) => `…and ${n} more under "${ALL_MISTAKES}" below.`);
  const ready = readyRows(facts, summary.actions);
  const decisions = decisionRows(facts);
  const needs = needsYou(facts);
  const docs = docsRow(facts);
  const nothing = ready.length + decisions.length + needs.length + docs.length === 0;
  const main = [
    ...glance(facts, summary, options, date),
    ...section("What I got wrong", mistakes),
    ...section("What went wrong around me", summary.incidents.map((i) => incidentLine(i, tz))),
    ...section("What a human did", humanRows(summary, humanActions, tz)),
    ...section(`For you to decide (${decisions.length})`, decisions),
    ...section("Needs you", needs),
    ...section("Docs and code that disagree", docs),
    ...section(`Ready to review (${ready.length})`, topReady(facts, ready), readyIntro(summary, facts, summary.actions)),
    ...(nothing ? ["Nothing needs you this morning. The coffee's all yours.", ""] : []),
    ...receiptLine(options),
    "— your night shift",
  ].join("\n");
  const detailText = details(facts, summary, options);
  return { date, main, details: detailText, markdown: `${main}\n\n---\n\n${detailText}\n` };
}
