import { packagePath } from "../report/plain.js";
import { formatClock, formatDuration, plural } from "../report/text.js";
import { esc, inline, link, pixelText } from "./html.js";
import type { Report, ReportLinks } from "./report.js";
import { lookFirstRow, riskyConflicts, type Badge, type Item, type Row, type Section, type Stamp } from "./sections.js";
import { isBadNight, moodOf, tally, type Mood } from "./tour.js";

/** The desk's HTML, in three layers: the glance, one line per item, and a detail that opens on click. */

const STAMP_TONES: Readonly<Record<Stamp, string>> = {
  "READY TO REVIEW": "olive", "CHECK BY HAND": "amber", "YOUR CALL": "amber", "LOST TO OUTAGE": "brick", "A HUMAN DID THIS": "deep",
};

export const facePath = (mood: Mood, eyebags: number): string => `assets/william/${mood}-${eyebags}.png`;

const stampHtml = (stamp: Stamp): string => `<span class="stamp ${STAMP_TONES[stamp]}">${stamp}</span>`;
const badgeHtml = ({ text, tone }: Badge): string => `<span class="badge ${tone}">${esc(text)}</span>`;
const badgesHtml = (badges: readonly Badge[]): string => (badges.length === 0 ? "" : `<span class="badges">${badges.map(badgeHtml).join("")}</span>`);
const whereHtml = (where: string | undefined): string => (where === undefined ? "" : `<span class="where">${esc(where)}</span>`);
const linkHtml = (item: Item): string => (item.link === undefined ? "" : link(item.link.label, item.link.url, "pr"));

function aiHtml(ai: Item["ai"]): string {
  if (ai === undefined) return "";
  const options = ai.options.map((o) => `<li>${inline(o)}</li>`).join("");
  return `<div class="ai-text"><span class="badge ai">AI-written</span><p>${inline(ai.reason)}</p>${options === "" ? "" : `<p>Options:</p><ol>${options}</ol>`}</div>`;
}

const itemHtml = (item: Item): string => `<li><span class="title">${inline(item.title)}</span> ${whereHtml(item.where)} ${badgesHtml(item.badges)} ${linkHtml(item)}${aiHtml(item.ai)}</li>`;

function detailHtml(row: Row): string {
  const facts = row.facts.map(([label, text]) => `<div><dt>${esc(label)}</dt><dd>${inline(text)}</dd></div>`).join("");
  const items = (row.items ?? []).map(itemHtml).join("");
  return [
    facts === "" ? "" : `<dl>${facts}</dl>`,
    row.raw === undefined ? "" : `<p class="label">The first error, as logged</p><pre>${esc(row.raw)}</pre>`,
    items === "" ? "" : `<ul class="items">${items}</ul>`,
    aiHtml(row.ai),
  ].join("");
}

export function rowHtml(row: Row): string {
  const time = row.time === undefined ? "" : `<span class="time">${esc(row.time)}</span>`;
  const summary = `${row.stamp === undefined ? "" : stampHtml(row.stamp)}${time}<span class="title">${inline(row.title)}</span>${badgesHtml(row.badges)}`;
  return `<li class="row"><details><summary>${summary}</summary><div class="detail">${detailHtml(row)}</div></details>${linkHtml(row)}</li>`;
}

const rowsHtml = (rows: readonly Row[]): string => `<ul class="rows">${rows.map(rowHtml).join("")}</ul>`;

export function sectionHtml({ id, heading, count, intro, rows, more }: Section): string {
  return [
    `<section class="part" id="${id}" aria-labelledby="${id}-title"><h2 id="${id}-title">${esc(heading)} <b>${count}</b></h2>`,
    intro === undefined ? "" : `<p class="intro">${esc(intro)}</p>`,
    rowsHtml(rows),
    more === undefined ? "" : `<details class="more"><summary>${esc(more.label)}</summary>${rowsHtml(more.rows)}</details>`,
    "</section>",
  ].join("");
}

export function chainHtml({ logChain }: Report): string {
  if (logChain === null || logChain.lines === 0) return "";
  const text = logChain.ok ? `LOG CHAIN VERIFIED ✓ ${logChain.lines}` : "LOG CHAIN NOT VERIFIED";
  return `<span class="chain ${logChain.ok ? "olive" : "brick"}" title="${esc(plural(logChain.lines, "log line"))}">${pixelText(text, 2)}</span>`;
}

/** `13:44`, or nothing when the log has no times. */
export const clockOf = (ms: number | null, report: Report): string => (ms === null ? "" : formatClock(ms, report.timeZone));

export function shiftText(report: Report): string {
  const { start, end } = report.facts;
  return start === null || end === null ? "" : `${clockOf(start, report)}–${clockOf(end, report)}`;
}

/** `22 DEC` for the postmark. */
export const postmarkDay = (date: string): string =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(Date.parse(`${date}T00:00:00Z`)).toUpperCase();

function postmark(report: Report): string {
  const text = (y: number, words: string): string => `<text x="39" y="${y}" text-anchor="middle" font-size="13" fill="currentColor" stroke="none" font-family="monospace">${esc(words)}</text>`;
  return `<svg class="mark" width="78" height="78" viewBox="0 0 78 78" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><circle cx="39" cy="39" r="35"/><circle cx="39" cy="39" r="25"/>${text(37, postmarkDay(report.date))}${text(51, clockOf(report.facts.end, report))}</svg>`;
}

function numbersHtml({ summary: { counts } }: Report): string {
  const number = (n: number, label: string, tone: string): string => `<div class="${tone}">${pixelText(String(n), 5)}<span>${label}</span></div>`;
  return `<div class="nums">${number(counts.prs, counts.prs === 1 ? "PR to review" : "PRs to review", "olive")}${number(counts.yourCall, "your call", "amber")}${number(counts.lostRuns, counts.lostRuns === 1 ? "run lost" : "runs lost", "brick")}</div>`;
}

function postcardHtml(report: Report): string {
  const { verdict, reason } = report.summary;
  const { mood, eyebags } = moodOf(report);
  const { durationMs, end } = report.facts;
  const all = tally(report);
  const shift = shiftText(report);
  return [
    `<article class="card post" id="postcard"><div class="view"><img alt="" src="assets/postcard.svg"><div class="greet">${pixelText("GREETINGS FROM", 2)}${pixelText("LAST NIGHT", 4, "brick")}</div>`,
    `<div class="band ${isBadNight(report) ? "bad" : ""}">${pixelText(verdict.replace(/^An? /, "").replace(/\.$/, ""), 3)}</div></div>`,
    `<div class="back"><div class="postage"><img alt="" src="${facePath(mood, eyebags)}"></div>${postmark(report)}`,
    `<p class="dear">Dear day shift,<br>${all === "" ? "" : `${esc(all)}.`}</p>`,
    numbersHtml(report),
    `<p class="why"><strong>${esc(verdict)}</strong> ${esc(reason)}</p>`,
    shift === "" ? "" : `<p class="shift">Shift ${shift} (${formatDuration(durationMs ?? 0)}, ${esc(report.timeZone)}). Handed over ${clockOf(end, report)}.</p>`,
    chainHtml(report),
    "</div></article>",
  ].join("");
}

function lookFirstHtml(report: Report): string {
  const row = lookFirstRow(report);
  const { lookFirst } = report.summary;
  if (row === undefined || lookFirst === null) return "";
  const why = `${lookFirst.why.charAt(0).toUpperCase()}${lookFirst.why.slice(1)}.`;
  const conflicts = riskyConflicts(report).map((text) => `<p class="conflict-line">${inline(text)}</p>`).join("");
  return [
    `<article class="card first" id="look-first"><div class="first-head"><h2>Look first</h2>${row.stamp === undefined ? "" : stampHtml(row.stamp)}</div>`,
    `<p class="first-title">${linkHtml(row)} <span class="title">${inline(row.title)}</span></p>`,
    `<p class="why">${esc(why)}${lookFirst.file === null ? "" : ` <span class="where">${esc(packagePath(lookFirst.file))}</span>`}</p>`,
    `<details><summary>Why, and what the gate said</summary><div class="detail">${detailHtml(row)}</div></details>${conflicts}</article>`,
  ].join("");
}

export function deskHtml(report: Report, sections: readonly Section[]): string {
  const { opener } = report;
  const intro = opener === null ? "" : `<p class="opener">${esc(opener)} <span class="badge ai">AI-written</span></p>`;
  const nothing = sections.length === 0 ? `<p class="opener">Nothing needs you this morning.</p>` : "";
  return `${postcardHtml(report)}${intro}${lookFirstHtml(report)}${sections.map(sectionHtml).join("")}${nothing}`;
}

export const navHtml = (sections: readonly Section[]): string =>
  [`<a class="tab" href="#postcard">Postcard</a>`, ...sections.map((s) => `<a class="tab" href="#${s.id}">${esc(s.tab)} <b>${s.count}</b></a>`)].join("");

/** The plain copies, always one click away. */
export const plainLinks = ({ report, onboarding }: ReportLinks): string =>
  [
    ...(report === null ? [] : [`<a class="tool" href="${esc(report)}">Plain report</a>`]),
    ...(onboarding === null ? [] : [`<a class="tool" href="${esc(onboarding)}">Onboarding</a>`]),
  ].join("");

export function terminalHtml(report: Report): string {
  const { verdict, reason } = report.summary;
  const shift = shiftText(report);
  const all = tally(report);
  return [
    `<h1>night-cartographer${shift === "" ? "" : ` · shift ${shift}`} · 1 message</h1>`,
    `<p>${esc(verdict)} ${esc(reason)}</p>`,
    all === "" ? "" : `<p>${esc(all)}.</p>`,
    `<p class="prompt">&gt; <span id="typed"></span><span id="cursor-term">_</span></p>`,
  ].join("");
}
