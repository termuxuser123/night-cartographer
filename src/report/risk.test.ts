import { describe, expect, it } from "vitest";
import type { FixJob } from "./facts.js";
import { byRisk, highRisk, sameFile } from "./risk.js";

const job = (jobId: string, file?: string, repo = "shop"): FixJob => ({
  jobId, repo, issueKey: jobId, rule: undefined, message: undefined, file, tried: true, prNumber: 1, prUrl: undefined, rounds: 1, result: "passed", gates: [], error: undefined, waiting: undefined,
});

describe("risk by path", () => {
  it.each([
    ["packages/sync-server/src/migrations.ts:26", "database migrations"],
    ["src/server/db/index.ts:461", "database"],
    ["src/app-api-keys.ts:14", "sign-in and keys"],
    ["src/app-enablebanking/banks/ing_it.ts:59", "bank import"],
    ["src/app-sync.ts:4", "sync"],
    ["yarn.lock", "dependencies"],
    [".github/workflows/ci.yml:3", "CI"],
    ["src/server/api.ts:1", "public API"],
    // the package is called sync-server, the file is not about sync
    ["packages/sync-server/src/util.ts:3", undefined],
    [undefined, undefined],
  ])("%s: %s", (file, why) => {
    expect(highRisk(job("a", file))).toBe(why);
  });

  it("puts the riskiest first and finds PRs in the same file of the same repo", () => {
    const [plain, sync, migration] = [job("a", "src/a.ts:1"), job("b", "src/sync/x.ts:1"), job("c", "src/migrations.ts:1")];
    expect(byRisk([plain, sync, migration]).map((j) => j.jobId)).toEqual(["c", "b", "a"]);
    const twin = job("d", "src/a.ts:90");
    expect(sameFile(plain, [plain, twin, sync, job("e", "src/a.ts:1", "api")])).toEqual([twin]);
    expect(sameFile(job("f"), [job("g")])).toEqual([]);
  });
});
