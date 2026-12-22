import { prNumbersIn } from "../report/human-actions.js";
import { REPEAT_LIMIT } from "../report/summary.js";
import { formatClock, formatSpan, plural } from "../report/text.js";
import type { Incident, Report } from "./report.js";
import { signoffFor } from "./signoffs.js";

/** William's lines, all from the report: the fact first in plain words, then at most one short aside. */

/** One William face per mood; each has three eyebag depths in site/assets/william. */
export const ALL_MOODS = ["neutral", "sip", "frazzled", "sheepish", "sigh", "wince"] as const;
export type Mood = (typeof ALL_MOODS)[number];

export interface Stop {
  readonly say: string;
  readonly mood: Mood;
  /** The id of what the line is about. */
  readonly on: string;
}

export const MAX_STOPS = 7;

export const isBadNight = (report: Report): boolean => /bad|rough/i.test(report.summary.verdict);

/** The face for the whole night, and how deep the eyebags are (1 to 3). */
export function moodOf(report: Report): { readonly mood: Mood; readonly eyebags: 1 | 2 | 3 } {
  if (isBadNight(report)) return { mood: "frazzled", eyebags: 3 };
  return /clean/i.test(report.summary.verdict) ? { mood: "sip", eyebags: 1 } : { mood: "neutral", eyebags: 2 };
}

export function joinWords(parts: readonly string[]): string {
  if (parts.length < 3) return parts.join(" and ");
  return `${parts.slice(0, -1).join(", ")}, and ${parts.at(-1) ?? ""}`;
}

const repeatedFailures = (report: Report): Incident[] => report.summary.incidents.filter((i) => i.kind === "failure" && i.lostRuns >= REPEAT_LIMIT);

/** Whether the verdict and its reason already name the lost runs, as "38 runs were lost to the same error". */
export function saysLostRuns({ summary }: Report): boolean {
  const { lostRuns } = summary.counts;
  return lostRuns > 0 && new RegExp(`\\b${lostRuns} runs?\\b`).test(`${summary.verdict} ${summary.reason}`);
}

/**
 * "37 PRs to review, 5 calls for you, and 38 runs lost to one error", without the zeros.
 * With `leaveOutLost` the lost runs are dropped (for a line that sits next to one that says them), leaving "37 PRs to review, 5 calls for you".
 */
export function tally(report: Report, leaveOutLost = false): string {
  const { prs, yourCall, lostRuns } = report.summary.counts;
  const [failure, ...others] = repeatedFailures(report);
  const oneError = others.length === 0 && failure?.lostRuns === lostRuns ? " to one error" : "";
  const counts = [
    ...(prs === 0 ? [] : [`${plural(prs, "PR")} to review`]),
    ...(yourCall === 0 ? [] : [`${plural(yourCall, "call")} for you`]),
  ];
  if (leaveOutLost) return counts.join(", ");
  return joinWords([...counts, ...(lostRuns === 0 ? [] : [`${plural(lostRuns, "run")} lost${oneError}`])]);
}

function openingLine(report: Report): string {
  const { verdict, reason } = report.summary;
  const all = tally(report);
  if (all === "") return `${verdict} ${reason}`;
  const night = isBadNight(report) ? "Rough night" : verdict.replace(/^An? (\w)/, (_, c: string) => c.toUpperCase()).replace(/\.$/, "");
  return `${night}: ${all}.`;
}

function lookFirstLine({ summary: { lookFirst } }: Report): string | undefined {
  if (lookFirst === null || lookFirst.prNumber === null) return undefined;
  const start = `Look at PR #${lookFirst.prNumber} first.`;
  const area = /^high risk by path: (.+)$/.exec(lookFirst.why)?.[1];
  if (area === undefined) return `${start} It's ${lookFirst.why}.`;
  // A sorting fix touches the code that orders things; it does not change the order today.
  if (/\bsort/i.test(lookFirst.issue)) return `${start} It touches the code that sorts things in ${area}. The order is the same today, but check it.`;
  return `${start} It changes the ${area} code.`;
}

function incidentLine(report: Report): string | undefined {
  const { incidents, mistakes } = report.summary;
  const [failure] = repeatedFailures(report);
  if (failure !== undefined && failure.start !== null) {
    const [from, to] = [formatClock(failure.start, report.timeZone), formatClock(failure.end ?? failure.start, report.timeZone)];
    const sorry = mistakes.some((m) => m.text.includes("stopped after three")) ? " I should've stopped after three. My bad." : "";
    return `From ${from} to ${to}, ${failure.count} fixes failed with the same error.${sorry}`;
  }
  const [first] = incidents;
  if (first === undefined) return undefined;
  return `${first.title}${first.start === null ? "" : ` (${formatSpan(first.start, first.end ?? first.start, report.timeZone)})`}.`;
}

type Action = NonNullable<Report["humanActions"]>["actions"][number];

/** What a person did in a few words, or undefined when the entry fits no known kind. */
function shortAction(action: Action, tz: string): string | undefined {
  const at = formatClock(Date.parse(action.at), tz);
  if (/^re-?enabled\b.*\bActions\b/i.test(action.what)) return `switched CI back on at ${at}`;
  const prs = prNumbersIn(action.what).size;
  return /\breopened\b/i.test(action.what) && prs > 0 ? `restarted CI on ${plural(prs, "PR")} at ${at}` : undefined;
}

function humanLine({ humanActions, timeZone }: Report): string | undefined {
  const actions = humanActions?.actions ?? [];
  const [first] = actions;
  if (first === undefined) return undefined;
  const words = actions.map((a) => shortAction(a, timeZone)).filter((w) => w !== undefined);
  const known = words.length === actions.length && words.length <= 3;
  const did = known ? joinWords(words) : `stepped in ${plural(actions.length, "time")}, first at ${formatClock(Date.parse(first.at), timeZone)}`;
  return `A human ${did}. Nothing else is on the human log.`;
}

function yourCallLine({ facts: { forYouToDecide } }: Report): string | undefined {
  const n = forYouToDecide.length;
  if (n === 0) return undefined;
  const falseAlarms = forYouToDecide.filter((d) => /\bfalse positive\b/i.test(d.reason)).length;
  const start = `${plural(n, "issue")} I didn't fix on purpose.`;
  if (falseAlarms === 0) return `${start} My reasons are inside, but it's your call.`;
  if (falseAlarms < n) return `${start} I think ${falseAlarms} of them ${falseAlarms === 1 ? "is a false alarm" : "are false alarms"}, but that's your call.`;
  return `${start} I think ${n === 1 ? "it's a false alarm" : "they're false alarms"}, but that's your call.`;
}

/** The stops that have something to say, always ending with one sign-off line and then the catchphrase. */
export function tourOf(report: Report): Stop[] {
  const stops: { say: string | undefined; mood: Mood; on: string }[] = [
    { say: openingLine(report), mood: moodOf(report).mood, on: "postcard" },
    { say: lookFirstLine(report), mood: "neutral", on: "look-first" },
    { say: incidentLine(report), mood: "sheepish", on: "around" },
    { say: humanLine(report), mood: "sip", on: "human" },
    { say: yourCallLine(report), mood: "neutral", on: "your-call" },
    { say: signoffFor(report.date, isBadNight(report)), mood: isBadNight(report) ? "sheepish" : "sip", on: "postcard" },
    { say: "Welp, time to sleep!", mood: "sigh", on: "postcard" },
  ];
  return stops.flatMap(({ say, mood, on }) => (say === undefined ? [] : [{ say, mood, on }]));
}
