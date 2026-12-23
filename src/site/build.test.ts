import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { MORNING_REPORT_SCHEMA } from "../report/json.js";
import { tempDir } from "../test-helpers.js";
import { newestDate, parseSiteArgs, writeHandoverPage, writeReportSiteData, writeSiteData } from "./build.js";
import { bundlePage } from "./bundle.js";

const root = fileURLToPath(new URL("../../", import.meta.url));
const read = (...path: string[]): string => readFileSync(join(...path), "utf8");

function siteDir(): string {
  const dir = tempDir();
  mkdirSync(join(dir, "assets"));
  writeFileSync(join(dir, "assets", "scene.svg"), "<svg></svg>");
  cpSync(join(root, "site", "assets", "william"), join(dir, "assets", "william"), { recursive: true });
  return dir;
}

function runsDir(nights: Readonly<Record<string, unknown>>): string {
  const dir = tempDir();
  for (const [date, report] of Object.entries(nights)) {
    mkdirSync(join(dir, date));
    writeFileSync(join(dir, date, `morning-${date}.json`), JSON.stringify(report));
  }
  return dir;
}

const night = (extra: object = {}): object => ({ schema: MORNING_REPORT_SCHEMA, summary: { verdict: "A clean night." }, ...extra });

describe("the site's arguments", () => {
  it("has defaults and takes every flag", () => {
    expect(parseSiteArgs([])).toEqual({ runsDir: "runs", siteDir: "site" });
    expect(parseSiteArgs(["--runs", "r", "--site", "s", "--date", "2026-12-22"])).toEqual({ runsDir: "r", siteDir: "s", date: "2026-12-22" });
  });

  it("refuses a date that could leave the runs folder", () => {
    expect(() => parseSiteArgs(["--date", "../x"])).toThrow("--date must be YYYY-MM-DD");
  });
});

describe("the site's data", () => {
  it("shows the newest night that has a report", () => {
    const runs = runsDir({ "2026-12-21": night(), "2026-12-22": night() });
    mkdirSync(join(runs, "2026-12-23"));
    expect(newestDate(runs)).toBe("2026-12-22");
    expect(() => newestDate(tempDir())).toThrow("no morning-<date>.json");
  });

  it("writes scripts that set window values and can't be ended early by the data", () => {
    const site = siteDir();
    expect(writeSiteData({ runsDir: runsDir({ "2026-12-22": night({ note: "</script>" }) }), siteDir: site })).toBe("2026-12-22");
    const script = read(site, "report-data.js");
    expect(script).toContain("window.NIGHTSHIFT_REPORT = ");
    expect(script).toContain('window.NIGHTSHIFT_LINKS = {"report":null,"onboarding":null};');
    expect(script).not.toContain("</script>");
    expect(read(site, "scene.js")).toContain("window.NIGHTSHIFT_SCENE = ");
  });

  it("writes William's face for the night as a PNG the card can use", () => {
    const site = siteDir();
    writeSiteData({ runsDir: runsDir({ "2026-12-22": night({ summary: { verdict: "A bad night." } }) }), siteDir: site });
    const png = readFileSync(join(site, "assets", "william-card.png"));
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([256, 256]);
    writeSiteData({ runsDir: runsDir({ "2026-12-23": night() }), siteDir: site });
    expect(readFileSync(join(site, "assets", "william-card.png")).equals(png)).toBe(false);
  });

  it("copies the plain files, and removes an older night's copy", () => {
    const site = siteDir();
    const runs = runsDir({ "2026-12-21": night(), "2026-12-22": night() });
    writeFileSync(join(runs, "2026-12-21", "onboarding.md"), "old");
    writeFileSync(join(runs, "2026-12-22", "morning-2026-12-22.md"), "plain");
    writeSiteData({ runsDir: runs, siteDir: site, date: "2026-12-21" });
    expect(read(site, "onboarding.md")).toBe("old");
    expect(read(site, "onboarding.html")).toContain("<p>old</p>");
    expect(read(site, "report-data.js")).toContain('"onboarding":"onboarding.html"');
    writeSiteData({ runsDir: runs, siteDir: site });
    expect(existsSync(join(site, "onboarding.md"))).toBe(false);
    expect(existsSync(join(site, "onboarding.html"))).toBe(false);
    expect(read(site, "morning-report.md")).toBe("plain");
  });

  it("refuses a file that is not a morning report", () => {
    expect(() => writeSiteData({ runsDir: runsDir({ "2026-12-22": { schema: "other" } }), siteDir: siteDir() })).toThrow("is not a nightshift.morning-report/v1 report");
  });

  it("writes site data from explicit report, markdown, and onboarding paths", () => {
    const dir = tempDir();
    const reportJsonPath = join(dir, "custom-report.json");
    const reportMarkdownPath = join(dir, "custom-report.md");
    const onboardingPath = join(dir, "custom-onboarding.md");
    writeFileSync(reportJsonPath, JSON.stringify(night({ date: "2026-12-20" })));
    writeFileSync(reportMarkdownPath, "# Custom report\n");
    writeFileSync(onboardingPath, "# Onboarding\n\n- fact\n");
    const site = siteDir();
    writeReportSiteData({ siteDir: site, reportJsonPath, reportMarkdownPath, onboardingPath });
    expect(read(site, "morning-report.md")).toBe("# Custom report\n");
    expect(read(site, "onboarding.md")).toBe("# Onboarding\n\n- fact\n");
    expect(read(site, "onboarding.html")).toContain("<li>fact</li>");
    expect(read(site, "report-data.js")).toContain('"date":"2026-12-20"');

    writeReportSiteData({ siteDir: site, reportJsonPath });
    expect(existsSync(join(site, "morning-report.md"))).toBe(false);
    expect(existsSync(join(site, "onboarding.md"))).toBe(false);
    expect(existsSync(join(site, "onboarding.html"))).toBe(false);
    expect(read(site, "report-data.js")).toContain('window.NIGHTSHIFT_LINKS = {"report":null,"onboarding":null};');
  });

  it("builds a standalone handover page and replaces an older directory for the same date", () => {
    const dir = tempDir();
    const reportJsonPath = join(dir, "morning-2026-12-20.json");
    writeFileSync(reportJsonPath, JSON.stringify(night({ date: "2026-12-20" })));
    const pageDir = join(dir, "site-2026-12-20");
    mkdirSync(pageDir, { recursive: true });
    writeFileSync(join(pageDir, "stale.txt"), "leftover");
    writeHandoverPage({ siteDir: pageDir, reportJsonPath });
    expect(existsSync(join(pageDir, "stale.txt"))).toBe(false);
    for (const file of ["index.html", "style.css", "app.js", "report-data.js", "scene.js"]) {
      expect(existsSync(join(pageDir, file)), file).toBe(true);
    }
    expect(read(pageDir, "app.js")).toBe(read(root, "site", "app.js"));
    expect(existsSync(join(pageDir, "assets", "william-card.png"))).toBe(true);

    const fileTarget = join(dir, "not-a-dir");
    writeFileSync(fileTarget, "plain");
    expect(() => writeHandoverPage({ siteDir: fileTarget, reportJsonPath })).toThrow("is not a directory");
  });
});

describe("the committed site", () => {
  it("is what the Pages workflow's `npm run site` writes today", async () => {
    const date = /npm run site -- --date (\S+)/.exec(readFileSync(join(root, ".github/workflows/pages.yml"), "utf8"))?.[1];
    const site = tempDir();
    cpSync(join(root, "site", "assets"), join(site, "assets"), { recursive: true });
    writeSiteData({ runsDir: join(root, "runs"), siteDir: site, ...(date === undefined ? {} : { date }) });
    await bundlePage(join(root, "src/page/main.ts"), join(site, "app.js"));
    for (const name of ["report-data.js", "scene.js", "morning-report.md", "onboarding.md", "onboarding.html", "app.js"]) {
      expect(read(site, name) === read(root, "site", name), `site/${name} is out of date: run the npm run site command in pages.yml`).toBe(true);
    }
  });

  it("refuses to bundle a page that needs node", async () => {
    const dir = tempDir();
    writeFileSync(join(dir, "main.ts"), 'import { readFileSync } from "node:fs";\nconsole.log(readFileSync);\n');
    await expect(bundlePage(join(dir, "main.ts"), join(dir, "app.js"))).rejects.toThrow("node:fs");
  });
});
