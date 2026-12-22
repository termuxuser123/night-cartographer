import { copyFileSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseFlags } from "../cli/flags.js";
import { MORNING_REPORT_SCHEMA, type MorningReportJson } from "../report/json.js";
import { guideHtml } from "./guide.js";
import { writeWilliamCard } from "./william-card.js";

/** Writes the handover page's data into `site/`: scripts that set `window` values, so the page needs no fetch(). */

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const REPORT_COPY = "morning-report.md";
const ONBOARDING_COPY = "onboarding.md";
const ONBOARDING_PAGE = "onboarding.html";

export interface SiteArgs {
  readonly runsDir: string;
  readonly siteDir: string;
  /** The morning to show; default the newest one in `runsDir`. */
  readonly date?: string;
}

export function parseSiteArgs(argv: readonly string[]): SiteArgs {
  const { values } = parseFlags(argv, { values: ["runs", "site", "date"] });
  const date = values.get("date");
  if (date !== undefined && !DATE.test(date)) throw new Error(`--date must be YYYY-MM-DD, got ${date}`);
  return { runsDir: values.get("runs") ?? "runs", siteDir: values.get("site") ?? "site", ...(date === undefined ? {} : { date }) };
}

const reportPath = (runsDir: string, date: string, extension: "json" | "md"): string => join(runsDir, date, `morning-${date}.${extension}`);

export function newestDate(runsDir: string): string {
  const dates = readdirSync(runsDir).filter((name) => DATE.test(name) && existsSync(reportPath(runsDir, name, "json")));
  const newest = dates.sort((a, b) => a.localeCompare(b)).at(-1);
  if (newest === undefined) throw new Error(`no morning-<date>.json in ${runsDir}`);
  return newest;
}

/** `window.NAME = value;`, with nothing in it that could end a script. */
const assign = (name: string, value: unknown): string => `window.${name} = ${JSON.stringify(value).replaceAll("<", String.raw`\u003c`)};\n`;

function readReport(path: string): MorningReportJson {
  const report = JSON.parse(readFileSync(path, "utf8")) as { schema?: unknown };
  if (report.schema !== MORNING_REPORT_SCHEMA) throw new Error(`${path} is not a ${MORNING_REPORT_SCHEMA} report`);
  return report as MorningReportJson;
}

/** Copies a plain file next to the page, or removes an older night's copy; returns the link to it. */
function copyPlain(from: string, siteDir: string, name: string): string | null {
  const to = join(siteDir, name);
  if (existsSync(from)) {
    copyFileSync(from, to);
    return name;
  }
  rmSync(to, { force: true });
  return null;
}

/** The guide as a paper sheet next to the page, or no sheet when that night has no guide; returns the link to it. */
function writeGuide(from: string, siteDir: string): string | null {
  const to = join(siteDir, ONBOARDING_PAGE);
  if (existsSync(from)) {
    writeFileSync(to, guideHtml(readFileSync(from, "utf8")));
    return ONBOARDING_PAGE;
  }
  rmSync(to, { force: true });
  return null;
}

/** Writes report-data.js, scene.js, the plain copies, the guide's sheet and William's card face; returns the date shown. */
export function writeSiteData({ runsDir, siteDir, date = newestDate(runsDir) }: SiteArgs): string {
  const report = readReport(reportPath(runsDir, date, "json"));
  const links = {
    report: copyPlain(reportPath(runsDir, date, "md"), siteDir, REPORT_COPY),
    onboarding: copyPlain(join(runsDir, date, "onboarding.md"), siteDir, ONBOARDING_COPY),
  };
  // The Onboarding link opens the sheet; the sheet links the markdown it was made from
  links.onboarding = writeGuide(join(runsDir, date, "onboarding.md"), siteDir) ?? links.onboarding;
  writeFileSync(join(siteDir, "report-data.js"), `${assign("NIGHTSHIFT_REPORT", report)}${assign("NIGHTSHIFT_LINKS", links)}`);
  // The page animates parts of the scene, which it can't do inside an <img>.
  writeFileSync(join(siteDir, "scene.js"), assign("NIGHTSHIFT_SCENE", readFileSync(join(siteDir, "assets", "scene.svg"), "utf8")));
  writeWilliamCard(siteDir, report);
  return date;
}
