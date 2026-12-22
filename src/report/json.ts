import type { CheckedClaim } from "../map/claims.js";
import type { ClaimFacts, RepoContradiction, WrongClaim } from "../map/facts.js";
import type { FixJob, GateRound, Hold, LimitWait, NightFacts, OtherJob, Restart, Sweep, Fallback } from "./facts.js";
import { actionsOfNight, helpedBy, recordedAfter, type HumanAction, type HumanActionsFile } from "./human-actions.js";
import { plainIssue } from "./plain.js";
import type { LogChain } from "./render.js";
import { summarize, type IncidentKind, type Mistake } from "./summary.js";

/** Stable schema identifier for `<data>/reports/morning-<date>.json`. */
export const MORNING_REPORT_SCHEMA = "nightshift.morning-report/v1";

export interface MorningReportGateJson {
  readonly at: number;
  readonly atIso: string;
  readonly round: number;
  readonly status: string;
  readonly failing: readonly string[];
  /** `null` when the gate timed out: nobody counted. */
  readonly newIssues: number | null;
}

export interface MorningReportFixJobJson {
  readonly jobId: string;
  readonly repo: string;
  readonly issueKey: string;
  readonly rule: string | null;
  readonly message: string | null;
  readonly file: string | null;
  readonly tried: boolean;
  readonly prNumber: number | null;
  readonly prUrl: string | null;
  readonly rounds: number | null;
  readonly result: string | null;
  readonly rejection: readonly string[] | null;
  /** Written by the fixer agent, hence `aiWritten`. */
  readonly decision: { readonly reason: string; readonly options: readonly string[]; readonly aiWritten: true } | null;
  readonly gates: readonly MorningReportGateJson[];
  readonly gateStory: string | null;
  readonly error: string | null;
  readonly waiting: {
    readonly kind: "limited" | "held";
    readonly until: number | null;
    readonly untilIso: string | null;
    readonly reason: string;
  } | null;
  readonly notFinished: {
    readonly reason: string;
    readonly until: number | null;
    readonly untilIso: string | null;
  } | null;
}

export interface MorningReportDecisionJson {
  readonly jobId: string;
  readonly repo: string;
  readonly issueKey: string;
  readonly rule: string | null;
  readonly file: string | null;
  readonly reason: string;
  readonly options: readonly string[];
  /** The PR that was closed for it, when one had been opened. */
  readonly prUrl: string | null;
  /** The reason and options are the fixer agent's words. */
  readonly aiWritten: true;
}

export interface MorningReportSweepJson {
  readonly repo: string;
  readonly at: number;
  readonly atIso: string;
  readonly openIssues: number | null;
  readonly picked: number | null;
}

export interface MorningReportRestartJson {
  readonly downAt: number | null;
  readonly downAtIso: string | null;
  readonly upAt: number;
  readonly upAtIso: string;
  readonly jobs: readonly {
    readonly jobId: string;
    readonly resumedStep: { readonly step: string; readonly index: number; readonly count: number } | null;
    readonly compensated: readonly string[];
    readonly repeated: readonly string[];
  }[];
}

export interface MorningReportLimitWaitJson {
  readonly jobId: string;
  readonly at: number;
  readonly atIso: string;
  readonly times: number;
  readonly model: string | null;
  readonly reason: string;
  readonly until: number | null;
  readonly untilIso: string | null;
  readonly resumedAt: number | null;
  readonly resumedAtIso: string | null;
}

export interface MorningReportFallbackJson {
  readonly jobId: string;
  readonly at: number;
  readonly atIso: string;
  readonly model: string;
  readonly limitedForMs: number | null;
}

export interface MorningReportHoldJson {
  readonly jobId: string;
  readonly at: number;
  readonly atIso: string;
  readonly reason: string;
  readonly until: number | null;
  readonly untilIso: string | null;
}

export interface MorningReportOtherJobJson {
  readonly jobId: string;
  readonly outcome: string;
  readonly error: string | null;
}

export interface MorningReportClaimJson {
  readonly target: string;
  readonly source: "doc" | "module" | "code";
  readonly subject: string;
  readonly property: string;
  readonly value: string;
  readonly file: string;
  readonly line: number;
  readonly quote: string;
  readonly status: "verified" | "unverified";
  readonly cited: boolean;
  readonly refuted: boolean;
  readonly reason: string;
  readonly evidence: string | null;
  /** False only for claims plain code read itself. */
  readonly aiWritten: boolean;
}

export interface MorningReportContradictionJson {
  readonly repo: string;
  readonly subject: string;
  readonly property: string;
  readonly a: MorningReportClaimJson;
  readonly b: MorningReportClaimJson;
}

export interface MorningReportWrongClaimJson {
  readonly repo: string;
  readonly was: MorningReportClaimJson;
  readonly now: MorningReportClaimJson;
}

export interface MorningReportClaimsJson {
  readonly checked: number;
  readonly verified: number;
  readonly unverifiedCount: number;
  readonly unverified: readonly MorningReportClaimJson[];
  readonly contradictions: readonly MorningReportContradictionJson[];
  readonly brokenLinks: readonly { readonly repo: string; readonly file: string; readonly line: number; readonly link: string; readonly path: string; readonly found: string | null }[];
  readonly wrong: readonly MorningReportWrongClaimJson[];
}

export interface MorningReportFactsJson {
  readonly night: string | null;
  readonly start: number | null;
  readonly startIso: string | null;
  readonly end: number | null;
  readonly endIso: string | null;
  readonly durationMs: number | null;
  readonly ending: "clean" | "error" | "no sign-off" | "unknown";
  readonly endError: string | null;
  readonly budget: { readonly used: number; readonly max: number } | null;
  readonly models: readonly string[];
  readonly durableRuns: readonly { readonly runId: string; readonly status: string }[];
  readonly sweeps: readonly MorningReportSweepJson[];
  readonly fixJobs: readonly MorningReportFixJobJson[];
  /** "For you to decide": the fix jobs that ended with `needs human`. */
  readonly forYouToDecide: readonly MorningReportDecisionJson[];
  readonly restarts: readonly MorningReportRestartJson[];
  readonly limits: readonly MorningReportLimitWaitJson[];
  readonly fallbacks: readonly MorningReportFallbackJson[];
  readonly holds: readonly MorningReportHoldJson[];
  readonly otherJobs: readonly MorningReportOtherJobJson[];
  readonly claims: MorningReportClaimsJson;
  readonly manifest: {
    readonly nodeVersion: string;
    readonly configHash: string | null;
    readonly omegaVersion: string | null;
    readonly repos: readonly { readonly name: string; readonly fork: string; readonly base: string }[];
  } | null;
  readonly lines: number;
  readonly unreadable: number;
}

export interface MorningReportIncidentJson {
  readonly kind: IncidentKind;
  readonly title: string;
  readonly text: string;
  readonly start: number | null;
  readonly startIso: string | null;
  readonly end: number | null;
  readonly endIso: string | null;
  readonly count: number;
  readonly lostRuns: number;
  readonly budgetPercent: number | null;
  /** The first error as the log has it; `title` and `text` say it in plain words. */
  readonly rawError: string | null;
}

export interface MorningReportSummaryJson {
  readonly verdict: string;
  readonly reason: string;
  readonly counts: {
    readonly queued: number;
    readonly tried: number;
    readonly prs: number;
    readonly greenGates: number;
    readonly greenUnaided: number;
    readonly greenAfterHuman: number;
    readonly gateTimeouts: number;
    readonly yourCall: number;
    readonly lostRuns: number;
    readonly lostBudgetPercent: number | null;
    readonly waiting: number;
  };
  readonly lookFirst: { readonly prNumber: number | null; readonly prUrl: string | null; readonly file: string | null; readonly issue: string; readonly why: string } | null;
  readonly mistakes: readonly Mistake[];
  readonly incidents: readonly MorningReportIncidentJson[];
}

export interface MorningReportHumanActionsJson {
  readonly sha256: string;
  readonly unreadable: number;
  readonly actions: readonly (HumanAction & {
    readonly recordedAfterTheFact: boolean;
    /** PRs whose gate went green after this action touched them. */
    readonly greenAfter: readonly number[];
  })[];
}

export interface MorningReportJson {
  readonly schema: typeof MORNING_REPORT_SCHEMA;
  readonly date: string;
  readonly timeZone: string;
  readonly generatedAt: string;
  readonly opener: string | null;
  readonly summary: MorningReportSummaryJson;
  /** What people wrote down, kept apart from the agents' facts; `null` when there is no file. */
  readonly humanActions: MorningReportHumanActionsJson | null;
  readonly logChain: LogChain | null;
  /** Final SHA-256 hash of `run-log.jsonl` when the report was generated, linking the report to the ledger. */
  readonly runLogHash: string | null;
  readonly facts: MorningReportFactsJson;
}

const isoOrNull = (ms: number | undefined): string | null =>
  ms === undefined || !Number.isFinite(ms) ? null : new Date(ms).toISOString();

const numOrNull = (n: number | undefined): number | null => (n === undefined ? null : n);
const strOrNull = (s: string | undefined): string | null => (s === undefined ? null : s);

function serializeGate(gate: GateRound): MorningReportGateJson {
  return {
    at: gate.at,
    atIso: new Date(gate.at).toISOString(),
    round: gate.round,
    status: gate.status,
    failing: [...gate.failing],
    newIssues: numOrNull(gate.newIssues),
  };
}

function serializeFixJob(job: FixJob): MorningReportFixJobJson {
  return {
    jobId: job.jobId,
    repo: job.repo,
    issueKey: job.issueKey,
    rule: strOrNull(job.rule),
    message: strOrNull(job.message),
    file: strOrNull(job.file),
    tried: job.tried,
    prNumber: numOrNull(job.prNumber),
    prUrl: strOrNull(job.prUrl),
    rounds: numOrNull(job.rounds),
    result: strOrNull(job.result),
    rejection: job.rejection === undefined ? null : [...job.rejection],
    decision: job.decision === undefined ? null : { reason: job.decision.reason, options: [...job.decision.options], aiWritten: true },
    gates: job.gates.map(serializeGate),
    gateStory: strOrNull(job.gateStory),
    error: strOrNull(job.error),
    waiting:
      job.waiting === undefined
        ? null
        : {
            kind: job.waiting.kind,
            until: numOrNull(job.waiting.until),
            untilIso: isoOrNull(job.waiting.until),
            reason: job.waiting.reason,
          },
    notFinished:
      job.notFinished === undefined
        ? null
        : {
            reason: job.notFinished.reason,
            until: numOrNull(job.notFinished.until),
            untilIso: isoOrNull(job.notFinished.until),
          },
  };
}

function serializeDecision(job: FixJob): MorningReportDecisionJson[] {
  if (job.decision === undefined) return [];
  const { reason, options } = job.decision;
  return [{ jobId: job.jobId, repo: job.repo, issueKey: job.issueKey, rule: strOrNull(job.rule), file: strOrNull(job.file), reason, options: [...options], prUrl: strOrNull(job.prUrl), aiWritten: true }];
}

function serializeSweep(sweep: Sweep): MorningReportSweepJson {
  return {
    repo: sweep.repo,
    at: sweep.at,
    atIso: new Date(sweep.at).toISOString(),
    openIssues: numOrNull(sweep.openIssues),
    picked: numOrNull(sweep.picked),
  };
}

function serializeRestart(restart: Restart): MorningReportRestartJson {
  return {
    downAt: numOrNull(restart.downAt),
    downAtIso: isoOrNull(restart.downAt),
    upAt: restart.upAt,
    upAtIso: new Date(restart.upAt).toISOString(),
    jobs: restart.jobs.map((job) => ({
      jobId: job.jobId,
      resumedStep: job.resumedStep === undefined ? null : { ...job.resumedStep },
      compensated: [...job.compensated],
      repeated: [...job.repeated],
    })),
  };
}

function serializeLimit(wait: LimitWait): MorningReportLimitWaitJson {
  return {
    jobId: wait.jobId,
    at: wait.at,
    atIso: new Date(wait.at).toISOString(),
    times: wait.times,
    model: strOrNull(wait.model),
    reason: wait.reason,
    until: numOrNull(wait.until),
    untilIso: isoOrNull(wait.until),
    resumedAt: numOrNull(wait.resumedAt),
    resumedAtIso: isoOrNull(wait.resumedAt),
  };
}

function serializeFallback(fallback: Fallback): MorningReportFallbackJson {
  return {
    jobId: fallback.jobId,
    at: fallback.at,
    atIso: new Date(fallback.at).toISOString(),
    model: fallback.model,
    limitedForMs: numOrNull(fallback.limitedForMs),
  };
}

function serializeHold(hold: Hold): MorningReportHoldJson {
  return {
    jobId: hold.jobId,
    at: hold.at,
    atIso: new Date(hold.at).toISOString(),
    reason: hold.reason,
    until: numOrNull(hold.until),
    untilIso: isoOrNull(hold.until),
  };
}

function serializeOtherJob(job: OtherJob): MorningReportOtherJobJson {
  return {
    jobId: job.jobId,
    outcome: job.outcome,
    error: strOrNull(job.error),
  };
}

function serializeClaim(claim: CheckedClaim): MorningReportClaimJson {
  return {
    target: claim.target,
    source: claim.source,
    subject: claim.subject,
    property: claim.property,
    value: claim.value,
    file: claim.file,
    line: claim.line,
    quote: claim.quote,
    status: claim.status,
    cited: claim.cited,
    refuted: claim.refuted,
    reason: claim.reason,
    evidence: strOrNull(claim.evidence),
    aiWritten: claim.source !== "code",
  };
}

function serializeContradiction(c: RepoContradiction): MorningReportContradictionJson {
  return { repo: c.repo, subject: c.subject, property: c.property, a: serializeClaim(c.a), b: serializeClaim(c.b) };
}

function serializeWrongClaim(w: WrongClaim): MorningReportWrongClaimJson {
  return { repo: w.repo, was: serializeClaim(w.was), now: serializeClaim(w.now) };
}

function serializeClaims(claims: ClaimFacts): MorningReportClaimsJson {
  return {
    checked: claims.checked,
    verified: claims.verified,
    unverifiedCount: claims.unverified.length,
    unverified: claims.unverified.map(serializeClaim),
    contradictions: claims.contradictions.map(serializeContradiction),
    brokenLinks: claims.brokenLinks.map(({ repo, file, line, link, path, found }) => ({ repo, file, line, link, path, found: strOrNull(found) })),
    wrong: claims.wrong.map(serializeWrongClaim),
  };
}

export interface MorningReportJsonOptions {
  readonly date: string;
  readonly timeZone: string;
  readonly now: number;
  readonly opener?: string;
  readonly humanActions?: HumanActionsFile;
  readonly logChain?: LogChain;
  readonly runLogHash?: string;
}

function serializeSummary(facts: NightFacts, { timeZone, humanActions }: MorningReportJsonOptions): MorningReportSummaryJson {
  const { verdict, reason, counts, lookFirst, mistakes, incidents } = summarize(facts, { timeZone, humanActions: humanActions?.actions ?? [] });
  const max = facts.budget?.max ?? 0;
  return {
    verdict,
    reason,
    counts: { ...counts, lostBudgetPercent: numOrNull(counts.lostBudgetPercent) },
    lookFirst: lookFirst === undefined ? null : { prNumber: numOrNull(lookFirst.job.prNumber), prUrl: strOrNull(lookFirst.job.prUrl), file: strOrNull(lookFirst.job.file), issue: plainIssue(lookFirst.job), why: lookFirst.why },
    mistakes: mistakes.map((m) => ({ ...m })),
    incidents: incidents.map(({ kind, title, text, from, to, count, lostRuns, rawError }) => ({
      kind,
      title,
      text,
      start: numOrNull(from),
      startIso: isoOrNull(from),
      end: numOrNull(to),
      endIso: isoOrNull(to),
      count,
      lostRuns,
      budgetPercent: lostRuns === 0 || max === 0 ? null : Number(((lostRuns / max) * 100).toFixed(1)),
      rawError: strOrNull(rawError),
    })),
  };
}

function serializeHumanActions(file: HumanActionsFile, facts: NightFacts): MorningReportHumanActionsJson {
  return {
    sha256: file.sha256,
    unreadable: file.unreadable,
    actions: actionsOfNight(file.actions, facts).map((action) => ({
      ...action,
      recordedAfterTheFact: recordedAfter(action),
      greenAfter: facts.fixJobs.flatMap((j) => (j.prNumber !== undefined && helpedBy(j, [action]) !== undefined ? [j.prNumber] : [])),
    })),
  };
}

/** Pure projection of `NightFacts` into the documented `nightshift.morning-report/v1` JSON document. */
export function toMorningReportJson(facts: NightFacts, options: MorningReportJsonOptions): MorningReportJson {
  const durationMs = facts.start !== undefined && facts.end !== undefined ? Math.max(0, facts.end - facts.start) : null;
  return {
    schema: MORNING_REPORT_SCHEMA,
    date: options.date,
    timeZone: options.timeZone,
    generatedAt: new Date(options.now).toISOString(),
    opener: strOrNull(options.opener),
    summary: serializeSummary(facts, options),
    humanActions: options.humanActions === undefined ? null : serializeHumanActions(options.humanActions, facts),
    logChain: options.logChain ?? null,
    runLogHash: strOrNull(options.runLogHash),
    facts: {
      night: strOrNull(facts.night),
      start: numOrNull(facts.start),
      startIso: isoOrNull(facts.start),
      end: numOrNull(facts.end),
      endIso: isoOrNull(facts.end),
      durationMs,
      ending: facts.ending,
      endError: strOrNull(facts.endError),
      budget: facts.budget === undefined ? null : { ...facts.budget },
      models: [...facts.models],
      durableRuns: facts.durableRuns.map((r) => ({ ...r })),
      sweeps: facts.sweeps.map(serializeSweep),
      fixJobs: facts.fixJobs.map(serializeFixJob),
      forYouToDecide: facts.fixJobs.flatMap((job) => serializeDecision(job)),
      restarts: facts.restarts.map(serializeRestart),
      limits: facts.limits.map(serializeLimit),
      fallbacks: facts.fallbacks.map(serializeFallback),
      holds: facts.holds.map(serializeHold),
      otherJobs: facts.otherJobs.map(serializeOtherJob),
      claims: serializeClaims(facts.claims),
      manifest:
        facts.manifest === undefined
          ? null
          : {
              nodeVersion: facts.manifest.nodeVersion,
              configHash: facts.manifest.configHash,
              omegaVersion: facts.manifest.omegaVersion,
              repos: facts.manifest.repos.map((r) => ({ name: r.name, fork: r.fork, base: r.base })),
            },
      lines: facts.lines,
      unreadable: facts.unreadable,
    },
  };
}
