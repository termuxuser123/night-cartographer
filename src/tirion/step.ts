import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { sleep as realSleep } from "../jobs/echo-steps.js";
import { StepParked, type SagaStep } from "../saga/saga.js";
import { killRecordedGroup, pidFilePath } from "./process-group.js";
import { MAX_PROVIDER_FAILURES_PER_JOB, type ProviderPause } from "./provider-pause.js";
import {
  TIRION_DEFAULTS,
  buildTirionArgs,
  decideTirionOutcome,
  retryDelayMs,
  sessionIdFrom,
  toStepResult,
} from "./result.js";
import { defaultTirionRunner, type TirionRunner } from "./runner.js";
import { resetWorktree } from "./worktree.js";

export interface TirionStepOptions {
  readonly stepId: string;
  /** The git worktree Tirion works in (`--cd`). Compensation resets and cleans it. */
  readonly worktree: string;
  /** The task prompt, passed as `--prompt @<file>`. */
  readonly promptFile: string;
  /** Where the running step records its process group (outside the worktree). */
  readonly stateDir: string;
  /** Repair round: resume the session this earlier step journaled. */
  readonly resumeFrom?: string;
  /** Repair round: resume this session id. */
  readonly resumeSessionId?: string;
  readonly bin?: string;
  /** `ask` runs Tirion read-only. */
  readonly mode?: "ask";
  readonly timeoutSec?: number;
  readonly providerProfile?: string;
  readonly baseModel?: string;
  /** Runs in total when Tirion exits 75 (connection lost). */
  readonly maxAttempts?: number;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly retryDelayMs?: (attempt: number) => number;
  readonly signal?: AbortSignal;
  readonly log?: (message: string) => void;
  /** How long to wait on a usage limit when Tirion reports no reset time. Default 15 minutes. */
  readonly defaultLimitWaitMs?: number;
  readonly now?: () => number;
  /** How the Tirion process is run. Default: an Omega subagent session in its own process group. */
  readonly runner?: TirionRunner;
  /** Extra environment for the Tirion process. */
  readonly env?: Readonly<Record<string, string>>;
  /** Called with each run's Omega session id, when it has one. */
  readonly onSession?: (omegaSessionId: string) => void;
  /** The pause shared by all Tirion runs after provider failures in a row. */
  readonly pause?: ProviderPause;
  /** What a job's provider failures are counted under. Default: the step's idempotency key. */
  readonly jobKey?: string;
}

export const DEFAULT_LIMIT_WAIT_MS = 15 * 60_000;

/** A Tirion run stopped by a usage or rate limit. The saga parks the step until `resumeAt`. */
export class TirionLimited extends StepParked {
  constructor(
    readonly stepId: string,
    readonly reason: string,
    resumeAt: number,
    /** True when `resumeAt` is the reset time Tirion reported, false for the default wait. */
    readonly reportedReset: boolean,
    /** The `profile/model` that hit the limit, when known. */
    readonly model?: string,
  ) {
    super(
      `${stepId}: usage limit: ${reason}`,
      resumeAt,
      reportedReset ? "reset time reported by tirion" : "no reset time reported, default wait",
    );
    this.name = "TirionLimited";
  }
}

/** The hold reason of a job sent back to the queue after a provider failure; the same for every such job. */
export const PROVIDER_REQUEUE_REASON = "the provider stopped before it answered; back in the queue";

/**
 * A Tirion run the provider stopped before it answered. The job goes back in the queue (not a limit),
 * but the run was real and lost: the run log records it as a failed step with `runError`.
 */
export class TirionProviderFailed extends StepParked {
  constructor(
    readonly stepId: string,
    /** The real error, as a failed step records it. */
    readonly runError: string,
    resumeAt: number,
  ) {
    super(PROVIDER_REQUEUE_REASON, resumeAt, "provider failure", false);
    this.name = "TirionProviderFailed";
  }
}

const providerFailuresFile = (stateDir: string, jobKey: string): string =>
  join(stateDir, `${jobKey.replace(/[^A-Za-z0-9._-]/g, "_")}.provider-failures`);

/** Adds one to a job's persisted provider-failure count and returns the new count. */
export function countProviderFailure(stateDir: string, jobKey: string): number {
  const file = providerFailuresFile(stateDir, jobKey);
  const before = existsSync(file) ? Number.parseInt(readFileSync(file, "utf8"), 10) : 0;
  const count = (Number.isInteger(before) ? before : 0) + 1;
  mkdirSync(stateDir, { recursive: true });
  writeFileSync(file, String(count));
  return count;
}

/**
 * A saga step that runs Tirion headless in a worktree and journals `session_id`,
 * `exit_classification` and `final_text`. Exit 75 is retried in place (the command is safe to
 * re-run). Compensation kills a process group a dead worker left running, then resets the worktree.
 */
export function tirionStep(options: TirionStepOptions): SagaStep {
  const wait = options.sleep ?? realSleep;
  const delay = options.retryDelayMs ?? retryDelayMs;
  const maxAttempts = options.maxAttempts ?? TIRION_DEFAULTS.maxAttempts;
  const now = options.now ?? Date.now;
  return {
    stepId: options.stepId,
    run: async ({ idempotencyKey, priorResults = {} }) => {
      const resumeSessionId =
        options.resumeSessionId ?? (options.resumeFrom === undefined ? undefined : sessionIdFrom(priorResults, options.resumeFrom));
      const args = buildTirionArgs({
        promptFile: options.promptFile,
        worktree: options.worktree,
        timeoutSec: options.timeoutSec ?? TIRION_DEFAULTS.timeoutSec,

        providerProfile: options.providerProfile ?? TIRION_DEFAULTS.providerProfile,
        baseModel: options.baseModel ?? TIRION_DEFAULTS.baseModel,
        ...(resumeSessionId === undefined ? {} : { resumeSessionId }),
        ...(options.mode === undefined ? {} : { mode: options.mode }),
      });
      const paused = options.pause?.hold(now());
      if (paused !== undefined) throw paused;
      const runner = options.runner ?? defaultTirionRunner();
      const timeoutSec = options.timeoutSec ?? TIRION_DEFAULTS.timeoutSec;
      for (let attempt = 1; ; attempt++) {
        const run = await runner({
          bin: options.bin ?? TIRION_DEFAULTS.bin,
          args,
          pidFile: pidFilePath(options.stateDir, idempotencyKey),
          task: `${options.stepId} (${idempotencyKey}) in ${options.worktree}`,
          // Tirion stops itself at --timeout; this is the backstop past it
          timeoutMs: (timeoutSec + 60) * 1000,
          ...(options.env === undefined ? {} : { env: options.env }),
          ...(options.signal === undefined ? {} : { signal: options.signal }),
        });
        if (run.omegaSessionId !== undefined) options.onSession?.(run.omegaSessionId);
        const at = now();
        const decision = decideTirionOutcome(run, at);
        if (decision.kind === "succeeded") {
          options.pause?.answered(at);
          return toStepResult(decision.result, attempt);
        }
        if (decision.kind === "provider-failed") {
          options.pause?.failed(decision.reason, at);
          const failures = countProviderFailure(options.stateDir, options.jobKey ?? idempotencyKey);
          const error = `${options.stepId}: ${decision.reason} (provider failure ${failures} of ${MAX_PROVIDER_FAILURES_PER_JOB} for this job)`;
          if (failures >= MAX_PROVIDER_FAILURES_PER_JOB) throw new Error(error);
          resetWorktree(options.worktree);
          throw new TirionProviderFailed(options.stepId, error, options.pause?.until(at) ?? at);
        }
        if (decision.kind === "limited") {
          const resumeAt = decision.resetAt ?? at + (options.defaultLimitWaitMs ?? DEFAULT_LIMIT_WAIT_MS);
          const model = `${options.providerProfile ?? TIRION_DEFAULTS.providerProfile}/${options.baseModel ?? TIRION_DEFAULTS.baseModel}`;
          throw new TirionLimited(options.stepId, decision.reason, resumeAt, decision.resetAt !== undefined, model);
        }
        if (decision.kind === "failed" || attempt >= maxAttempts) {
          throw new Error(`${options.stepId}: ${decision.reason} (attempt ${attempt} of ${maxAttempts})`);
        }
        options.log?.(`${options.stepId}: ${decision.reason}; retrying (attempt ${attempt + 1} of ${maxAttempts})`);
        await wait(delay(attempt));
      }
    },
    compensate: ({ idempotencyKey, afterWait }) => {
      const killed = killRecordedGroup(pidFilePath(options.stateDir, idempotencyKey));
      resetWorktree(options.worktree);
      options.log?.(
        afterWait
          ? `${options.stepId}: carrying on after the wait, from a clean ${options.worktree}`
          : `${options.stepId}: compensated (${killed ? "killed leftover tirion group, " : ""}reset and cleaned ${options.worktree})`,
      );
    },
  };
}
