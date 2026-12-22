import { copyFileSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { tempDir } from "../test-helpers.js";
import type { DiscordEmbed } from "./card.js";
import { discordCard } from "./card.js";
import type { PostFetch } from "./generate.js";
import { MORNING_REPORT_SCHEMA } from "./json.js";
import { parsePostReportArgs, readMorningReport, runPostReport } from "./post.js";

const DEC22 = fileURLToPath(new URL("../../runs/2026-12-22/morning-2026-12-22.json", import.meta.url));
const HOOK = "https://discord.test/api/webhooks/123/very-secret-token";
const SITE = "https://site.test/night/";

/** A folder with a copy of the Dec 22 report and a config, plus a snapshot of everything in it (names and times). */
function setup(config = `report:\n  site_url: ${SITE}\n`) {
  const dir = tempDir();
  const reportPath = join(dir, "morning-2026-12-22.json");
  copyFileSync(DEC22, reportPath);
  const configPath = join(dir, "nightshift.yaml");
  writeFileSync(configPath, config);
  const snapshot = (): string[] => readdirSync(dir, { recursive: true }).map((name) => `${String(name)}:${statSync(join(dir, String(name))).mtimeMs}:${statSync(join(dir, String(name))).size}`).sort();
  return { dir, reportPath, configPath, snapshot };
}

const capture = () => {
  const sent: { url: string; body: string }[] = [];
  const fetch: PostFetch = async (url, init) => {
    sent.push({ url, body: init.body });
    return { ok: true, status: 204 };
  };
  return { sent, fetch };
};

describe("post-report's arguments", () => {
  it("needs a report, and takes a note, a config and a dry run", () => {
    expect(parsePostReportArgs(["--report", "r.json"])).toEqual({ reportPath: "r.json", configPath: "nightshift.yaml", dryRun: false });
    expect(parsePostReportArgs(["--report", "r.json", "--note", "hi", "--config", "c.yaml", "--dry-run"])).toEqual({ reportPath: "r.json", note: "hi", configPath: "c.yaml", dryRun: true });
    expect(() => parsePostReportArgs([])).toThrow("--report is required");
    expect(() => parsePostReportArgs(["--report", "r", "--data", "d"])).toThrow("unknown flag: --data");
  });
});

describe("reading a report", () => {
  it("reads a morning report and refuses anything else", () => {
    expect(readMorningReport(DEC22).date).toBe("2026-12-22");
    const dir = tempDir();
    const write = (name: string, text: string): string => {
      writeFileSync(join(dir, name), text);
      return join(dir, name);
    };
    expect(() => readMorningReport(join(dir, "missing.json"))).toThrow("cannot read");
    expect(() => readMorningReport(write("bad.json", "{nope"))).toThrow("cannot read");
    expect(() => readMorningReport(write("other.json", '{"schema":"other"}'))).toThrow(`is not a ${MORNING_REPORT_SCHEMA} report`);
    expect(() => readMorningReport(write("null.json", "null"))).toThrow("is not a nightshift.morning-report/v1 report");
    expect(() => readMorningReport(write("empty.json", `{"schema":"${MORNING_REPORT_SCHEMA}"}`))).toThrow("is not a nightshift.morning-report/v1 report");
  });
});

describe("post-report", () => {
  it("posts the report's card with the note, using the configured site URL, and says so", async () => {
    const { reportPath, configPath } = setup();
    const { sent, fetch } = capture();
    const messages: string[] = [];
    const note = "Posted after the run: the night itself had no webhook set.";
    const result = await runPostReport({ reportPath, configPath, note, dryRun: false }, (m) => void messages.push(m), { env: { DISCORD_WEBHOOK_URL: ` ${HOOK} ` }, discordFetch: fetch });
    expect(result.posted).toBe(true);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.url).toBe(HOOK);
    const body = JSON.parse(sent[0]?.body ?? "{}") as { content: string; embeds: DiscordEmbed[]; allowed_mentions: unknown };
    expect(body).toEqual({ content: "", embeds: [discordCard(readMorningReport(DEC22), { siteUrl: SITE, note })], allowed_mentions: { parse: [] } });
    expect(body.embeds[0]?.description.startsWith(`-# ${note}`)).toBe(true);
    expect(messages).toEqual(["morning report of 2026-12-22 posted to Discord"]);
    expect(messages.join()).not.toContain("secret");
  });

  it("still posts a card without a link when the config has no site_url or there is no config file", async () => {
    const withoutUrl = setup("models: {}\n");
    const withoutFile = setup();
    for (const { reportPath, configPath } of [withoutUrl, { reportPath: withoutFile.reportPath, configPath: join(withoutFile.dir, "none.yaml") }]) {
      const { sent, fetch } = capture();
      await runPostReport({ reportPath, configPath, dryRun: false }, () => undefined, { env: { DISCORD_WEBHOOK_URL: HOOK }, discordFetch: fetch });
      const [card] = (JSON.parse(sent[0]?.body ?? "{}") as { embeds: DiscordEmbed[] }).embeds;
      expect(card).toBeDefined();
      expect(card).not.toHaveProperty("url");
      expect(card).not.toHaveProperty("thumbnail");
    }
  });

  it("neither regenerates nor writes any file, whether it posts or not", async () => {
    const { reportPath, configPath, snapshot, dir } = setup();
    const before = snapshot();
    const original = readFileSync(reportPath, "utf8");
    const { fetch } = capture();
    await runPostReport({ reportPath, configPath, dryRun: false }, () => undefined, { env: { DISCORD_WEBHOOK_URL: HOOK }, discordFetch: fetch });
    await runPostReport({ reportPath, configPath, dryRun: true }, () => undefined, { env: {} });
    await expect(runPostReport({ reportPath, configPath, dryRun: false }, () => undefined, { env: {}, discordFetch: fetch })).rejects.toThrow();
    expect(snapshot()).toEqual(before);
    expect(readFileSync(reportPath, "utf8")).toBe(original);
    expect(readdirSync(dir).sort()).toEqual(["morning-2026-12-22.json", "nightshift.yaml"]);
  });

  it("builds the card on a dry run without needing a webhook or sending anything", async () => {
    const { reportPath, configPath } = setup();
    const result = await runPostReport({ reportPath, configPath, dryRun: true }, () => undefined, { env: {}, discordFetch: () => Promise.reject(new Error("must not be called")) });
    expect(result.posted).toBe(false);
    expect(result.card.title).toBe("Night shift handover · 2026-12-22");
  });

  it("asks for a webhook, without naming one", async () => {
    const { reportPath, configPath } = setup();
    for (const env of [{}, { DISCORD_WEBHOOK_URL: "  " }]) {
      await expect(runPostReport({ reportPath, configPath, dryRun: false }, () => undefined, { env })).rejects.toThrow(/^DISCORD_WEBHOOK_URL is not set$/);
    }
  });

  it("never lets the webhook URL into an error, whatever went wrong", async () => {
    const { reportPath, configPath } = setup();
    const failures: PostFetch[] = [
      async () => ({ ok: false, status: 404 }),
      () => Promise.reject(new Error(`getaddrinfo failed for ${HOOK}`)),
      () => Promise.reject(Object.assign(new Error(`timeout at ${HOOK}`), { name: "TimeoutError" })),
    ];
    const seen: string[] = [];
    for (const discordFetch of failures) {
      const error = await runPostReport({ reportPath, configPath, dryRun: false }, (m) => void seen.push(m), { env: { DISCORD_WEBHOOK_URL: HOOK }, discordFetch }).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(Error);
      expect(String((error as Error).message)).toMatch(/^discord post failed: /);
      expect(String((error as Error).message)).not.toContain("secret");
      expect(String((error as Error).stack)).not.toContain("very-secret-token");
    }
    expect(seen).toEqual([]);
  });
});
