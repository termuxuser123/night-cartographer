import { isBadNight } from "../page/tour.js";
import { signoffFor } from "../page/signoffs.js";
import type { MorningReportJson } from "./json.js";

/** The morning report as one Discord embed, built from the report JSON the page reads. Pure: nothing is sent here. */

/** Stamp red after a bad night, olive otherwise. */
export const BAD_NIGHT_COLOR = 0xb8312f;
export const GOOD_NIGHT_COLOR = 0x3f6b4a;

/** Where William's face for the night lives under the site URL (see `npm run site`). */
export const THUMBNAIL_PATH = "assets/william-card.png";

export interface DiscordField {
  readonly name: string;
  readonly value: string;
  readonly inline: boolean;
}

export interface DiscordEmbed {
  readonly title: string;
  readonly url?: string;
  readonly color: number;
  readonly description: string;
  readonly fields: readonly DiscordField[];
  readonly footer: { readonly text: string };
  readonly thumbnail?: { readonly url: string };
}

export interface CardOptions {
  /** `report.site_url` from nightshift.yaml; without it the card has no link and no thumbnail. */
  readonly siteUrl?: string;
  /** One small line at the top of the description. */
  readonly note?: string;
}

/** Backslash before every character Discord would read as markdown, so a PR title can't format or break the card. */
const escapeMarkdown = (text: string): string => text.replaceAll(/[\\`*_~|[\]<>]/g, (c) => `\\${c}`);

const oneLine = (text: string): string => text.replaceAll(/\s+/g, " ").trim();

/** A link target that can't end the markdown link early. */
const linkTarget = (url: string): string => url.replaceAll(")", "%29").replaceAll(" ", "%20");

const MAX_TITLE = 120;

function lookFirstLine({ summary: { lookFirst } }: MorningReportJson): string | undefined {
  if (lookFirst === null || lookFirst.prNumber === null) return undefined;
  const title = oneLine(lookFirst.issue);
  const shown = escapeMarkdown(title.length > MAX_TITLE ? `${title.slice(0, MAX_TITLE - 1)}…` : title);
  const text = `PR #${lookFirst.prNumber}, ${shown}`;
  return `Look first: ${lookFirst.prUrl === null ? text : `[${text}](${linkTarget(lookFirst.prUrl)})`}`;
}

function logChainText({ logChain }: MorningReportJson): string {
  return logChain?.ok === true ? `verified ✓ ${logChain.lines} lines` : "NOT verified";
}

export function discordCard(report: MorningReportJson, options: CardOptions = {}): DiscordEmbed {
  const bad = isBadNight(report);
  const { siteUrl } = options;
  const { counts, verdict, reason } = report.summary;
  const note = options.note === undefined || oneLine(options.note) === "" ? [] : [`-# ${oneLine(options.note)}`];
  const description = [
    ...note,
    `**${verdict}** ${reason}`,
    lookFirstLine(report),
    ...(siteUrl === undefined ? [] : [`[Open the handover page](${linkTarget(siteUrl)})`]),
  ].filter((part): part is string => part !== undefined);
  return {
    title: `Night shift handover · ${report.date}`,
    ...(siteUrl === undefined ? {} : { url: siteUrl }),
    color: bad ? BAD_NIGHT_COLOR : GOOD_NIGHT_COLOR,
    description: description.join("\n\n"),
    fields: [
      { name: "PRs to review", value: String(counts.prs), inline: true },
      { name: "Your call", value: String(counts.yourCall), inline: true },
      { name: "Runs lost", value: String(counts.lostRuns), inline: true },
      { name: "Log chain", value: logChainText(report), inline: false },
    ],
    footer: { text: `William A., night desk · ${signoffFor(report.date, bad)}` },
    ...(siteUrl === undefined ? {} : { thumbnail: { url: `${siteUrl}${THUMBNAIL_PATH}` } }),
  };
}

/** What the webhook receives: the card alone, no text, and no mention of anyone. */
export const discordPayload = (card: DiscordEmbed): { readonly content: ""; readonly embeds: readonly DiscordEmbed[]; readonly allowed_mentions: { readonly parse: readonly never[] } } => ({
  content: "",
  embeds: [card],
  allowed_mentions: { parse: [] },
});
