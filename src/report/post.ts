import { readFileSync } from "node:fs";
import { loadNightshiftConfig } from "../config/nightshift.js";
import { parseFlags, requireFlag } from "../cli/flags.js";
import { discordCard, type DiscordEmbed } from "./card.js";
import { postToDiscord, type PostFetch } from "./generate.js";
import { MORNING_REPORT_SCHEMA, type MorningReportJson } from "./json.js";

/** `post-report`: posts the card of a report that already exists. It reads one file and writes none. */

export interface PostReportArgs {
  /** The `morning-<date>.json` to post. */
  readonly reportPath: string;
  readonly note?: string;
  readonly configPath: string;
  /** Build the card and show it, without posting. */
  readonly dryRun: boolean;
}

export function parsePostReportArgs(argv: readonly string[]): PostReportArgs {
  const flags = parseFlags(argv, { values: ["report", "note", "config"], switches: ["dry-run"] });
  const note = flags.values.get("note");
  return {
    reportPath: requireFlag(flags, "report"),
    ...(note === undefined ? {} : { note }),
    configPath: flags.values.get("config") ?? "nightshift.yaml",
    dryRun: flags.switches.has("dry-run"),
  };
}

/** The report JSON at `path`; throws for a file that is not a morning report. */
export function readMorningReport(path: string): MorningReportJson {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    throw new Error(`cannot read ${path}: ${error instanceof Error ? error.message : String(error)}`);
  }
  const report = parsed as Partial<MorningReportJson> | null;
  if (report?.schema !== MORNING_REPORT_SCHEMA || report.summary === undefined) throw new Error(`${path} is not a ${MORNING_REPORT_SCHEMA} report`);
  return report as MorningReportJson;
}

export interface PostReportBoundaries {
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly discordFetch?: PostFetch;
}

export interface PostReportResult {
  readonly card: DiscordEmbed;
  readonly posted: boolean;
}

export async function runPostReport(args: PostReportArgs, log: (message: string) => void = console.log, boundaries: PostReportBoundaries = {}): Promise<PostReportResult> {
  const env = boundaries.env ?? process.env;
  const report = readMorningReport(args.reportPath);
  const { siteUrl } = loadNightshiftConfig(args.configPath).report;
  const card = discordCard(report, { ...(siteUrl === undefined ? {} : { siteUrl }), ...(args.note === undefined ? {} : { note: args.note }) });
  if (args.dryRun) return { card, posted: false };
  const webhook = env["DISCORD_WEBHOOK_URL"]?.trim();
  if (!webhook) throw new Error("DISCORD_WEBHOOK_URL is not set");
  await postToDiscord(webhook, card, boundaries.discordFetch);
  log(`morning report of ${report.date} posted to Discord`);
  return { card, posted: true };
}
