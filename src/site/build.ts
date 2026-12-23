import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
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
function copyPlain(from: string | undefined, siteDir: string, name: string): string | null {
  const to = join(siteDir, name);
  if (from !== undefined && existsSync(from)) {
    copyFileSync(from, to);
    return name;
  }
  rmSync(to, { force: true });
  return null;
}

/** The guide as a paper sheet next to the page, or no sheet when that night has no guide; returns the link to it. */
function writeGuide(from: string | undefined, siteDir: string): string | null {
  const to = join(siteDir, ONBOARDING_PAGE);
  if (from !== undefined && existsSync(from)) {
    writeFileSync(to, guideHtml(readFileSync(from, "utf8")));
    return ONBOARDING_PAGE;
  }
  rmSync(to, { force: true });
  return null;
}

export interface ReportSitePaths {
  readonly siteDir: string;
  readonly reportJsonPath: string;
  readonly reportMarkdownPath?: string;
  readonly onboardingPath?: string;
}

/** Writes report-data.js, scene.js, the plain copies, the guide's sheet and William's card face from explicit report paths. */
export function writeReportSiteData({ siteDir, reportJsonPath, reportMarkdownPath, onboardingPath }: ReportSitePaths): MorningReportJson {
  const report = readReport(reportJsonPath);
  const links = {
    report: copyPlain(reportMarkdownPath, siteDir, REPORT_COPY),
    onboarding: copyPlain(onboardingPath, siteDir, ONBOARDING_COPY),
  };
  // The Onboarding link opens the sheet; the sheet links the markdown it was made from
  links.onboarding = writeGuide(onboardingPath, siteDir) ?? links.onboarding;
  writeFileSync(join(siteDir, "report-data.js"), `${assign("NIGHTSHIFT_REPORT", report)}${assign("NIGHTSHIFT_LINKS", links)}`);
  // The page animates parts of the scene, which it can't do inside an <img>.
  writeFileSync(join(siteDir, "scene.js"), assign("NIGHTSHIFT_SCENE", readFileSync(join(siteDir, "assets", "scene.svg"), "utf8")));
  writeWilliamCard(siteDir, report);
  return report;
}

/** Writes report-data.js, scene.js, the plain copies, the guide's sheet and William's card face; returns the date shown. */
export function writeSiteData({ runsDir, siteDir, date = newestDate(runsDir) }: SiteArgs): string {
  writeReportSiteData({
    siteDir,
    reportJsonPath: reportPath(runsDir, date, "json"),
    reportMarkdownPath: reportPath(runsDir, date, "md"),
    onboardingPath: join(runsDir, date, "onboarding.md"),
  });
  return date;
}

const COMMITTED_SITE_FILES = ["index.html", "style.css", "app.js"] as const;

/** Committed `site/` folder resolved from this module's location rather than `process.cwd()`. */
export function committedSiteDir(): string {
  return fileURLToPath(new URL("../../site", import.meta.url));
}

export interface HandoverPageOptions extends ReportSitePaths {
  readonly sourceSiteDir?: string;
}

/**
 * Writes a standalone handover page folder by copying the committed `site/` shell (without re-bundling `app.js`)
 * and filling in this report's data. Stages in a temp folder first so an error never clobbers an earlier page.
 */
export function writeHandoverPage({ sourceSiteDir = committedSiteDir(), ...paths }: HandoverPageOptions): void {
  if (existsSync(paths.siteDir) && !statSync(paths.siteDir).isDirectory()) {
    throw new Error(`${paths.siteDir} is not a directory`);
  }
  const staging = mkdtempSync(join(tmpdir(), "nightshift-site-"));
  try {
    for (const file of COMMITTED_SITE_FILES) {
      copyFileSync(join(sourceSiteDir, file), join(staging, file));
    }
    cpSync(join(sourceSiteDir, "assets"), join(staging, "assets"), { recursive: true });
    writeReportSiteData({ ...paths, siteDir: staging });
    rmSync(paths.siteDir, { recursive: true, force: true });
    mkdirSync(paths.siteDir, { recursive: true });
    cpSync(staging, paths.siteDir, { recursive: true });
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}
