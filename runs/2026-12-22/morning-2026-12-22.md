# Morning report, 2026-12-22

**A bad night.** 38 runs were lost to the same error, and the run budget ran out at 12:00.

- On shift 05:44–13:44 (8h 00m), times are Asia/Kolkata. Used 80 of 80 Tirion runs.
- **37** PRs opened · **5** your call · **38** runs lost (47.5% of the budget)
- **Look first:** [PR #52](https://github.com/antonyjoseph2111/actual/pull/52) · Use localeCompare when sorting text, in `sync-server/src/migrations.ts:26`. High risk by path: database migrations.

## What I got wrong

- I kept starting fixes after the same error: 38 runs failed from 10:50 to 12:00, and 35 of them started after the third failure. I should've stopped after three. My bad.
- I never switched to the fallback model: it only starts on a usage limit, and this error wasn't one. 0 of 10 fallback runs used.

## What went wrong around me

- **38 fixes failed: Claude stopped answering partway through (same error each time)**, 10:50–12:00: That used 47.5% of the 80-run budget.
- **SonarQube gave no verdict in time on 15 PRs**, 05:59–08:43: #36–#50. They are open, but unchecked. Likely cause (from "What a human did", 08:30): Re-enabled GitHub Actions on the fork after GitHub auto-disabled it (between 08:28 and 08:32 IST).
- **The run budget ran out**, 12:00–13:44: 80 of 80 Tirion runs were used, so 20 fixes had to wait and I started no new ones.

## What a human did

- 08:30 · Nate: Re-enabled GitHub Actions on the fork after GitHub auto-disabled it (between 08:28 and 08:32 IST). _(recorded after the fact)_
- 08:33 · Nate (run by Claude Code at Nate's request): Closed and immediately reopened PRs #36-#53 to restart their CI. _(recorded after the fact)_

## For you to decide (5)

- **User input is written to the log unchecked** · `sync-server/src/app-cors-proxy.ts:80` · no PR · False positive. _(AI-written)_
- **Check that the hardcoded IP address 172.16.0.0/12 is safe** · `sync-server/src/load-config.ts:162` · no PR · The flagged value is the RFC 1918 private range 172.16.0.0/12, part of the documented default for… _(AI-written)_
- **Command-line arguments could reach files they shouldn't** · `loot-core/src/server/migrate/cli.ts:77` · no PR · The reported path traversal is unreachable: cli.ts calls yargs() without process.argv, so argv.db… _(AI-written)_
- **Check that the hardcoded IP address 192.168.0.0/16 is safe** · `sync-server/src/load-config.ts:163` · no PR · 192.168.0.0/16 is a standard private range used as a documented, overridable default for… _(AI-written)_
- **Check that the hardcoded IP address fc00::/7 is safe** · `sync-server/src/load-config.ts:164` · no PR · The flagged literal 'fc00::/7' is the IPv6 unique-local (private) range, listed deliberately in… _(AI-written)_

## Needs you

- Check 15 PRs (#36–#50, starting with [PR #36](https://github.com/antonyjoseph2111/actual/pull/36)) by hand: no gate verdict.
- 20 fix jobs not finished when the night ended (not failed); still in the queue for the next start.
- Decide whether to re-queue the 38 failed jobs.

## Docs and code that disagree

- 5 places to correct, from 205 checked claims. I open no PR for these.

## Ready to review (22)

22 green gates: 19 without help, 3 after a human stepped in (#51–#53). I never merge. Each row starts with what SonarQube said, riskiest first.

- Use localeCompare when sorting text · [PR #52](https://github.com/antonyjoseph2111/actual/pull/52) · `sync-server/src/migrations.ts:26` · **high risk: database migrations** · green after a human stepped in
- The web framework reveals its version by default · [PR #56](https://github.com/antonyjoseph2111/actual/pull/56) · `sync-server/src/app-api-keys.ts:14` · **high risk: sign-in and keys**
- Simplify this regular expression, it can get very slow · [PR #53](https://github.com/antonyjoseph2111/actual/pull/53) · `sync-server/src/app-enablebanking/banks/ing_it.ts:59` · **high risk: bank import** · same file as #68 · green after a human stepped in
- The web framework reveals its version by default · [PR #63](https://github.com/antonyjoseph2111/actual/pull/63) · `sync-server/src/app-enablebanking/app-enablebanking.ts:36` · **high risk: bank import**
- Don't name a parameter Date, that name is built in · [PR #64](https://github.com/antonyjoseph2111/actual/pull/64) · `loot-core/src/server/transactions/import/xmlcamt2json.ts:99` · **high risk: bank import**
- …and 17 more, 2 of them high risk, under "Ready to review: the other 17" below.

Run log chain verified ✓ (1146 lines) · human-actions.jsonl sha256 `ff9b56f18347dc996792e9994aad7f90688d47e92c3ff4ff653b1efb94186cff`

— your night shift

---

<details>
<summary>Ready to review: the other 17</summary>

- Simplify this regular expression, it can get very slow · [PR #68](https://github.com/antonyjoseph2111/actual/pull/68) · `sync-server/src/app-enablebanking/banks/ing_it.ts:74` · **high risk: bank import** · same file as #53
- The web framework reveals its version by default · [PR #71](https://github.com/antonyjoseph2111/actual/pull/71) · `sync-server/src/app-gocardless/app-gocardless.ts:88` · **high risk: bank import**
- This function always returns the same value · [PR #51](https://github.com/antonyjoseph2111/actual/pull/51) · `loot-core/src/server/rules/condition.ts:93` · green after a human stepped in
- Use `Number.parseInt` instead of `parseInt` · [PR #54](https://github.com/antonyjoseph2111/actual/pull/54) · `desktop-client/src/components/accounts/Header.tsx:424`
- An async function is used where its result is ignored · [PR #55](https://github.com/antonyjoseph2111/actual/pull/55) · `loot-core/src/platform/client/connection/index.electron.ts:178` · same file as #42
- Use a native HTML element for this control · [PR #57](https://github.com/antonyjoseph2111/actual/pull/57) · `desktop-client/src/components/formula/FormulaEditor.tsx:498` · same file as #45
- This function always returns the same value · [PR #58](https://github.com/antonyjoseph2111/actual/pull/58) · `loot-core/src/shared/transactions.ts:253`
- The web framework reveals its version by default · [PR #59](https://github.com/antonyjoseph2111/actual/pull/59) · `sync-server/src/app-cors-proxy.ts:13`
- An async function is used where its result is ignored · [PR #60](https://github.com/antonyjoseph2111/actual/pull/60) · `loot-core/src/platform/client/connection/index.ts:205` · same file as #70
- Give this reduce() call an initial value · [PR #61](https://github.com/antonyjoseph2111/actual/pull/61) · `desktop-client/src/components/modals/BudgetAutomationsModal/AutomationEditorPane.tsx:90`
- Reject promises with an Error object · [PR #62](https://github.com/antonyjoseph2111/actual/pull/62) · `loot-core/src/platform/server/asyncStorage/index.ts:45` · same file as #43
- Don't pass `contributionFromMeta` directly to `.map(…)` · [PR #65](https://github.com/antonyjoseph2111/actual/pull/65) · `desktop-client/src/components/reports/reports/monte-carlo/monteCarloSimulation.ts:1288` · same file as #72
- Don't use an object literal as the default for `options` · [PR #66](https://github.com/antonyjoseph2111/actual/pull/66) · `loot-core/src/shared/util.ts:613`
- Give this sort a compare function, so it doesn't sort alphabetically · [PR #67](https://github.com/antonyjoseph2111/actual/pull/67) · `desktop-client/src/components/reports/spreadsheets/sankey-spreadsheet.ts:152`
- Use `Number.parseInt` instead of `parseInt` · [PR #69](https://github.com/antonyjoseph2111/actual/pull/69) · `desktop-client/src/components/accounts/Reconcile.tsx:237`
- An async function is used where its result is ignored · [PR #70](https://github.com/antonyjoseph2111/actual/pull/70) · `loot-core/src/platform/client/connection/index.ts:208` · same file as #60
- Don't pass `incomeStreamFromMeta` directly to `.map(…)` · [PR #72](https://github.com/antonyjoseph2111/actual/pull/72) · `desktop-client/src/components/reports/reports/monte-carlo/monteCarloSimulation.ts:1289` · same file as #65

</details>

<details>
<summary>Incident cards (3)</summary>

**38 fixes failed: Claude stopped answering partway through (same error each time)**

- Start: 10:50
- End: 12:00
- Count: 38
- Share of the budget: 47.5% (38 of 80 runs)
- Error text (the first one): `fix-0: tirion exited 1: provider stream failed: Claude Code stopped before it answered · try again; gave up after 5 reconnect attempts over 13s; try again (attempt 1 of 3)`

**SonarQube gave no verdict in time on 15 PRs**

- Start: 05:59
- End: 08:43
- Count: 15
- What happened: #36–#50. They are open, but unchecked. Likely cause (from "What a human did", 08:30): Re-enabled GitHub Actions on the fork after GitHub auto-disabled it (between 08:28 and 08:32 IST).

**The run budget ran out**

- Start: 12:00
- End: 13:44
- Count: 1
- What happened: 80 of 80 Tirion runs were used, so 20 fixes had to wait and I started no new ones.


</details>

<details>
<summary>What a human did: evidence (2)</summary>

**2026-12-22 08:30, Nate** (infra): Re-enabled GitHub Actions on the fork after GitHub auto-disabled it (between 08:28 and 08:32 IST).

- Affects: CI on antonyjoseph2111/actual
- Evidence: no CI runs from 2026-12-21T21:03Z to 2026-12-22T03:03Z (external snapshot)
- Recorded: 2026-12-22 15:28, after the fact

**2026-12-22 08:33, Nate (run by Claude Code at Nate's request)** (infra): Closed and immediately reopened PRs #36-#53 to restart their CI.

- Affects: PRs #36-#53 (gates of #51-#53 went green after this)
- Gates that went green after this: #51–#53
- Evidence: ci-retrigger-2026-12-22.txt
- Recorded: 2026-12-22 15:28, after the fact

People write this file, never the worker. It changes none of the counts taken from the run log.

</details>

<details>
<summary>For you to decide: reasons and options (5)</summary>

- **tssecurity:S5145 in actual** (packages/sync-server/src/app-cors-proxy.ts:80): False positive. The logged hostname comes from WHATWG URL parsing, which strips or rejects CR and LF, and the log line only runs after ipaddr.isValid has confirmed the value is an IP address. No user input can forge a log line here. Options: (1) A maintainer reviews the finding in SonarQube and dismisses it as a false positive. (2) If the finding must be cleared in code, remove the hostname from the console.warn message and log it with debugSensitive, as the unauthorized-URL path already does. This changes what operators see in the default logs and needs the matching assertion in app-cors-proxy.test.js updated. _(AI-written)_ No PR.
- **typescript:S1313 in actual** (packages/sync-server/src/load-config.ts:162): The flagged value is the RFC 1918 private range 172.16.0.0/12, part of the documented default for trustedProxies, not a hardcoded host. Removing or changing it would change default configuration and could break reverse-proxy setups such as Docker networks. Rewriting the literal would only hide it from the scanner. Options: (1) Have a maintainer review the finding in SonarQube and decide how to record it, keeping the current default (recommended) (2) Deliberately narrow the trustedProxies default as a breaking change, with updated docs, a release note and migration guidance to set ACTUAL_TRUSTED_PROXIES _(AI-written)_ No PR.
- **tssecurity:S8707 in actual** (packages/loot-core/src/server/migrate/cli.ts:77): The reported path traversal is unreachable: cli.ts calls yargs() without process.argv, so argv.db is always undefined and fs.unlinkSync never receives command-line input. Even with parsing fixed, deleting the database named by --db is what reset is for, so restricting the path would change what the CLI accepts. Options: (1) Delete packages/loot-core/src/server/migrate/cli.ts if maintainers confirm it is dead code (nothing found that runs it, and it cannot read its arguments) (2) Keep the CLI, pass hideBin(process.argv) to yargs, and in the same change make reset delete only files that pass an agreed check, such as being inside a chosen data directory or having a SQLite header (a header check would also refuse to reset a corrupt database) (3) Have a maintainer review the finding in SonarQube, given that no command-line input currently reaches the delete _(AI-written)_ No PR.
- **typescript:S1313 in actual** (packages/sync-server/src/load-config.ts:163): 192.168.0.0/16 is a standard private range used as a documented, overridable default for trustedProxies. Removing it would change default behaviour for reverse-proxy deployments, and moving or splitting the literal would only hide it from the rule, so this looks like a false positive. Options: (1) A maintainer reviews the hotspot in SonarQube and records that the private-range default is intentional and safe (2) Keep the current code and leave the issue open (3) If maintainers want no private ranges trusted by default, make that a deliberate breaking change with a release note, docs update and instructions to set ACTUAL_TRUSTED_PROXIES _(AI-written)_ No PR.
- **typescript:S1313 in actual** (packages/sync-server/src/load-config.ts:164): The flagged literal 'fc00::/7' is the IPv6 unique-local (private) range, listed deliberately in the trustedProxies default alongside 10.0.0.0/8, 172.16.0.0/12 and 192.168.0.0/16. Dropping it or changing the default would change user-facing behaviour. Building the string from parts would only hide it from the scanner. Options: (1) Mark the SonarQube issue as a false positive or accepted in SonarQube, since it is a documented private-range default. (2) Accept restructuring that keeps the default values identical, for example deriving the defaults from a shared constants module, if the team wants the literal out of this file. _(AI-written)_ No PR.

</details>

<details>
<summary>Docs and code that disagree (5)</summary>

- The docs say Node >=22 (`AGENTS.md:556`). The code needs >=22.18.0 (`package.json:130`). _(AI-written)_
- The docs say ACTUAL_DATA_DIR default is /data if it exists, else / (`packages/docs/docs/config/index.md:25`). The code does "default: process.env.NODE_ENV === 'test' ? projectRoot : def…" (`packages/sync-server/src/load-config.ts:100`). _(AI-written)_
- The docs say trustedAuthProxies default is trustedProxies (`packages/docs/docs/config/index.md:116`). The code does "default: []," (`packages/sync-server/src/load-config.ts:172`). _(AI-written)_
- The docs say pull request must include is before and after screenshot, or a video, in the Proof section (`packages/docs/docs/contributing/index.md:106`). The code does "NOTHING_TO_SHOW.test(proof);" (`packages/ci-actions/src/pr-description/check.mjs:140`). _(AI-written)_
- The docs link to `packages/sync-server/src/load-config.js` (`packages/docs/docs/config/index.md:8`). The code has no such file; it has `packages/sync-server/src/load-config.ts` instead.

</details>

<details>
<summary>All fix jobs (100)</summary>

| Repo | Rule and message | Rounds | Gate | Result | PR |
|---|---|---|---|---|---|
| actual | typescript:S3516: Refactor this function to not always return the same value. | 1 | TIMEOUT | gate never answered | [PR #36](https://github.com/antonyjoseph2111/actual/pull/36) |
| actual | typescript:S5689: This framework implicitly discloses version information by de… | 1 | TIMEOUT | gate never answered | [PR #37](https://github.com/antonyjoseph2111/actual/pull/37) |
| actual | typescript:S3699: Remove this use of the output from "_onTitleUpdate"; "_onTitl… | 1 | TIMEOUT | gate never answered | [PR #38](https://github.com/antonyjoseph2111/actual/pull/38) |
| actual | tssecurity:S5145: Log Injection via unsanitized user input | 1 | — | needs human | — |
| actual | typescript:S2201: Consider using "forEach" instead of "map" as its return value… | 1 | TIMEOUT | gate never answered | [PR #39](https://github.com/antonyjoseph2111/actual/pull/39) |
| actual | typescript:S7727: Do not pass function `fn` directly to `.reduce(…)`. | 1 | TIMEOUT | gate never answered | [PR #40](https://github.com/antonyjoseph2111/actual/pull/40) |
| actual | typescript:S5148: Make sure not using "noopener" is safe here. | 1 | TIMEOUT | gate never answered | [PR #41](https://github.com/antonyjoseph2111/actual/pull/41) |
| actual | typescript:S6544: Promise-returning function provided to variable where a void … | 1 | TIMEOUT | gate never answered | [PR #42](https://github.com/antonyjoseph2111/actual/pull/42) |
| actual | typescript:S6671: Expected the Promise rejection reason to be an Error. | 1 | TIMEOUT | gate never answered | [PR #43](https://github.com/antonyjoseph2111/actual/pull/43) |
| actual | typescript:S5689: This framework implicitly discloses version information by de… | 1 | TIMEOUT | gate never answered | [PR #44](https://github.com/antonyjoseph2111/actual/pull/44) |
| actual | typescript:S6848: Avoid non-native interactive elements. If using native HTML i… | 1 | TIMEOUT | gate never answered | [PR #45](https://github.com/antonyjoseph2111/actual/pull/45) |
| actual | typescript:S6959: Add an initial value to this "reduce()" call. | 1 | TIMEOUT | gate never answered | [PR #46](https://github.com/antonyjoseph2111/actual/pull/46) |
| actual | tssecurity:S5145: Log Injection via unsanitized user input | 1 | TIMEOUT | gate never answered | [PR #47](https://github.com/antonyjoseph2111/actual/pull/47) |
| actual | typescript:S2137: Do not use "Error" to declare a function - use another name. | 1 | TIMEOUT | gate never answered | [PR #48](https://github.com/antonyjoseph2111/actual/pull/48) |
| actual | typescript:S7737: Do not use an object literal as default. | 1 | TIMEOUT | gate never answered | [PR #49](https://github.com/antonyjoseph2111/actual/pull/49) |
| actual | typescript:S1313: Make sure using a hardcoded IP address 172.16.0.0/12 is safe … | 1 | — | needs human | — |
| actual | typescript:S2201: Consider using "forEach" instead of "map" as its return value… | 1 | TIMEOUT | gate never answered | [PR #50](https://github.com/antonyjoseph2111/actual/pull/50) |
| actual | typescript:S3516: Refactor this function to not always return the same value. | 1 | OK | ready to review | [PR #51](https://github.com/antonyjoseph2111/actual/pull/51) |
| actual | typescript:S2871: Provide a compare function that depends on "String.localeComp… | 1 | OK | ready to review | [PR #52](https://github.com/antonyjoseph2111/actual/pull/52) |
| actual | tssecurity:S8707: Path Traversal via faulty LLM-supplied CLI arguments | 1 | — | needs human | — |
| actual | typescript:S8786: Simplify this regular expression to reduce its runtime, as it… | 1 | OK | ready to review | [PR #53](https://github.com/antonyjoseph2111/actual/pull/53) |
| actual | typescript:S7773: Prefer `Number.parseInt` over `parseInt`. | 1 | OK | ready to review | [PR #54](https://github.com/antonyjoseph2111/actual/pull/54) |
| actual | typescript:S6544: Promise-returning function provided to variable where a void … | 1 | OK | ready to review | [PR #55](https://github.com/antonyjoseph2111/actual/pull/55) |
| actual | typescript:S5689: This framework implicitly discloses version information by de… | 1 | OK | ready to review | [PR #56](https://github.com/antonyjoseph2111/actual/pull/56) |
| actual | typescript:S6848: Avoid non-native interactive elements. If using native HTML i… | 1 | OK | ready to review | [PR #57](https://github.com/antonyjoseph2111/actual/pull/57) |
| actual | typescript:S3516: Refactor this function to not always return the same value. | 1 | OK | ready to review | [PR #58](https://github.com/antonyjoseph2111/actual/pull/58) |
| actual | typescript:S5689: This framework implicitly discloses version information by de… | 1 | OK | ready to review | [PR #59](https://github.com/antonyjoseph2111/actual/pull/59) |
| actual | typescript:S6544: Promise-returning function provided to variable where a void … | 1 | OK | ready to review | [PR #60](https://github.com/antonyjoseph2111/actual/pull/60) |
| actual | typescript:S6959: Add an initial value to this "reduce()" call. | 1 | OK | ready to review | [PR #61](https://github.com/antonyjoseph2111/actual/pull/61) |
| actual | typescript:S6671: Expected the Promise rejection reason to be an Error. | 1 | OK | ready to review | [PR #62](https://github.com/antonyjoseph2111/actual/pull/62) |
| actual | typescript:S5689: This framework implicitly discloses version information by de… | 1 | OK | ready to review | [PR #63](https://github.com/antonyjoseph2111/actual/pull/63) |
| actual | typescript:S2137: Do not use "Date" to declare a parameter - use another name. | 1 | OK | ready to review | [PR #64](https://github.com/antonyjoseph2111/actual/pull/64) |
| actual | typescript:S1313: Make sure using a hardcoded IP address 192.168.0.0/16 is safe… | 1 | — | needs human | — |
| actual | typescript:S7727: Do not pass function `contributionFromMeta` directly to `.map… | 1 | OK | ready to review | [PR #65](https://github.com/antonyjoseph2111/actual/pull/65) |
| actual | typescript:S7737: Do not use an object literal as default for parameter `option… | 1 | OK | ready to review | [PR #66](https://github.com/antonyjoseph2111/actual/pull/66) |
| actual | typescript:S2871: Provide a compare function to avoid sorting elements alphabet… | 1 | OK | ready to review | [PR #67](https://github.com/antonyjoseph2111/actual/pull/67) |
| actual | typescript:S8786: Simplify this regular expression to reduce its runtime, as it… | 1 | OK | ready to review | [PR #68](https://github.com/antonyjoseph2111/actual/pull/68) |
| actual | typescript:S7773: Prefer `Number.parseInt` over `parseInt`. | 1 | OK | ready to review | [PR #69](https://github.com/antonyjoseph2111/actual/pull/69) |
| actual | typescript:S6544: Promise-returning function provided to variable where a void … | 1 | OK | ready to review | [PR #70](https://github.com/antonyjoseph2111/actual/pull/70) |
| actual | typescript:S5689: This framework implicitly discloses version information by de… | 1 | OK | ready to review | [PR #71](https://github.com/antonyjoseph2111/actual/pull/71) |
| actual | typescript:S6671: Expected the Promise rejection reason to be an Error. | 1 | — | failed | — |
| actual | typescript:S1313: Make sure using a hardcoded IP address fc00::/7 is safe here. | 1 | — | needs human | — |
| actual | typescript:S7727: Do not pass function `incomeStreamFromMeta` directly to `.map… | 1 | OK | ready to review | [PR #72](https://github.com/antonyjoseph2111/actual/pull/72) |
| actual | typescript:S6959: Add an initial value to this "reduce()" call. | 1 | — | failed | — |
| actual | typescript:S2871: Provide a compare function to avoid sorting elements alphabet… | 1 | — | failed | — |
| actual | typescript:S8786: Simplify this regular expression to reduce its runtime, as it… | 1 | — | failed | — |
| actual | typescript:S7773: Prefer `Number.parseInt` over `parseInt`. | 1 | — | failed | — |
| actual | typescript:S6671: Expected the Promise rejection reason to be an Error. | 1 | — | failed | — |
| actual | typescript:S5689: This framework implicitly discloses version information by de… | 1 | — | failed | — |
| actual | typescript:S6544: Promise-returning function provided to variable where a void … | 1 | — | failed | — |
| actual | typescript:S5689: This framework implicitly discloses version information by de… | 1 | — | failed | — |
| actual | typescript:S6671: Expected the Promise rejection reason to be an Error. | 1 | — | failed | — |
| actual | typescript:S6544: Expected non-Promise value in a boolean conditional. | 1 | — | failed | — |
| actual | typescript:S6959: Add an initial value to this "reduce()" call. | 1 | — | failed | — |
| actual | typescript:S5689: This framework implicitly discloses version information by de… | 1 | — | failed | — |
| actual | typescript:S7727: Do not pass function `lumpSumFromMeta` directly to `.map(…)`. | 1 | — | failed | — |
| actual | typescript:S1313: Make sure using a hardcoded IP address 64:ff9b::/96 is safe h… | 1 | — | failed | — |
| actual | typescript:S2871: Provide a compare function to avoid sorting elements alphabet… | 1 | — | failed | — |
| actual | typescript:S6671: Expected the Promise rejection reason to be an Error. | 1 | — | failed | — |
| actual | typescript:S7773: Prefer `Number.parseInt` over `parseInt`. | 1 | — | failed | — |
| actual | typescript:S6544: Expected non-Promise value in a boolean conditional. | 1 | — | failed | — |
| actual | typescript:S8786: Simplify this regular expression to reduce its runtime, as it… | 1 | — | failed | — |
| actual | typescript:S5689: This framework implicitly discloses version information by de… | 1 | — | failed | — |
| actual | typescript:S7727: Do not pass function `taxBandFromMeta` directly to `.map(…)`. | 1 | — | failed | — |
| actual | typescript:S2871: Provide a compare function that depends on "String.localeComp… | 1 | — | failed | — |
| actual | typescript:S8786: Simplify this regular expression to reduce its runtime, as it… | 1 | — | failed | — |
| actual | typescript:S6671: Expected the Promise rejection reason to be an Error. | 1 | — | failed | — |
| actual | typescript:S7773: Prefer `Number.parseInt` over `parseInt`. | 1 | — | failed | — |
| actual | typescript:S6544: Expected non-Promise value in a boolean conditional. | 1 | — | failed | — |
| actual | typescript:S5689: This framework implicitly discloses version information by de… | 1 | — | failed | — |
| actual | typescript:S2871: Provide a compare function that depends on "String.localeComp… | 1 | — | failed | — |
| actual | typescript:S6671: Expected the Promise rejection reason to be an Error. | 1 | — | failed | — |
| actual | typescript:S7773: Prefer `Number.isNaN` over `isNaN`. | 1 | — | failed | — |
| actual | typescript:S8786: Simplify this regular expression to reduce its runtime, as it… | 1 | — | failed | — |
| actual | typescript:S6544: Expected non-Promise value in a boolean conditional. | 1 | — | failed | — |
| actual | typescript:S6671: Expected the Promise rejection reason to be an Error. | 1 | — | failed | — |
| actual | typescript:S6544: Expected non-Promise value in a boolean conditional. | 1 | — | failed | — |
| actual | typescript:S8786: Simplify this regular expression to reduce its runtime, as it… | 1 | — | failed | — |
| actual | typescript:S2871: Provide a compare function that depends on "String.localeComp… | 1 | — | failed | — |
| actual | typescript:S7773: Prefer `Number.parseInt` over `parseInt`. | 1 | — | failed | — |
| actual | AaKSzp0JdFLeNZfjCzGC | — | — | not finished (held: spend budget reached: 80/80 tirion runs tonight (2026-12-21… | — |
| actual | AaKSzpwLdFLeNZfjCzE6 | — | — | not finished (held: spend budget reached: 80/80 tirion runs tonight (2026-12-21… | — |
| actual | AaKSzpZEdFLeNZfjCzBp | — | — | not finished (held: spend budget reached: 80/80 tirion runs tonight (2026-12-21… | — |
| actual | AaKSzp3EdFLeNZfjCzGQ | — | — | not finished (held: spend budget reached: 80/80 tirion runs tonight (2026-12-21… | — |
| actual | AaKSzpuhdFLeNZfjCzEY | — | — | not finished (held: spend budget reached: 80/80 tirion runs tonight (2026-12-21… | — |
| actual | AaKSzpZEdFLeNZfjCzBq | — | — | not finished (held: spend budget reached: 80/80 tirion runs tonight (2026-12-21… | — |
| actual | AaKSzp1KdFLeNZfjCzGG | — | — | not finished (held: spend budget reached: 80/80 tirion runs tonight (2026-12-21… | — |
| actual | AaKSzpwDdFLeNZfjCzE0 | — | — | not finished (held: spend budget reached: 80/80 tirion runs tonight (2026-12-21… | — |
| actual | AaKSzpbMdFLeNZfjCzBv | — | — | not finished (held: spend budget reached: 80/80 tirion runs tonight (2026-12-21… | — |
| actual | AaKSzp2PdFLeNZfjCzGL | — | — | not finished (held: spend budget reached: 80/80 tirion runs tonight (2026-12-21… | — |
| actual | AaKSzpuhdFLeNZfjCzEZ | — | — | not finished (held: spend budget reached: 80/80 tirion runs tonight (2026-12-21… | — |
| actual | AaKSzpaUdFLeNZfjCzBr | — | — | not finished (held: spend budget reached: 80/80 tirion runs tonight (2026-12-21… | — |
| actual | AaKSzp1MdFLeNZfjCzGH | — | — | not finished (held: spend budget reached: 80/80 tirion runs tonight (2026-12-21… | — |
| actual | AaKSzpxadFLeNZfjCzFk | — | — | not finished (held: spend budget reached: 80/80 tirion runs tonight (2026-12-21… | — |
| actual | AaKSzpaUdFLeNZfjCzBs | — | — | not finished (held: spend budget reached: 80/80 tirion runs tonight (2026-12-21… | — |
| actual | AaKSzpzydFLeNZfjCzF9 | — | — | not finished (held: spend budget reached: 80/80 tirion runs tonight (2026-12-21… | — |
| actual | AaKSzpaUdFLeNZfjCzBt | — | — | not finished (held: spend budget reached: 80/80 tirion runs tonight (2026-12-21… | — |
| actual | AaKSzprjdFLeNZfjCzD- | — | — | not finished (held: spend budget reached: 80/80 tirion runs tonight (2026-12-21… | — |
| actual | AaKSzpzydFLeNZfjCzF- | — | — | not finished (held: spend budget reached: 80/80 tirion runs tonight (2026-12-21… | — |
| actual | AaKSzpdAdFLeNZfjCzB2 | — | — | not finished (held: spend budget reached: 80/80 tirion runs tonight (2026-12-21… | — |

</details>

<details>
<summary>Map and verification</summary>

- Claims checked: 205 (178 verified, 27 unverified)
- Contradictions: 3
- Dead links in docs: 1
- Earlier claims proved wrong: 0
- Unverified `AGENTS.md:20` (yarn typecheck · must run = before committing): the verifier was unsure _(AI-written)_
- Unverified `AGENTS.md:43` (yarn test · runs once and exits by default = vitest --run): the verifier's citation is invalid: no such file: /home/nate/nightshift/data/repos/actual/node_modules/vitest/dist/chunks/cli-api.Bx28WXzL.js _(AI-written)_
- Unverified `AGENTS.md:52` (lage · continues on error = --continue): the verifier's citation is invalid: no such file: /home/nate/nightshift/data/repos/actual/node_modules/lage/dist/lage.js _(AI-written)_
- Unverified `AGENTS.md:240` (vitest · globals available = describe, it, expect, beforeEach): the verifier's citation is invalid: no such file: /home/nate/nightshift/data/repos/actual/node_modules/vitest/dist/chunks/defaults.B1FCaFfh.js _(AI-written)_
- Unverified `AGENTS.md:446` (packages/component-library/src/icons/ · editable = false): the quote is not on AGENTS.md:446 _(AI-written)_
- Unverified `AGENTS.md:556` (node · version = >=22): package.json says >=22.18.0 _(AI-written)_
- Unverified `packages/docs/docs/contributing/index.md:74` (yarn typecheck · must run = before committing): the verifier was unsure _(AI-written)_
- Unverified `packages/docs/docs/contributing/index.md:106` (pull request · must include = before and after screenshot, or a video, in the Proof section): the verifier disproved it at packages/ci-actions/src/pr-description/check.mjs:140 _(AI-written)_
- Unverified `packages/docs/docs/contributing/index.md:108` (pull request · draft closure = closed after two weeks without activity): the verifier was unsure _(AI-written)_
- Unverified `packages/docs/docs/contributing/index.md:111` (generate:release-notes is a script): the quote is not on packages/docs/docs/contributing/index.md:111 _(AI-written)_
- Unverified `packages/docs/docs/contributing/index.md:122` (release note · length = ideally one sentence): the verifier was unsure _(AI-written)_
- Unverified `packages/docs/docs/config/index.md:5` (server settings · precedence = environment variable overrides config.json): the verifier's citation is invalid: no such file: /home/nate/nightshift/data/repos/actual/node_modules/convict/src/main.js _(AI-written)_
- Unverified `packages/docs/docs/config/index.md:25` (ACTUAL_DATA_DIR · default = /data if it exists, else /): the verifier disproved it at packages/sync-server/src/load-config.ts:23 _(AI-written)_
- Unverified `packages/docs/docs/config/index.md:70` (port · default = 5006): the quote is not on packages/docs/docs/config/index.md:70 _(AI-written)_
- Unverified `packages/docs/docs/config/index.md:70` (port · environment variable = ACTUAL_PORT): the quote is not on packages/docs/docs/config/index.md:70 _(AI-written)_
- Unverified `packages/docs/docs/config/index.md:116` (trustedAuthProxies · default = trustedProxies): the verifier disproved it at packages/sync-server/src/load-config.ts:172 _(AI-written)_
- Unverified `packages/docs/docs/config/index.md:94` (webRoot · must contain = index.html): the verifier's citation is invalid: packages/sync-server/app.ts has no line 183 _(AI-written)_
- Unverified `packages/docs/docs/config/index.md:130` (ACTUAL_SIMPLEFIN_ALLOWED_NETWORKS · recommended = single bridge IP over subnet): the verifier was unsure _(AI-written)_
- Unverified `packages/loot-core/src/server/aql/compiler.ts:1190` (compileQuery · internal table filters = applied only when rawMode is false): the verifier disproved it at packages/loot-core/src/server/aql/compiler.ts:868 _(AI-written)_
- Unverified `packages/loot-core/src/server/budget/actions.ts:631` (holdForNextMonth · precondition = buffers only when to-budget is greater than 0; otherwise returns false): the quote is not on packages/loot-core/src/server/budget/actions.ts:631 _(AI-written)_
- Unverified `packages/loot-core/src/server/budget/actions.ts:238` (copyPreviousMonth · skip rule = hidden or group-hidden budgets are not copied): the quote is not on packages/loot-core/src/server/budget/actions.ts:238 _(AI-written)_
- Unverified `packages/loot-core/src/server/budget/actions.ts:97` (getBudgetData · filter = excludes tombstoned categories): the quote is not on packages/loot-core/src/server/budget/actions.ts:97 _(AI-written)_
- Unverified `packages/loot-core/src/server/schedules/app.ts:221` (getNextDateFrom · uses = getNextDateAfter result only when it comes before getNextDate result): the verifier disproved it at packages/loot-core/src/server/schedules/app.ts:224 _(AI-written)_
- Unverified `packages/loot-core/src/server/schedules/app.ts:834` (advanceSchedulesService · sends = 'schedules-offline' when a post failed): the verifier disproved it at packages/loot-core/src/server/schedules/app.ts:772 _(AI-written)_
- Unverified `packages/loot-core/src/server/schedules/app.ts:848` (advanceSchedulesService · throws = AggregateError 'Failed to advance schedules' when any advancement error occurred): the verifier disproved it at packages/loot-core/src/server/schedules/app.ts:819 _(AI-written)_
- Unverified `packages/sync-server/src/app-sync.ts:492` (/download-user-file · path containment = 403 'Access denied' unless path starts with resolve(config.get('userFiles'))): the quote is not on packages/sync-server/src/app-sync.ts:492 _(AI-written)_
- Unverified `packages/sync-server/src/app-sync.ts:620` (/delete-user-file · deletion = soft delete (deleted=true), revokes API keys without budget access and resets secrets in one transaction): the quote is not on packages/sync-server/src/app-sync.ts:620 _(AI-written)_

</details>

<details>
<summary>Timeline (2)</summary>

- 05:44–11:51: checked SonarQube for actual 4 times: 372 open issues at the last check, picked 100 in total.
- 12:00: used up tonight's budget of 80 Tirion runs; 20 fix jobs had to wait.

</details>

<details>
<summary>Run facts</summary>

- Night: 2026-12-21 (a night runs from 12:00 UTC to 12:00 UTC and is named after the day it starts)
- Start: 2026-12-22 05:44
- End: 2026-12-22 13:44, signed off cleanly
- Duration: 8h 00m
- Tirion runs used: 80 of 80
- Fallback runs used: 0 of 10
- Models: claude-plan/claude-sonnet-5-5, claude-plan/claude-haiku-5-5
- Omega durable run: `durable_run_66a0047f-0c7f-47c7-a208-aae48b549fcd` (succeeded)
- Restarts recovered: 0
- Run log: 1146 lines read, 0 unreadable

</details>

Every fact here comes from `run-log.jsonl` by plain code, except what a human did, which comes from `human-actions.jsonl`. Only text marked (AI-written) comes from a model.
