import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describeModel, type ModelChoice } from "../config/nightshift.js";
import { lastRunLogHash, readRunLog, verifyRunLogChain } from "../gatekeeper/run-log.js";
import { runLogPath } from "../gatekeeper/sonar-fix.js";
import { onboardingMarkdown } from "../map/onboarding.js";
import { pidFilePath } from "../tirion/process-group.js";
import { TIRION_DEFAULTS, buildTirionArgs, decideTirionOutcome } from "../tirion/result.js";
import type { TirionRunner } from "../tirion/runner.js";
import { discordCard, discordPayload, type DiscordEmbed } from "./card.js";
import { nightFacts, type NightFacts } from "./facts.js";
import { readHumanActions } from "./human-actions.js";
import { toMorningReportJson, type MorningReportJson } from "./json.js";
import { renderReport, type LogChain, type MorningReport } from "./render.js";

const reportsDir = (dataDir: string): string => join(dataDir, "reports");
export const reportPath = (dataDir: string, date: string, outDir = reportsDir(dataDir)): string => join(outDir, `morning-${date}.md`);
export const reportJsonPath = (dataDir: string, date: string, outDir = reportsDir(dataDir)): string => join(outDir, `morning-${date}.json`);
export const onboardingPath = (dataDir: string, outDir = reportsDir(dataDir)): string => join(outDir, "onboarding.md");
export const reportSiteDir = (dataDir: string, date: string, outDir = reportsDir(dataDir)): string => join(outDir, `site-${date}`);

/** Default HTTP timeout for Discord webhook posts. */
export const DEFAULT_DISCORD_TIMEOUT_MS = 15_000;

export type PostFetch = (
  url: string,
  init: {
    readonly method: string;
    readonly headers: Record<string, string>;
    readonly body: string;
    readonly signal?: AbortSignal;
  },
) => Promise<{ readonly ok: boolean; readonly status: number }>;

const realFetch: PostFetch = (url, init) => fetch(url, init);

/** Posts the card to a Discord webhook with an AbortSignal timeout. Errors name the status only: the URL is a secret and never shown. */
export async function postToDiscord(
  webhookUrl: string,
  card: DiscordEmbed,
  fetchImpl: PostFetch = realFetch,
  timeoutMs: number = DEFAULT_DISCORD_TIMEOUT_MS,
): Promise<void> {
  let response: { ok: boolean; status: number };
  try {
    response = await fetchImpl(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(discordPayload(card)),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new Error(`discord post failed: timed out after ${timeoutMs} ms`);
    }
    throw new Error("discord post failed: the webhook could not be reached");
  }
  if (!response.ok) throw new Error(`discord post failed: the webhook answered ${response.status}`);
}

/** The facts the opener prompt may use: counts and outcomes only, no free text from the log. */
export function openerFacts(facts: NightFacts): Record<string, number | string> {
  const tried = facts.fixJobs.filter((j) => j.tried);
  const gateNeverAnswered = tried.filter((j) => j.result === "gate timeout" || j.result === "gate never answered").length;
  return {
    issues_tried: tried.length,
    prs_ready_to_review: tried.filter((j) => j.result === "passed").length,
    rejected_by_gate: tried.filter((j) => j.result === "rejected by gate").length,
    repaired_after_gate_rejection: tried.filter((j) => j.result === "passed" && j.gates.some((g) => g.status === "ERROR")).length,
    failed: tried.filter((j) => j.error !== undefined || j.result === "tests failing" || j.result === "change rejected").length,
    ...(gateNeverAnswered > 0 ? { gate_never_answered: gateNeverAnswered } : {}),
    restarts: facts.restarts.length,
    ...(tried.some((j) => j.decision !== undefined) ? { left_for_a_human: tried.filter((j) => j.decision !== undefined).length } : {}),
    usage_limit_waits: facts.limits.length,
    ...(facts.claims.checked > 0
      ? {
          claims_checked: facts.claims.checked,
          claims_verified: facts.claims.verified,
          claims_unverified: facts.claims.unverified.length,
          contradictions: facts.claims.contradictions.length,
        }
      : {}),
    ending: facts.ending,
  };
}

export function openerPrompt(facts: NightFacts): string {
  return [
    "Write ONE short, friendly opening line (at most 20 words) for a night-shift handover report.",
    "Use only these facts; do not add numbers, names or events that are not here. Do not use tools.",
    "Reply with the line only.",
    "",
    JSON.stringify(openerFacts(facts)),
  ].join("\n");
}

/** The model's reply as one plain line, or undefined when it is empty. */
export function cleanOpener(text: string | null): string | undefined {
  const line = (text ?? "").split("\n").map((l) => l.trim()).find((l) => l !== "");
  if (line === undefined) return undefined;
  const plain = line.replaceAll("`", "").replaceAll("*", "").replaceAll("_", "").replaceAll(">", "").trim();
  return plain === "" ? undefined : plain.slice(0, 160);
}

export interface OpenerOptions {
  readonly runner: TirionRunner;
  readonly model: ModelChoice;
  readonly stateDir: string;
  readonly bin?: string;
}

/** One opening line from the reporter model through Tirion, or undefined if that fails in any way. */
export async function aiOpener(facts: NightFacts, options: OpenerOptions): Promise<string | undefined> {
  try {
    const dir = mkdtempSync(join(tmpdir(), "nightshift-opener-"));
    const promptFile = join(dir, "prompt.md");
    writeFileSync(promptFile, `${openerPrompt(facts)}\n`);
    const run = await options.runner({
      bin: options.bin ?? TIRION_DEFAULTS.bin,
      args: buildTirionArgs({ promptFile, worktree: dir, timeoutSec: 120, providerProfile: options.model.profile, baseModel: options.model.model }),
      pidFile: pidFilePath(options.stateDir, "morning-report-opener"),
      task: `morning report opener (${describeModel(options.model)})`,
      timeoutMs: 180_000,
    });
    const decision = decideTirionOutcome(run);
    return decision.kind === "succeeded" ? cleanOpener(decision.result.finalText) : undefined;
  } catch {
    return undefined;
  }
}

export interface GenerateOptions {
  readonly dataDir: string;
  readonly timeZone: string;
  readonly now: number;
  /** Which night (the date it started on); default the latest in the log. */
  readonly night?: string;
  /** Where the files go; default `<dataDir>/reports`. */
  readonly outDir?: string;
  /** What people did that night; read only, and left out when there is no such file. */
  readonly humanActionsPath?: string;
  readonly opener?: (facts: NightFacts) => Promise<string | undefined>;
  readonly discordWebhookUrl?: string;
  /** `report.site_url`: the card links to the page and shows William's face from there. */
  readonly siteUrl?: string;
  readonly discordFetch?: PostFetch;
  /** Override for the committed `site/` shell directory (for tests). */
  readonly siteSourceDir?: string;
  readonly log?: (message: string) => void;
}

export interface GeneratedReport extends MorningReport {
  readonly facts: NightFacts;
  readonly json: MorningReportJson;
  readonly path: string;
  readonly jsonPath: string;
  readonly onboardingPath: string;
  readonly siteDir?: string;
  readonly posted: boolean;
}

/** The hash chain of the whole log. How long the run lasted is not the report's business, so no minimum. */
function checkLogChain(path: string): LogChain {
  const { ok, lines, problems } = verifyRunLogChain(path, { minDurationMs: 0 });
  return { ok, lines, problems };
}

/** Reads the stored run log, writes the morning report (markdown + JSON), and posts the card built from that JSON to Discord when configured. */
export async function generateReport(options: GenerateOptions): Promise<GeneratedReport> {
  const log = options.log ?? (() => undefined);
  const logFile = runLogPath(options.dataDir);
  const { lines, unreadable } = readRunLog(logFile);
  const runLogHash = lastRunLogHash(logFile);
  const facts = nightFacts(lines, { unreadable, ...(options.night === undefined ? {} : { night: options.night }) });
  const opener = options.opener === undefined ? undefined : await options.opener(facts);
  const humanActions = options.humanActionsPath === undefined ? undefined : readHumanActions(options.humanActionsPath);
  const shared = {
    timeZone: options.timeZone,
    now: options.now,
    logChain: checkLogChain(logFile),
    ...(humanActions === undefined ? {} : { humanActions }),
    runLogHash,
    ...(opener === undefined ? {} : { opener }),
  };
  const report = renderReport(facts, shared);
  const json = toMorningReportJson(facts, { ...shared, date: report.date });
  const outDir = options.outDir ?? reportsDir(options.dataDir);
  const path = reportPath(options.dataDir, report.date, outDir);
  const jsonPath = reportJsonPath(options.dataDir, report.date, outDir);
  const onboardPath = onboardingPath(options.dataDir, outDir);
  mkdirSync(outDir, { recursive: true });
  writeFileSync(path, report.markdown);
  writeFileSync(jsonPath, `${JSON.stringify(json, null, 2)}\n`);
  writeFileSync(onboardPath, onboardingMarkdown(facts.claims));
  log(`morning report written to ${path}, ${jsonPath}, and ${onboardPath}`);
  let siteDir: string | undefined;
  try {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(report.date)) throw new Error(`unexpected report date: ${report.date}`);
    const targetSiteDir = reportSiteDir(options.dataDir, report.date, outDir);
    const { writeHandoverPage } = await import("../site/build.js");
    writeHandoverPage({
      siteDir: targetSiteDir,
      reportJsonPath: jsonPath,
      reportMarkdownPath: path,
      onboardingPath: onboardPath,
      ...(options.siteSourceDir === undefined ? {} : { sourceSiteDir: options.siteSourceDir }),
    });
    siteDir = targetSiteDir;
    log(`handover page written to ${join(targetSiteDir, "index.html")}`);
  } catch (error) {
    const reason = (error instanceof Error ? error.message : String(error)).replaceAll(/\s+/g, " ").trim() || "unknown error";
    log(`handover page not written: ${reason}`);
  }
  let posted = false;
  if (options.discordWebhookUrl) {
    try {
      await postToDiscord(options.discordWebhookUrl, discordCard(json, options.siteUrl === undefined ? {} : { siteUrl: options.siteUrl }), options.discordFetch);
      posted = true;
      log("morning report posted to Discord");
    } catch (error) {
      log(error instanceof Error ? error.message : String(error));
    }
  }
  return { ...report, facts, json, path, jsonPath, onboardingPath: onboardPath, ...(siteDir === undefined ? {} : { siteDir }), posted };
}
