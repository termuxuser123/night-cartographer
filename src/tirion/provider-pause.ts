import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { StepParked } from "../saga/saga.js";

/** Provider failures in a row, across all Tirion runs, that pause new runs. */
export const PAUSE_AFTER_FAILURES = 3;
/** Provider failures of one job after which it fails for good. */
export const MAX_PROVIDER_FAILURES_PER_JOB = 3;
/** Prefix of the hold reason while new Tirion runs are paused. */
export const PROVIDER_PAUSE_REASON = "provider pause";

const MINUTE_MS = 60_000;

/** The persisted count of provider failures in a row, and the pause they caused. */
export interface PauseState {
  readonly night: string;
  readonly failuresInRow: number;
  /** Pauses in a row: each failed test run after a pause adds one. */
  readonly pauses: number;
  /** While set and ahead, no new Tirion run starts. */
  readonly pausedUntil?: number;
}

export const freshPause = (night: string): PauseState => ({ night, failuresInRow: 0, pauses: 0 });

/** 20 minutes for the first pause, 40 for the second, 60 for each after that. */
export function pauseMs(pauses: number): number {
  return Math.min(3, Math.max(1, pauses)) * 20 * MINUTE_MS;
}

/** After a provider failure: count it, and pause (again) once there are `PAUSE_AFTER_FAILURES` in a row. */
export function afterProviderFailure(state: PauseState, now: number): PauseState {
  const failuresInRow = state.failuresInRow + 1;
  if (failuresInRow < PAUSE_AFTER_FAILURES) return { ...state, failuresInRow };
  const pauses = state.pauses + 1;
  return { night: state.night, failuresInRow, pauses, pausedUntil: now + pauseMs(pauses) };
}

/** After a run that answered: back to normal. */
export const afterAnswer = (state: PauseState): PauseState => freshPause(state.night);

/** The paused-until time when new runs may not start at `now`. */
export const pausedAt = (state: PauseState, now: number): number | undefined =>
  state.pausedUntil !== undefined && now < state.pausedUntil ? state.pausedUntil : undefined;

const iso = (ms: number): string => new Date(ms).toISOString();
/** The error without Tirion's retry advice. */
const shortError = (reason: string): string => reason.split(" · ")[0] ?? reason;

/** What the run log says when a failure starts a pause. */
export function pauseNote(state: PauseState, reason: string): string {
  const until = iso(state.pausedUntil ?? 0);
  const minutes = pauseMs(state.pauses) / MINUTE_MS;
  if (state.pauses === 1) {
    return `${state.failuresInRow} Tirion runs in a row failed because the provider stopped before it answered (${shortError(reason)}); starting no new Tirion run for ${minutes} min, until ${until}. Open PR gate checks carry on; then one run goes first as a test.`;
  }
  return `The test run after the pause failed the same way (${shortError(reason)}); starting no new Tirion run for ${minutes} min, until ${until}.`;
}

export const resumeNote = (pauses: number): string =>
  `A Tirion run answered again after ${pauses} pause(s); new Tirion runs carry on as normal.`;

export const providerPausePath = (dataDir: string): string => join(dataDir, "provider-pause.json");

/** Tonight's state from disk; a missing, unreadable or other night's file starts from zero. */
export function readPause(path: string, night: string): PauseState {
  if (!existsSync(path)) return freshPause(night);
  try {
    const value = JSON.parse(readFileSync(path, "utf8")) as Partial<PauseState> | null;
    if (value?.night !== night || !Number.isInteger(value.failuresInRow) || !Number.isInteger(value.pauses)) return freshPause(night);
    return {
      night,
      failuresInRow: value.failuresInRow as number,
      pauses: value.pauses as number,
      ...(Number.isFinite(value.pausedUntil) ? { pausedUntil: value.pausedUntil as number } : {}),
    };
  } catch {
    return freshPause(night);
  }
}

/** Replaces the file in one step, so a kill never leaves half a state behind (as `night.ts` does). */
function writePause(path: string, state: PauseState): void {
  mkdirSync(dirname(path), { recursive: true });
  const temp = `${path}.tmp`;
  writeFileSync(temp, `${JSON.stringify(state)}\n`);
  renameSync(temp, path);
}

/** The pause shared by every Tirion run of a worker: fixes, maps and verifies. */
export interface ProviderPause {
  /** The hold to throw instead of starting a Tirion run, while new runs are paused. */
  hold(now: number): StepParked | undefined;
  /** When new runs may start again, if they are paused at `now`. */
  until(now: number): number | undefined;
  /** A Tirion run answered. */
  answered(now: number): void;
  /** A Tirion run failed because the provider stopped before it answered. */
  failed(reason: string, now: number): void;
}

export function openProviderPause(options: { readonly dataDir: string; readonly night: string; readonly note?: (message: string) => void }): ProviderPause {
  const path = providerPausePath(options.dataDir);
  let state = readPause(path, options.night);
  const save = (next: PauseState): void => {
    state = next;
    writePause(path, state);
  };
  return {
    hold: (now) => {
      const until = pausedAt(state, now);
      if (until === undefined) return undefined;
      return new StepParked(`${PROVIDER_PAUSE_REASON}: no new Tirion run until ${iso(until)}`, until, "provider stopped answering", false);
    },
    until: (now) => pausedAt(state, now),
    answered: () => {
      if (state.failuresInRow === 0 && state.pauses === 0) return;
      const pauses = state.pauses;
      save(afterAnswer(state));
      if (pauses > 0) options.note?.(resumeNote(pauses));
    },
    failed: (reason, now) => {
      const next = afterProviderFailure(state, now);
      save(next);
      if (next.pausedUntil !== undefined) options.note?.(pauseNote(next, reason));
    },
  };
}
