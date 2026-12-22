import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { signoffFor } from "../page/signoffs.js";
import { BAD_NIGHT_COLOR, GOOD_NIGHT_COLOR, discordCard, discordPayload } from "./card.js";
import type { MorningReportJson } from "./json.js";
import { readMorningReport } from "./post.js";

const DEC22 = fileURLToPath(new URL("../../runs/2026-12-22/morning-2026-12-22.json", import.meta.url));
const SITE = "https://termuxuser123.github.io/night-cartographer/";
const dec22 = (): MorningReportJson => readMorningReport(DEC22);

/** The Dec 22 report with another summary or log chain. */
const changed = (summary: Partial<MorningReportJson["summary"]>, rest: Partial<MorningReportJson> = {}): MorningReportJson => {
  const report = dec22();
  return { ...report, ...rest, summary: { ...report.summary, ...summary } };
};

describe("the card for 22 December", () => {
  const card = discordCard(dec22(), { siteUrl: SITE });
  const field = (name: string) => card.fields.find((f) => f.name === name);

  it("is red, titled with the date, and links to the page", () => {
    expect(card.title).toBe("Night shift handover · 2026-12-22");
    expect(card.url).toBe(SITE);
    expect(card.color).toBe(0xb8312f);
    expect(card.color).toBe(BAD_NIGHT_COLOR);
  });

  it("says the verdict and reason, then what to look at first, then the way to the page", () => {
    expect(card.description).toBe(
      [
        "**A bad night.** 38 runs were lost to the same error, and the run budget ran out at 12:00.",
        "Look first: [PR #52, Use localeCompare when sorting text](https://github.com/antonyjoseph2111/actual/pull/52)",
        `[Open the handover page](${SITE})`,
      ].join("\n\n"),
    );
  });

  it("has the three counts inline and the log chain on its own", () => {
    expect(card.fields).toEqual([
      { name: "PRs to review", value: "37", inline: true },
      { name: "Your call", value: "5", inline: true },
      { name: "Runs lost", value: "38", inline: true },
      { name: "Log chain", value: "verified ✓ 1146 lines", inline: false },
    ]);
    expect(field("Log chain")?.inline).toBe(false);
  });

  it("signs off with William's line for that date, and shows his face from the site", () => {
    expect(card.footer.text).toBe("William A., night desk · Read the red ones first. Then maybe a coffee. Then the rest.");
    expect(card.footer.text).toBe(`William A., night desk · ${signoffFor("2026-12-22", true)}`);
    expect(card.thumbnail).toEqual({ url: `${SITE}assets/william-card.png` });
  });

  it("is sent as the only content: empty text, one embed, nobody mentioned", () => {
    expect(discordPayload(card)).toEqual({ content: "", embeds: [card], allowed_mentions: { parse: [] } });
  });
});

describe("other nights", () => {
  it("is olive after a night that was not bad, with that night's sign-off", () => {
    const card = discordCard(changed({ verdict: "A clean night.", reason: "I tried 3 SonarQube issues; 3 PRs are ready to review." }), { siteUrl: SITE });
    expect(card.color).toBe(0x3f6b4a);
    expect(card.color).toBe(GOOD_NIGHT_COLOR);
    expect(card.description).toContain("**A clean night.** I tried 3 SonarQube issues");
    expect(card.footer.text).toBe(`William A., night desk · ${signoffFor("2026-12-22", false)}`);
    expect(discordCard(changed({ verdict: "A mixed night." })).color).toBe(GOOD_NIGHT_COLOR);
  });

  it("is red after a rough night too: the same rule the page uses", () => {
    expect(discordCard(changed({ verdict: "A rough night." })).color).toBe(BAD_NIGHT_COLOR);
  });

  it("has no link, thumbnail or page line without a site URL, and is still a whole card", () => {
    const card = discordCard(dec22());
    expect(card).not.toHaveProperty("url");
    expect(card).not.toHaveProperty("thumbnail");
    expect(card.description).not.toContain("Open the handover page");
    expect(card.description).toContain("Look first: [PR #52");
    expect(card.fields).toHaveLength(4);
  });

  it("says NOT verified when the log chain is broken or was not checked", () => {
    const value = (report: MorningReportJson) => discordCard(report).fields.find((f) => f.name === "Log chain")?.value;
    expect(value(changed({}, { logChain: { ok: false, lines: 1146, problems: ["line 3 does not follow line 2"] } }))).toBe("NOT verified");
    expect(value(changed({}, { logChain: null }))).toBe("NOT verified");
    expect(value(dec22())).toBe("verified ✓ 1146 lines");
  });

  it("leaves out the look-first line when there is none, and does not link a PR without a URL", () => {
    expect(discordCard(changed({ lookFirst: null })).description).not.toContain("Look first");
    const lookFirst = { prNumber: null, prUrl: null, file: null, issue: "x", why: "y" };
    expect(discordCard(changed({ lookFirst })).description).not.toContain("Look first");
    const noUrl = discordCard(changed({ lookFirst: { ...lookFirst, prNumber: 7, issue: "Fix it" } })).description;
    expect(noUrl).toContain("\n\nLook first: PR #7, Fix it");
    expect(noUrl).not.toContain("](");
  });

  it("puts a note on a small line at the top, on one line", () => {
    const note = "Posted after the run: the night itself had no webhook set.";
    expect(discordCard(dec22(), { note }).description.startsWith(`-# ${note}\n\n**A bad night.**`)).toBe(true);
    expect(discordCard(dec22(), { note: "a\n  b" }).description.startsWith("-# a b\n\n")).toBe(true);
    expect(discordCard(dec22(), { note: "  \n " }).description.startsWith("**A bad night.**")).toBe(true);
  });

  it("keeps a PR title from formatting the card, breaking its link or running on", () => {
    const issue = "Use *bold* `code` [x](y) <@everyone> ~~gone~~ _it_ | a\\b";
    const lookFirst = { prNumber: 1, prUrl: "https://github.com/o/r/pull/1)(x", file: null, issue, why: "w" };
    const { description } = discordCard(changed({ lookFirst }));
    expect(description).toContain(String.raw`Use \*bold\* \`code\` \[x\](y) \<@everyone\> \~\~gone\~\~ \_it\_ \| a\\b`);
    expect(description).toContain("(https://github.com/o/r/pull/1%29(x)");
    const long = discordCard(changed({ lookFirst: { ...lookFirst, issue: `${"w".repeat(300)}\nnext` } })).description;
    expect(long).not.toContain("w".repeat(121));
    expect(long).toContain("…](");
    expect(long).not.toContain("\nnext");
  });
});
