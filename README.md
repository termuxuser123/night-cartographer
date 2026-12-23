# Night Cartographer

Live handover page: https://termuxuser123.github.io/night-cartographer/

- SonarQube Cloud (this repo, quality gate on main): https://sonarcloud.io/project/overview?id=usg-ishimura_night-cartographer
- The repo the agents fixed overnight: https://github.com/antonyjoseph2111/actual (PRs #36–#72 on Dec 22, #73–#144 on Dec 23; the agents never merge)
- The 6-hour run logs, one folder per night:
  - `runs/2026-12-22/`: the run in the demo video and on the handover page (see its [README](runs/2026-12-22/README.md))
  - `runs/2026-12-23/`: 8h 16m that no human touched, after two fixes made because of Dec 22 (see its [README](runs/2026-12-23/README.md))

Every night, agents re-check your codebase and onboarding docs, catch bugs where modules disagree, and verify every fix with tests and SonarQube — anything they can't verify goes to a human.

## Trust contract

- **Never touches `main` and never merges.** Fixes push branches and open PRs on the configured fork only (`owner/repo === fork` is enforced before every push).
- **Agents can't overrule themselves.** Refuted docs, contradictions, and ambiguous fixes go to **"For you to decide"**, and the fixer can return a structured `needs_human` escalation instead of guessing.
- **Deterministic guardrails before any push.** The change guard rejects diffs that touch protected paths (`issues.exclude`, `.github/`, lockfiles, SonarQube config), add suppressions (`NOSONAR`, `eslint-disable`, `oxlint-disable`, `biome-ignore`, `@ts-ignore`, `@ts-nocheck`, or `@ts-expect-error` outside tests), delete/rename/skip tests, or drop assertions (`expect(...)`, `assert(...)`).
- **Two independent checks on every fix.** Repo-scoped test suites and typechecks verify functional behavior, and the SonarQube Cloud PR Quality Gate enforces the configured code-quality and security profile before a PR stays open.
- **Effectively-once observable side effects.** Omega durable runs, journaled sagas, idempotency keys, and **reconcile-before-retry** (checking for an existing open PR before creating one, and marker-deduping closing comments) prevent duplicate PRs and comments across crashes and restarts.
- **Bounded spend and retries.** Hard caps for Tirion runs, fallback-model runs, map runs, repair rounds, and concurrent in-flight PRs are set before the run in `nightshift.yaml`. Added after the Dec 22 run: when 3 Tirion runs in a row fail because the provider stopped before it answered, the worker starts no new Tirion run for 20 minutes (then 40, then 60 while a single test run keeps failing), puts the jobs back in the queue instead of failing them, and lets open PR gate checks carry on.
- **Credential isolation.** Service tokens (`GITHUB_TOKEN`, `SONAR_TOKEN`), `DISCORD_WEBHOOK_URL`, `OMEGA_HOME`, and orchestrator config variables are stripped from Tirion's child-process environment via `tirionEnv()`, and each run executes in its own isolated git worktree and process group.
- **Tamper-evident run record & bound report.** Every step, worker event, and startup `run-manifest` (Node version, config SHA-256, Omega version, repo targets, and budgets) is appended to a SHA-256 hash-chained `run-log.jsonl`. Verified across all 6 stores by `nightshift verify-log`, with the final chain hash embedded in `morning-<date>.json` (`runLogHash`).
- **Deterministic morning report.** Metrics, outcomes, restarts, limit waits, and claims are computed deterministically into Markdown and `nightshift.morning-report/v1` JSON ([docs/morning-report-schema.md](docs/morning-report-schema.md)). The optional LLM opener receives only count/outcome summaries.

## Architecture

- **Control plane (`src/worker/`, `src/saga/`, `src/jobs/`):** `@future-agi/omega-core` durable runs (`DurableRunController` + `DurableRunWorker`), persistent JSONL work queue with lease heartbeats (a running job that makes no step progress for 30 minutes is logged once as stalled; it is not stopped or failed), and journaled saga steps with crash recovery compensation.
- **Sonar-fix gatekeeper (`src/gatekeeper/`, `src/sonar/`, `src/github/`):** Sweeps SonarQube issues, runs Tirion in an isolated git worktree, enforces the change guard (including assertion-retention and locked proof-test helpers), runs package-scoped tests/typechecks, opens or reuses a fork PR, polls the SonarQube PR quality gate, repairs up to `max_repair_rounds`, and closes rejected PRs while keeping the branch for review.
- **Read-only Mapper, Verifier & Cross-checker (`src/map/`):** Periodically inspects configured docs and modules in read-only `--mode ask` worktrees (restoring and discarding any unexpected edits), verifies citations and plain-code facts pinned to the inspected commit `sha`, checks dead doc links, and flags contradictions and opposite precedence.
- **Morning report & verification (`src/report/`, `src/verify/`):** Generates `morning-<date>.md`, `morning-<date>.json` (bound to `runLogHash` and `manifest`), and `onboarding.md`, and verifies hash-chain integrity and all 6 Omega/nightshift stores.

## Verify in 30 seconds (for judges)

| Check | Command / Link |
|---|---|
| **Pull-the-plug crash recovery** | `./scripts/pull-the-plug.sh` — kills the worker mid-job, restarts, asserts `PASS` with zero duplicate side effects |
| **Tamper-evident 6h+ log & Omega stores** | `npm ci && npm run build && node dist/verify-log.js --data runs/2026-12-22 --run-store runs/2026-12-22/omega/runs.json` (expected: all 6 stores PASS, 1146 lines). For the second night, use `runs/2026-12-23` in both paths (1530 lines). Omega encrypts its run store with a key kept on the machine that ran the night; without that key, the check uses the plain export `omega/runs.export.json`, matched to the encrypted file's SHA-256 and to the hash-chained log. |
| **Single journaled Tirion step** | `./scripts/tirion-smoke.sh` |
| **Deterministic morning report** | `nightshift report --data data` → `morning-<date>.md`, `morning-<date>.json` (linked via `runLogHash`), `onboarding.md` |
| **Built with** | **Tirion** (coding/audit agent) + **Omega** (`@future-agi/omega-core` durable runs, work queue, sagas, subagent supervisor) + **SonarQube Cloud** |

## The night of Dec 22, 2026

- Ran 05:44–13:44 IST (8h 00m) unattended and ended by itself. The Omega durable run succeeded.
- 37 PRs opened (#36–#72). 22 passed the SonarQube gate: 19 on their own, 3 (#51–#53) after a human restarted CI. 15 got no verdict in time. 5 issues were left for a human ("your call"), with the agent's reasons.
- The handover page and `runs/2026-12-22/morning-2026-12-22.md` are the agent's own morning report.

## The night of Dec 23, 2026

We ran it again to see whether the changes made after Dec 22 held up.

| | Dec 22 | Dec 23 |
|---|---|---|
| Length | 8h 00m | 8h 16m |
| PRs opened | 37 | 72 |
| Passed the SonarQube gate | 22 | 72 |
| No verdict in time | 15 | 0 |
| Left for a human | 5 | 5 |
| Fixes lost to the provider error | 38 | 0 |
| Human actions during the run | 2 (CI only) | 0 |

- Ran 01:51–10:07 IST and ended by itself. It starts nothing new after 8 hours; the extra 16 minutes were the last PRs waiting for SonarQube.
- Two things failed, and the run carried on after both: the first issue sweep hit a network error (retried 14 minutes later), and one docs check hit the provider error.
- It was the second start that night. The first, at 01:31, was stopped after about 15 minutes: the provider error came back three times in a row, so we moved the fixer to Sonnet 5.6 (PR #24) and started again from zero. It opened no PRs.
- The handover page still shows Dec 22, the night in the video.

## What went wrong (and what we changed)

1. **Dec 21: the first run crashed at 5h59m: the disk filled up.** Each fix ran in a git worktree that was never removed (~87 GB). Fixed in PR #10: worktree cleanup, a 25 GiB disk check before the run, a low-disk hold. That night's data is kept, but it is not the submitted log.
2. **Dec 22, 02:33–08:33 IST: GitHub auto-disabled Actions on the fork**, so PRs got no CI. 15 PRs ran out of time waiting for a verdict.
3. **Dec 22, 10:50–12:00: 38 fixes failed with the same provider error** (the model's reply stopped before it answered). The worker kept starting new fixes: 47.5% of the 80-run budget was lost, and the budget ran out at 12:00, with 20 fixes still waiting. The fallback model only switches in on usage limits, so it never started. The morning report says this itself ("I should've stopped after three"). Fixed in PR #23 (pause after three provider failures in a row) and PR #24 (fixer moved from Sonnet 5.5 to 5.6).
4. **The first morning report overclaimed** in places. PR #12 fixed the report code and regenerated it from the same data; the original is kept in `runs/2026-12-22/original-report/`. Nothing in the log was edited.

## What a human did

**Dec 23:** nothing. **Dec 22:** no human touched the code or the agents during the run. Two actions, both logged in `runs/human-actions.jsonl`: re-enabled GitHub Actions on the fork (about 08:30 IST), and closed and reopened PRs #36–#53 (08:33–08:35) to restart their CI (run by Claude Code with the human's approval).

## What the Mapper found

On Dec 22 it checked 205 claims from Actual's docs and code (178 verified, 27 not verified, each with its reason), found 3 docs-vs-code contradictions and 1 broken docs link. Example: the docs say `trustedAuthProxies` defaults to `trustedProxies`; the code's default is `[]`, and the fallback uses `??`, which never fires for an empty list. (Found by the Mapper and its verifier; we didn't report it upstream.) One of the 3 contradictions (`ACTUAL_DATA_DIR`) is a false positive: the two sides describe different cases.

## What we'd fix next

- Switch to the fallback model on provider errors, not only on usage limits.
- The Mapper's verifier can't cite files in `node_modules` when dependencies aren't installed (4 claims), and it compared two different cases once (the false positive above).

## Run it on your own repo

You need Linux, Node 22 or newer, 25 GB of free disk, [Tirion](https://www.tirioncode.com) with a model provider set up, and the Omega CLI (`npm install -g @future-agi/omega@1.5.0`, the version we ran).

1. **Connect your repo to SonarQube Cloud.** Import it at [sonarcloud.io](https://sonarcloud.io), and check that a pull request gets a quality gate result. The agents wait for that result on every PR.
2. **Get the code and make two files:**
   ```bash
   git clone https://github.com/termuxuser123/night-cartographer.git && cd night-cartographer
   npm ci
   cp nightshift.example.yaml my-repo.yaml
   cp .env.example .env
   ```
3. **Fill them in.**
   - `my-repo.yaml`: the lines marked CHANGE (repo, branch, SonarQube project key, test command).
   - `.env`: `SONAR_TOKEN`, `SONAR_ORGANIZATION` and `GITHUB_TOKEN` (it must be able to push branches and open PRs on your repo). For a Discord card in the morning, add `DISCORD_WEBHOOK_URL`. Never commit this file.
4. **Start it.** This checks the setup first (keys, SonarQube, GitHub, your tests, disk) and says what is wrong instead of starting a broken night:
   ```bash
   NIGHTSHIFT_CONFIG=my-repo.yaml NIGHTSHIFT_RUN_HOURS=1 ./scripts/start-night.sh
   ```
   Begin with one hour, then use `NIGHTSHIFT_RUN_HOURS=8` for a full night. `./scripts/stop-night.sh` stops it.
5. **In the morning**, open `data/reports/site-<date>/index.html`. The PRs are on your repo, waiting for you: the agents never merge.

The starter config allows 10 agent runs a night, so a first try stays small. `nightshift.yaml` is our own config and explains every setting, including separate test commands for each package in a monorepo.

## Put the page on your own website

`data/reports/site-<date>/` is a plain folder of static files. It needs no server and no build, so any web host works. **The report lists security findings: only publish it for a public repo, or put it behind a login.**

| Host | Command |
|---|---|
| Your own server | `rsync -a --delete data/reports/site-<date>/ you@server:/var/www/night/` (`--delete` empties that folder first, so give the page its own) |
| Netlify | `npx netlify-cli deploy --prod --dir data/reports/site-<date>` |
| Vercel | `npx vercel deploy --prod data/reports/site-<date>` |
| Cloudflare Pages | `npx wrangler pages deploy data/reports/site-<date>` |

To link the page from the Discord card, set its address in your config:

```yaml
report:
  site_url: https://night.example.com/
```

## Running it on a private repo

The live page is public because this demo runs on a public open-source repo. For a private repo, don't publish it: the report contains security triage and internal code details. Download the `site/` artifact from CI, or host it behind your company's login.

## Tools we used

- **Tirion**: wrote the product code, from prompts.
- **Omega** (`@future-agi/omega-core`): durable runs, work queue, sagas, subagent supervisor.
- **SonarQube Cloud**: quality gate on this repo and on every fix PR.
- **Claude Code** (Anthropic): planning, writing the prompts for Tirion, reviewing Tirion's code, watching the run, the design mockup, and the art (William and the desk scene).
- **Qwen3-TTS**: William's voice in the demo video. The voice is synthetic.
- Courier Prime font (SIL Open Font License, in `site/assets/fonts/`).

## CLI commands

```bash
nightshift preflight    # Check env vars, Tirion profiles, SonarQube, GitHub, repo tests, OMEGA_HOME, disk
nightshift worker       # Run the durable queue worker (supports --run-hours, --sweep, --report)
nightshift report       # Generate the morning report (Markdown + JSON + onboarding.md); posts a Discord card when DISCORD_WEBHOOK_URL is set
nightshift post-report --report <morning-DATE.json> [--note TEXT] [--dry-run]   # Post an existing report's card; writes no file
nightshift verify-log   # Verify hash-chained run log (>= 6h default) and all 6 Omega/nightshift stores
nightshift export-runs --run-store <runs.json> --out <file>   # Write a plain export (id, status, times) of an encrypted Omega run store
nightshift check-run    # Verify a demo/limited job run
nightshift tirion-smoke # Run one journaled Tirion smoke step
```

## Development

```bash
npm ci
npm run typecheck
npm run build
npm run test:coverage
npm run site            # Rebuild site/ from the newest runs/<date>/ (the live page uses: npm run site -- --date 2026-12-22)
```

`site/index.html` is the morning report as a page. It opens from disk or from GitHub Pages. Its data, `app.js` and the plain copies are generated, so commit them after changing `src/page/` or a report; a test fails when they are out of date.

Every run makes its own report, onboarding guide and handover page in `data/reports/` (`site-<date>/`). The live page is not updated automatically, on purpose: the report lists security findings, so a person decides what becomes public, and the live page stays on Dec 22, the night in the demo video. To publish another night: copy its report files to `runs/<date>/`, change the date in `.github/workflows/pages.yml`, run `npm run site -- --date <date>`, and open a PR.

See [AGENTS.md](AGENTS.md) for repository conventions and `.env.example` for environment variables (never commit or print `.env`).

### Operational scripts (Linux/bash)

- `scripts/start-night.sh` — runs preflight, schedules an Omega durable run, and starts the detached worker under `systemd-inhibit`
- `scripts/stop-night.sh` — stops a running worker
- `scripts/pull-the-plug.sh` — kills the worker mid-job and checks recovery and side-effect integrity
- `scripts/verify-log.sh` — verifies `run-log.jsonl` and all Omega/nightshift stores
- `scripts/tirion-smoke.sh` — runs a single journaled Tirion smoke step

## License

MIT
