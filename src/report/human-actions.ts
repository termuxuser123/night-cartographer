import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import type { FixJob, NightFacts } from "./facts.js";

/**
 * What people did during a night, from `runs/human-actions.jsonl`. People write that file; the worker and
 * its agents only ever read it. It annotates the report and never changes a count taken from the run log.
 */

export const HUMAN_ACTIONS_PATH = "runs/human-actions.jsonl";

export interface HumanAction {
  readonly at: string;
  readonly recorded_at: string;
  readonly who: string;
  readonly kind: string;
  readonly what: string;
  readonly affects: string;
  readonly evidence: string;
  readonly confirmed_by?: string;
}

export interface HumanActionsFile {
  readonly path: string;
  readonly sha256: string;
  readonly actions: readonly HumanAction[];
  /** Lines that are not a complete action: said in the report, never guessed at. */
  readonly unreadable: number;
}

const REQUIRED = ["at", "recorded_at", "who", "kind", "what", "affects", "evidence"] as const;

function parseAction(line: string): HumanAction | undefined {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return undefined;
  }
  if (typeof value !== "object" || value === null) return undefined;
  const record = value as Record<string, unknown>;
  if (!REQUIRED.every((key) => typeof record[key] === "string" && record[key] !== "")) return undefined;
  const action = record as unknown as HumanAction;
  if (Number.isNaN(Date.parse(action.at)) || Number.isNaN(Date.parse(action.recorded_at))) return undefined;
  return action;
}

export function parseHumanActions(text: string): Pick<HumanActionsFile, "actions" | "unreadable"> {
  const parsed = text.split("\n").filter((line) => line.trim() !== "").map(parseAction);
  const actions = parsed.filter((a): a is HumanAction => a !== undefined).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return { actions, unreadable: parsed.length - actions.length };
}

/** The file's actions and the sha256 of its bytes, or undefined when there is no such file. */
export function readHumanActions(path: string): HumanActionsFile | undefined {
  if (!existsSync(path)) return undefined;
  const bytes = readFileSync(path);
  return { path, sha256: createHash("sha256").update(bytes).digest("hex"), ...parseHumanActions(bytes.toString("utf8")) };
}

const HALF_DAY_MS = 12 * 3_600_000;

/** The actions of one night: its key runs from 12:00 UTC to 12:00 UTC, longer when the shift did. */
export function actionsOfNight(actions: readonly HumanAction[], facts: Pick<NightFacts, "night" | "start" | "end">): HumanAction[] {
  const { start, end } = facts;
  if (start === undefined || end === undefined) return [];
  const noon = facts.night === undefined ? undefined : Date.parse(`${facts.night}T12:00:00Z`);
  const from = noon === undefined ? start : Math.min(start, noon);
  const to = noon === undefined ? end : Math.max(end, noon + 2 * HALF_DAY_MS - 1);
  return actions.filter((a) => Date.parse(a.at) >= from && Date.parse(a.at) <= to);
}

export const recordedAfter = (action: HumanAction): boolean => Date.parse(action.recorded_at) > Date.parse(action.at);

/** The PR numbers a text names: `#36-#53`, `#36–53` or `#7`. */
export function prNumbersIn(text: string): Set<number> {
  const found = new Set<number>();
  for (const match of text.matchAll(/#(\d+)(?:\s?[-–]\s?#?(\d+))?/g)) {
    const from = Number(match[1]);
    const to = Number(match[2] ?? match[1]);
    // a typo such as #3-#3000000 must not fill memory
    for (let n = from; n <= Math.min(to, from + 999); n++) found.add(n);
  }
  return found;
}

/** True when `affects` names this job's PR, or names no PR at all but does name the PR's `owner/repo`. */
export function affectsPr(action: HumanAction, job: FixJob): boolean {
  const numbers = prNumbersIn(action.affects);
  if (numbers.size > 0) return job.prNumber !== undefined && numbers.has(job.prNumber);
  const slug = /github\.com\/([^/]+\/[^/]+)\/pull\//.exec(job.prUrl ?? "")?.[1];
  return slug !== undefined && action.affects.split(/[\s,;:()]+/).some((word) => word.replace(/\.$/, "") === slug);
}

/** The action that touched this job's open PR before its gate went green, if one did. */
export function helpedBy(job: FixJob, actions: readonly HumanAction[]): HumanAction | undefined {
  const green = job.gates.filter((g) => g.status === "OK").at(-1);
  const { prNumber, prOpenedAt } = job;
  if (job.result !== "passed" || green === undefined || prNumber === undefined || prOpenedAt === undefined) return undefined;
  return actions.find((action) => {
    const at = Date.parse(action.at);
    return at >= prOpenedAt && at <= green.at && prNumbersIn(action.affects).has(prNumber);
  });
}
