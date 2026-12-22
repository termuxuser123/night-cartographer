import { firstSentence } from "../report/plain.js";
import { formatClock, formatDuration, plural } from "../report/text.js";
import { esc, inline, link, pixelText } from "./html.js";
import type { Report, ReportLinks } from "./report.js";
import { lookFirstRow, riskyConflicts, type Badge, type Item, type Row, type Section } from "./sections.js";
import { isBadNight, moodOf, saysLostRuns, tally, type Mood } from "./tour.js";

/** The desk's HTML: one sheet of paper per section, laid out by site/style.css. */

export const facePath = (mood: Mood, eyebags: number): string => `assets/william/${mood}-${eyebags}.svg`;

const linkHtml = (item: Item): string => (item.link === undefined ? "" : link(item.link.label, item.link.url, "pr"));
const whereHtml = (where: string | undefined): string => (where === undefined ? "" : `<span class="where">${esc(where)}</span>`);

/** The one red margin note a line gets: its risk, or else the file it shares. */
export const noteOf = (badges: readonly Badge[]): string | undefined => badges.find((b) => b.tone === "risk" || b.tone === "conflict")?.text;
const noteHtml = (badges: readonly Badge[]): string => {
  const note = noteOf(badges);
  return note === undefined ? "" : `<span class="note">${esc(note)}</span>`;
};

const fieldsHtml = (facts: readonly (readonly [label: string, text: string])[]): string =>
  facts.map(([label, text]) => `<span class="lbl">${esc(label)}</span><span class="v">${inline(text)}</span>`).join("");

const itemHtml = (item: Item): string =>
  `<li>${[`<span class="title">${inline(item.title)}</span>`, whereHtml(item.where), noteHtml(item.badges), linkHtml(item)].filter((part) => part !== "").join(" ")}</li>`;
const itemsHtml = (items: readonly Item[] | undefined): string => (items === undefined || items.length === 0 ? "" : `<ul class="items">${items.map(itemHtml).join("")}</ul>`);

/** One line of a case file: a box, the title, a margin note and the PR; it opens into typed fields. */
export function rowHtml(row: Row, lookWhy?: string): string {
  const look = lookWhy !== undefined;
  const byAgent = row.badges.some((b) => b.tone === "ai") && !row.facts.some(([label]) => label === "Written by");
  const facts = [...(look ? [["Look first because", lookWhy] as const] : []), ...row.facts, ...(byAgent ? [["Written by", "The agent."] as const] : [])];
  const summary = `<span class="box" aria-hidden="true"></span><span class="t"><span>${inline(row.title)}</span></span>${noteHtml(row.badges)}${linkHtml(row)}`;
  return `<li class="row${look ? " look" : ""}"${look ? ' id="look-first"' : ""}><details${look ? " open" : ""}><summary>${summary}</summary><div class="fields">${fieldsHtml(facts)}${itemsHtml(row.items)}</div></details></li>`;
}

const head = (id: string, heading: string, note: string): string =>
  `<div class="formhead"><h2 id="${id}-title">${esc(heading)}</h2>${note === "" ? "" : `<span class="no">${esc(note)}</span>`}</div>`;
const sheet = (id: string, className: string, inner: string): string => `<section class="sheet ${className}" id="${id}" aria-labelledby="${id}-title">${inner}</section>`;
const introHtml = (intro: string | undefined): string => (intro === undefined ? "" : `<p class="intro">${esc(intro)}</p>`);

/** What a sheet says about its own size, top right. */
const NOTES: Readonly<Record<string, (count: number) => string>> = {
  ready: (n) => `${plural(n, "PR")} passed the gate`,
  "by-hand": (n) => plural(n, "PR"),
  around: (n) => plural(n, "incident"),
  human: () => "everything a human did",
  docs: (n) => plural(n, "claim"),
};
const noteFor = ({ id, count }: Section): string => NOTES[id]?.(count) ?? "";

interface Look {
  readonly row: Row;
  readonly why: string;
}

function lookOf(report: Report): Look | undefined {
  const row = lookFirstRow(report);
  const { lookFirst } = report.summary;
  if (row === undefined || lookFirst === null) return undefined;
  return { row, why: `${lookFirst.why.charAt(0).toUpperCase()}${lookFirst.why.slice(1)}.` };
}

const sameLink = (a: Row, b: Row): boolean => a.link !== undefined && a.link.url === b.link?.url && a.link.label === b.link.label;

/** The sheet that has to carry the look-first PR itself, because none of its own lines is that PR. */
function lookHome(sections: readonly Section[], look: Look | undefined): string | undefined {
  if (look === undefined) return undefined;
  const cases = sections.filter((s) => s.id === "ready" || s.id === "by-hand");
  if (cases.some((s) => s.rows.some((r) => sameLink(r, look.row)))) return undefined;
  const wanted = look.row.stamp === "CHECK BY HAND" ? "by-hand" : "ready";
  return (cases.find((s) => s.id === wanted) ?? cases[0])?.id;
}

function caseRows(section: Section, look: Look | undefined, carries: boolean): string {
  const lines = section.rows.map((row) => (look !== undefined && sameLink(row, look.row) ? rowHtml(row, look.why) : rowHtml(row)));
  if (carries && look !== undefined) lines.unshift(rowHtml(look.row, look.why));
  return `<ul class="rows">${lines.join("")}</ul>`;
}

/** Case files and the plain list of doc claims: lines that open. */
function casesSheet(section: Section, report: Report, look: Look | undefined, carries: boolean): string {
  const { id, heading, more } = section;
  const conflicts = id === "ready" ? riskyConflicts(report).map((text) => `<p class="conflict">${inline(text)}</p>`).join("") : "";
  const fold = more === undefined ? "" : `<details class="more"><summary>${esc(more.label)}</summary><ul class="rows">${more.rows.map((r) => rowHtml(r)).join("")}</ul></details>`;
  return sheet(id, id === "docs" ? "plain" : "case", `${head(id, heading, noteFor(section))}${introHtml(section.intro)}${caseRows(section, look, carries)}${conflicts}${fold}`);
}

const RAW_SHOWN = 110;

function incidentLine(row: Row): string {
  const raw = row.raw?.replace(/\s+/g, " ");
  const shown = raw === undefined ? "" : `<div class="raw">${esc(raw.length > RAW_SHOWN ? `${raw.slice(0, RAW_SHOWN)}…` : raw)}</div>`;
  const full = row.raw === undefined || row.raw.length <= RAW_SHOWN ? "" : `<span class="lbl">The first error, as logged</span><span class="v raw-full">${esc(row.raw)}</span>`;
  const hit = row.items?.length ?? 0;
  const more = `<details class="rest"><summary>${hit === 0 ? "In full" : `In full, and the ${plural(hit, "job")} it hit`}</summary><div class="fields">${fieldsHtml(row.facts)}${full}${itemsHtml(row.items)}</div></details>`;
  return `<tr><td class="when">${esc(row.time ?? "")}</td><td><span class="ttl">${inline(row.title)}</span>${shown}${more}</td><td class="imp">${esc(row.impact ?? "")}</td></tr>`;
}

function incidentSheet(section: Section): string {
  const table = `<table class="incidents"><thead><tr><th scope="col">When</th><th scope="col">What happened</th><th scope="col">Impact</th></tr></thead><tbody>${section.rows.map(incidentLine).join("")}</tbody></table>`;
  return sheet(section.id, "incident", `${head(section.id, section.heading, noteFor(section))}${table}`);
}

const factOf = (row: Row, label: string): string | undefined => row.facts.find(([l]) => l === label)?.[1];
const firstName = (who: string): string => who.split(" ")[0] ?? who;

function memoSheet(section: Section): string {
  const bullets = section.rows.map((row) => `<li>${inline(factOf(row, "In full") ?? row.title)}</li>`).join("");
  const byAgent = section.rows.some((row) => row.badges.some((b) => b.tone === "ai")) ? `<p class="by">written by the agent</p>` : "";
  const to = `<dl class="to"><dt class="lbl">To</dt><dd>Day shift</dd><dt class="lbl">From</dt><dd>William A., night desk</dd></dl>`;
  return sheet(section.id, "memo", `${head(section.id, section.heading, "")}${to}<ul>${bullets}</ul>${byAgent}<div class="sig" aria-label="Signed W. A.">W. A.</div>`);
}

function signInLine(row: Row): string {
  const who = firstName(factOf(row, "Who") ?? "");
  const rest = row.facts.filter(([label]) => label !== "Who" && label !== "What");
  const aside = row.badges.map((b) => `<span class="aside">${esc(b.text)}</span>`).join(" ");
  const more = rest.length === 0 ? "" : `<details class="rest"><summary>Evidence</summary><div class="fields">${fieldsHtml(rest)}</div></details>`;
  return `<tr><td>${esc(row.time ?? "")}</td><td>${esc(who)}</td><td>${inline(row.title)}${aside === "" ? "" : ` ${aside}`}${more}</td><td class="s">${esc(who)}</td></tr>`;
}

function signInSheet(section: Section): string {
  const table = `<table class="signin"><thead><tr><th scope="col">Time</th><th scope="col">Name</th><th scope="col">What they did</th><th scope="col">Signed</th></tr></thead><tbody>${section.rows.map(signInLine).join("")}</tbody></table>`;
  return sheet(section.id, "signin-sheet", `${head(section.id, section.heading, noteFor(section))}${introHtml(section.intro)}${table}`);
}

function slipHtml(item: Item): string {
  const text = (item.ai?.reason ?? "").replace(/\s+/g, " ").trim();
  const first = firstSentence(text);
  const rest = text.slice(first.length).trim();
  const options = (item.ai?.options ?? []).map((o) => `<li>${inline(o)}</li>`).join("");
  const more = rest === "" && options === "" ? "" : `<details class="rest"><summary>Read the rest</summary>${rest === "" ? "" : `<p>${inline(rest)}</p>`}${options === "" ? "" : `<p>Options:</p><ol>${options}</ol>`}</details>`;
  return [
    `<article class="slip"><div class="head"><span>Your call</span><span>no PR opened</span></div>`,
    `<h3>${inline(item.title)}</h3>${item.where === undefined ? "" : `<div class="where">${esc(item.where)}</div>`}`,
    `<p>${inline(first)}</p>${more}<div class="by">written by the agent</div></article>`,
  ].join("");
}

function slipsSection(section: Section): string {
  const slips = section.rows.flatMap((row) => row.items ?? []).map(slipHtml).join("");
  return `<section class="slipsec" id="${section.id}" aria-labelledby="${section.id}-title"><h2 id="${section.id}-title">${esc(section.heading)} <b>${section.count}</b></h2>${introHtml(section.intro)}<div class="slips">${slips}</div></section>`;
}

export function chainHtml({ logChain }: Report): string {
  if (logChain === null || logChain.lines === 0) return "";
  const text = logChain.ok ? `LOG CHAIN VERIFIED ✓ ${logChain.lines}` : "LOG CHAIN NOT VERIFIED";
  return `<span class="chain ${logChain.ok ? "ok" : "no"}" title="${esc(plural(logChain.lines, "log line"))}">${pixelText(text, 2)}</span>`;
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
  const text = (y: number, words: string): string => `<text x="39" y="${y}" text-anchor="middle" font-size="13" fill="currentColor" stroke="none">${esc(words)}</text>`;
  return `<svg class="mark" width="78" height="78" viewBox="0 0 78 78" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><circle cx="39" cy="39" r="35"/><circle cx="39" cy="39" r="25"/>${text(37, postmarkDay(report.date))}${text(51, clockOf(report.facts.end, report))}</svg>`;
}

function numbersHtml({ summary: { counts } }: Report): string {
  const number = (n: number, label: string, tone: string): string => `<div class="${tone}">${pixelText(String(n), 7)}<small>${label}</small></div>`;
  return `<div class="nums">${number(counts.prs, counts.prs === 1 ? "PR to review" : "PRs to review", "prs")}${number(counts.yourCall, "your call", "calls")}${number(counts.lostRuns, counts.lostRuns === 1 ? "run lost" : "runs lost", "lost")}</div>`;
}

function postcardHtml(report: Report): string {
  const { verdict, reason } = report.summary;
  const { mood, eyebags } = moodOf(report);
  const { durationMs, end } = report.facts;
  const all = tally(report);
  const shift = shiftText(report);
  return [
    `<section class="sheet postcard" id="postcard" aria-label="Postcard"><div class="front"><img alt="" src="assets/postcard.svg"><div class="greet">${pixelText("GREETINGS FROM", 3)}${pixelText("LAST NIGHT", 6)}</div>`,
    `<div class="band${isBadNight(report) ? " bad" : ""}">${pixelText(verdict.replace(/^An? /, "").replace(/\.$/, ""), 5)}</div></div>`,
    `<div class="back"><div class="stampbox"><img alt="" src="${facePath(mood, eyebags)}"></div>${postmark(report)}`,
    `<p class="dear">Dear day shift,<br>${all === "" ? "" : `${esc(all)}.`}</p>`,
    numbersHtml(report),
    `<p class="why"><strong>${esc(verdict)}</strong> ${esc(reason)}</p>`,
    shift === "" ? "" : `<p class="meta">Shift ${shift} (${formatDuration(durationMs ?? 0)}, ${esc(report.timeZone)}). Handed over ${clockOf(end, report)}.</p>`,
    chainHtml(report),
    "</div></section>",
  ].join("");
}

/** Every section on its own piece of paper: cases and docs on the left, the incident report, memo and sign-in sheet on the right, the slips below. */
export function deskHtml(report: Report, sections: readonly Section[]): string {
  const { opener } = report;
  const note = opener === null ? "" : `<p class="opener">${esc(opener)} <span class="by">written by the agent</span></p>`;
  const nothing = sections.length === 0 ? `<p class="opener">Nothing needs you this morning.</p>` : "";
  const look = lookOf(report);
  const home = lookHome(sections, look);
  const sheetOf = (section: Section): string => {
    if (section.id === "around") return incidentSheet(section);
    if (section.id === "mistakes") return memoSheet(section);
    if (section.id === "human") return signInSheet(section);
    return casesSheet(section, report, look, section.id === home);
  };
  const column = (className: string, ids: readonly string[]): string => {
    const html = sections.filter((s) => ids.includes(s.id)).map(sheetOf).join("");
    return html === "" ? "" : `<div class="${className}">${html}</div>`;
  };
  const slips = sections.filter((s) => s.id === "your-call").map(slipsSection).join("");
  const desk = `${column("left", ["ready", "by-hand", "docs"])}${column("side", ["around", "mistakes", "human"])}`;
  return `${postcardHtml(report)}${note}${desk === "" ? "" : `<div class="desk">${desk}</div>`}${slips}${nothing}`;
}

/** Four kraft tabs; each also covers the sheets that belong under it, so the tour can mark the right one. */
const TABS = [
  { label: "Postcard", targets: ["postcard"] },
  { label: "To review", targets: ["ready", "by-hand", "docs", "look-first"] },
  { label: "What went wrong", targets: ["around", "mistakes", "human"] },
  { label: "Your call", targets: ["your-call"] },
] as const;

export function navHtml(sections: readonly Section[]): string {
  const ids = new Set(["postcard", ...sections.map((s) => s.id)]);
  return TABS.flatMap(({ label, targets }) => {
    const first = targets.find((id) => ids.has(id));
    return first === undefined ? [] : [`<a class="tab" href="#${first}" data-covers="${targets.join(" ")}">${esc(label)}</a>`];
  }).join("");
}

/** The plain copies, always one click away. */
export const plainLinks = ({ report, onboarding }: ReportLinks): string =>
  [
    ...(report === null ? [] : [`<a class="tool" href="${esc(report)}">Plain report</a>`]),
    ...(onboarding === null ? [] : [`<a class="tool" href="${esc(onboarding)}">Onboarding</a>`]),
  ].join("");

/** The command the visitor hands over with; it waits at the prompt, typed by nobody. */
export const COMMAND = "handover";
export const PROMPT_HINT = "Press Enter to hand over · Esc to skip to the report";

export function terminalHtml(report: Report): string {
  const { verdict, reason } = report.summary;
  const shift = shiftText(report);
  // The verdict line says the lost runs; the counts line only adds what it doesn't.
  const all = tally(report, saysLostRuns(report));
  return [
    `<h1>night-cartographer${shift === "" ? "" : ` · shift ${shift}`} · 1 message</h1>`,
    `<p>${esc(verdict)} ${esc(reason)}</p>`,
    all === "" ? "" : `<p>${esc(all)}.</p>`,
    `<p class="prompt">&gt; <span id="typed">${COMMAND}</span><span id="cursor-term">_</span></p>`,
    `<p class="hint" id="term-hint">${PROMPT_HINT}</p>`,
  ].join("");
}
