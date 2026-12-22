# Onboarding: your first hour

This guide was checked by an AI and by plain code, not by a person; every line cites the file and line it comes from.

- 205 claims checked
- 178 verified
- 27 not verified
- 3 contradictions between docs and code

## 1. Run it

- **Package manager:** Yarn ^4.9.1 (`AGENTS.md:557`)
- **Runtime:** Node >=22.18.0 (`package.json:130`). Docs and code differ: the docs say >=22 (`AGENTS.md:556`)
- **Where to run commands:** yarn commands must run from the root directory (`AGENTS.md:41`)
- **Start:** `start` (`AGENTS.md:30`), `start:server-dev` (`AGENTS.md:33`), `start:desktop` (`AGENTS.md:36`), `start:docs` (`AGENTS.md:188`), `start` in @actual-app/sync-server (`AGENTS.md:144`)
- **Test:** `test` (`AGENTS.md:27`, `packages/docs/docs/contributing/index.md:76`), `test:debug` (`AGENTS.md:61`)
- **Typecheck:** `typecheck` (`AGENTS.md:21`, `packages/docs/docs/contributing/index.md:74`)
- **Lint:** `lint:fix` (`AGENTS.md:24`, `packages/docs/docs/contributing/index.md:75`)

## 2. Before you commit

- eslint-plugin-actual · rule: no-untranslated-strings enforces i18n usage (`AGENTS.md:170`)
- new files · must be: type-strict without @ts-strict-ignore (`AGENTS.md:249`)
- release notes · valid categories: Features, Enhancements, Bugfixes, Maintenance (`packages/docs/docs/contributing/index.md:133`)
- release note · authors key: array of GitHub usernames of the people who contributed to the PR (`packages/docs/docs/contributing/index.md:140`)

## 3. Docs vs code (4)

Places where a doc and the code say different things. A doc may be out of date, or the code may not do what its author meant: nobody has decided which. Treat each as a question to ask, not as a verdict.

- Docs say: trustedAuthProxies default is trustedProxies (`packages/docs/docs/config/index.md:116`) / Code says: trustedAuthProxies default is [] (empty list) (`packages/sync-server/src/load-config.ts:172`)  
  _Found by the Mapper, checked by its verifier, not by a person._
- Docs say: ACTUAL_DATA_DIR default is /data if it exists, else / (`packages/docs/docs/config/index.md:25`) / Code says: ACTUAL_DATA_DIR default is projectRoot when NODE_ENV=test, else defaultDataDir (`packages/sync-server/src/load-config.ts:100`)  
  _Found by the Mapper, checked by its verifier, not by a person._
- Docs say: Node >=22 (`AGENTS.md:556`) / Code says: Node >=22.18.0 (`package.json:130`)  
  _Found by the Mapper, checked by its verifier, not by a person._
- Docs say: it links to `packages/sync-server/src/load-config.js` (`packages/docs/docs/config/index.md:8`) / Code says: no such file; it has `packages/sync-server/src/load-config.ts` instead  
  _Found by plain code that checks links, not by a person._

## 4. Config cheat sheet

| Setting | Default | Env var | Cite |
| --- | --- | --- | --- |
| ACTUAL_DATA_DIR | projectRoot when NODE_ENV=test, else defaultDataDir | ACTUAL_DATA_DIR | `packages/sync-server/src/load-config.ts:100` |
| ACTUAL_SIMPLEFIN_ALLOWED_NETWORKS | docs: blocked / code: [] (empty list) | ACTUAL_SIMPLEFIN_ALLOWED_NETWORKS | `packages/docs/docs/config/index.md:120`, `packages/sync-server/src/load-config.ts:154` |
| ACTUAL_UPLOAD_FILE_SIZE_LIMIT_MB | 20 | ACTUAL_UPLOAD_FILE_SIZE_LIMIT_MB | `packages/docs/docs/config/index.md:54`, `packages/sync-server/src/load-config.ts:214` |
| ACTUAL_UPLOAD_FILE_SYNC_SIZE_LIMIT_MB | 20 | ACTUAL_UPLOAD_FILE_SYNC_SIZE_LIMIT_MB | `packages/docs/docs/config/index.md:42`, `packages/sync-server/src/load-config.ts:200` |
| ACTUAL_UPLOAD_SYNC_ENCRYPTED_FILE_SYNC_SIZE_LIMIT_MB | 50 | ACTUAL_UPLOAD_SYNC_ENCRYPTED_FILE_SYNC_SIZE_LIMIT_MB | `packages/docs/docs/config/index.md:48`, `packages/sync-server/src/load-config.ts:207` |
| allowedLoginMethods | password, header, openid | – | `packages/docs/docs/config/index.md:106`, `packages/sync-server/src/load-config.ts:148` |
| corsProxy.enabled | false | – | `packages/sync-server/src/load-config.ts:319` |
| hostname | :: | ACTUAL_HOSTNAME | `packages/docs/docs/config/index.md:76`, `packages/sync-server/src/load-config.ts:112`, `packages/sync-server/src/load-config.ts:113` |
| https.key | – | ACTUAL_HTTPS_KEY | `packages/docs/docs/config/index.md:60`, `packages/sync-server/src/load-config.ts:183` |
| loginMethod | password | ACTUAL_LOGIN_METHOD | `packages/docs/docs/config/index.md:100`, `packages/docs/docs/config/index.md:98`, `packages/sync-server/src/load-config.ts:142`, `packages/sync-server/src/load-config.ts:143` |
| port | 5006 | ACTUAL_PORT | `packages/sync-server/src/load-config.ts:106`, `packages/sync-server/src/load-config.ts:107` |
| token_expiration | never | – | `packages/sync-server/src/load-config.ts:285` |
| trustedAuthProxies | [] (empty list) | – | `packages/sync-server/src/load-config.ts:172` |
| trustedProxies | 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, fc00::/7, ::1/128 | – | `packages/docs/docs/config/index.md:112`, `packages/sync-server/src/load-config.ts:160` |
| userCreationMode | manual | – | `packages/sync-server/src/load-config.ts:299` |
| userFiles | docs: /data/user-files when /data exists / code: defaultDataDir/user-files; projectRoot/test-user-files when NODE_ENV=test | – | `packages/docs/docs/config/index.md:86`, `packages/sync-server/src/load-config.ts:130` |
| webRoot | docs: @actual-app/web package files / code: @actual-app/web build directory | – | `packages/docs/docs/config/index.md:92`, `packages/sync-server/src/load-config.ts:136` |

## 5. Surprises, by area

Open a file's block to read what was checked about it.

<details>
<summary><code>AGENTS.md</code> (1)</summary>

- script `vrt` in @actual-app/web (`AGENTS.md:107`)

</details>

<details>
<summary><code>packages/docs/docs/config/index.md</code> (7)</summary>

- _FILE-suffixed environment variables · precedence: _FILE-suffixed environment variable overrides regular environment variable (`packages/docs/docs/config/index.md:18`)
- config.json · lookup directory: directory of the sync-server package.json (`packages/docs/docs/config/index.md:5`)
- environment variables · map 1:1 to config.json keys: false (`packages/docs/docs/config/index.md:8`)
- ACTUAL_CONFIG_PATH · allowed in config.json: false (`packages/docs/docs/config/index.md:36`)
- header login method · reads header: x-actual-password (`packages/docs/docs/config/index.md:101`)
- ACTUAL_OPENID_CLIENT_SECRET_FILE | ACTUAL_GITHUB_TOKEN_FILE · sets secret path: file path to secret value (`packages/docs/docs/config/index.md:18`)
- link-local, multicast and reserved addresses · blocked even if allowed: true (`packages/docs/docs/config/index.md:130`)

</details>

<details>
<summary><code>packages/loot-core/src/server/api.ts</code> (21)</summary>

- IMPORT_MODE · initial value: false (`packages/loot-core/src/server/api.ts:65`)
- withMutation · must: API never enables undo (`packages/loot-core/src/server/api.ts:67`)
- withMutation · undoDisabled: true (`packages/loot-core/src/server/api.ts:95`)
- getClock · expects.timestamp: clock with timestamp.toString() (`packages/loot-core/src/server/api.ts:77`)
- messages_crdt · expects.dataset: rows with timestamp > latestTimestamp (`packages/loot-core/src/server/api.ts:81`)
- withMutation · sync-event sent when: connection.getNumClients() > 1 (`packages/loot-core/src/server/api.ts:86`)
- validateMonth · format: YYYY-MM (`packages/loot-core/src/server/api.ts:103`)
- validateMonth · error: throws APIError on invalid format (`packages/loot-core/src/server/api.ts:104`)
- validateMonth · budget bounds check: skipped when IMPORT_MODE is true (`packages/loot-core/src/server/api.ts:107`)
- validateMonth · rejects: month outside budget bounds (`packages/loot-core/src/server/api.ts:111`)
- validateExpenseCategory · id: required (null rejected) (`packages/loot-core/src/server/api.ts:118`)
- checkFileOpen · expects.id: open budget id from prefs.getPrefs() (`packages/loot-core/src/server/api.ts:201`)
- checkFileOpen · error: throws APIError when no budget file is open (`packages/loot-core/src/server/api.ts:202`)
- api/batch-budget-start · batch: cannot start when already started (`packages/loot-core/src/server/api.ts:210`)
- api/schedule-update · unknown field: throws APIError (`packages/loot-core/src/server/api.ts:1440`)
- api/schedule-delete · wrapped with: withMutation (`packages/loot-core/src/server/api.ts:1460`)
- api/get-id-by-name · allowed types: payees, categories, schedules, accounts (`packages/loot-core/src/server/api.ts:1468`)
- api/get-id-by-name · type check: rejects types outside allowed list (`packages/loot-core/src/server/api.ts:1470`)
- api/get-id-by-name · not found: throws APIError (`packages/loot-core/src/server/api.ts:1480`)
- installAPI · exported: function (`packages/loot-core/src/server/api.ts:1490`)
- installAPI · precedence: handlers overrides serverHandlers (`packages/loot-core/src/server/api.ts:1491`)

</details>

<details>
<summary><code>packages/loot-core/src/server/aql/compiler.ts</code> (13)</summary>

- _uid · initial value: 0 (`packages/loot-core/src/server/aql/compiler.ts:6`)
- resetUid · resets: _uid to 0 (`packages/loot-core/src/server/aql/compiler.ts:7`)
- uid · returns: tableName plus the incremented _uid counter (`packages/loot-core/src/server/aql/compiler.ts:11`)
- dateToInt · format: dashes removed, then parseInt (`packages/loot-core/src/server/aql/compiler.ts:24`)
- addTombstone · filter: appends tombstone = 0 only when the schema table has a tombstone column (`packages/loot-core/src/server/aql/compiler.ts:27`)
- compileQuery · ORDER BY emitted: only when orderExpressions is non-empty (`packages/loot-core/src/server/aql/compiler.ts:1200`)
- compileQuery · CompileError: rethrown via getCompileError; other errors rethrown unchanged (`packages/loot-core/src/server/aql/compiler.ts:1210`)
- defaultConstructQuery · tombstone filter: skipped when queryState.withDead is true (`packages/loot-core/src/server/aql/compiler.ts:1240`)
- defaultConstructQuery · SELECT template: SELECT columns FROM table, then joins, where, group, order, limit, offset (`packages/loot-core/src/server/aql/compiler.ts:1250`)
- generateSQLWithState · exported: true (`packages/loot-core/src/server/aql/compiler.ts:1260`)
- getNormalisedString · expects.import: from '#shared/normalisation' (`packages/loot-core/src/server/aql/compiler.ts:1`)
- unescapeAqlString · expects.import: from '#shared/query' (`packages/loot-core/src/server/aql/compiler.ts:2`)
- QueryState · expects.import: type-only from '#shared/query' (`packages/loot-core/src/server/aql/compiler.ts:3`)

</details>

<details>
<summary><code>packages/loot-core/src/server/budget/actions.ts</code> (22)</summary>

- getBudgetTable · returns: reflect_budgets when budgetType is tracking, else zero_budgets (`packages/loot-core/src/server/budget/actions.ts:50`)
- isTrackingBudget · default: envelope (`packages/loot-core/src/server/budget/actions.ts:58`)
- dbMonth · format: YYYY-MM string converted to integer YYYYMM by removing the hyphen (`packages/loot-core/src/server/budget/actions.ts:63`)
- getBudget · default: 0 when no budget row exists (`packages/loot-core/src/server/budget/actions.ts:127`)
- setBudget · amount coercion: non-number amount becomes 0 before safeNumber (`packages/loot-core/src/server/budget/actions.ts:139`)
- calcBufferedAmount · bounds: buffered is clamped so it never goes below 0; amount limited to toBudget when positive (`packages/loot-core/src/server/budget/actions.ts:43`)
- getAllMonths · range: from startMonth to the latest created month, inclusive (`packages/loot-core/src/server/budget/actions.ts:110`)
- copyGroupPreviousMonth · skip rule: income categories are skipped unless tracking budget (`packages/loot-core/src/server/budget/actions.ts:288`)
- set3MonthAvg · maxMonths: 3 (`packages/loot-core/src/server/budget/actions.ts:370`)
- set3MonthAvg · sign: expense categories (is_income 0) are negated (`packages/loot-core/src/server/budget/actions.ts:375`)
- setNMonthAvg · sign: expense categories (is_income 0) are negated (`packages/loot-core/src/server/budget/actions.ts:453`)
- getCategoryAverage · empty result: 0 when no months qualify (`packages/loot-core/src/server/budget/actions.ts:475`)
- getCategoryAverage · rounding: sum divided by month count, rounded to integer (`packages/loot-core/src/server/budget/actions.ts:485`)
- getCategoryWeeklyAverage · rounding: not rounded; divided by window numWeeks (`packages/loot-core/src/server/budget/actions.ts:538`)
- getCategoryWeeklyAverage · empty result: 0 when the trimmed window is null (`packages/loot-core/src/server/budget/actions.ts:522`)
- getAverageMonths · ordering: returns months walking backwards from the start month, capped at maxMonths and at first activity month (`packages/loot-core/src/server/budget/actions.ts:567`)
- coverOverspending · early return: no-op when amountToCover is non-negative or leftoverFrom is at most 0 (`packages/loot-core/src/server/budget/actions.ts:669`)
- transferAvailable · bounds: amount clamped to between 0 and the to-budget leftover (`packages/loot-core/src/server/budget/actions.ts:714`)
- copyUntilYearEnd · scope: copies to months after month up to and including year end (`packages/loot-core/src/server/budget/actions.ts:816`)
- addMovementNotes · note format: appends '- Reassigned <amount> from <from> → <to> on <day>' lines to the month budget note (`packages/loot-core/src/server/budget/actions.ts:897`)
- resetIncomeCarryover · carryover: sets carryover to false for all income categories in the month (`packages/loot-core/src/server/budget/actions.ts:917`)
- setCategoryCarryover · scope: applies the flag to every created month from startMonth onward (`packages/loot-core/src/server/budget/actions.ts:839`)

</details>

<details>
<summary><code>packages/loot-core/src/server/schedules/app.ts</code> (20)</summary>

- updateActions · returns: null when nothing changed (`packages/loot-core/src/server/schedules/app.ts:145`)
- updateActions · amount source: getScheduledAmount(amountCond.value) (`packages/loot-core/src/server/schedules/app.ts:158`)
- updateActions · rewrites only: plain set amount actions (`packages/loot-core/src/server/schedules/app.ts:163`)
- getRuleForSchedule · throws: Error when id is null (`packages/loot-core/src/server/schedules/app.ts:180`)
- setNextDate · error code: RuleError 'schedule-rule-not-found' when no rule is found (`packages/loot-core/src/server/schedules/app.ts:246`)
- allowAutoPostingToRunAgainToday · clears: lastScheduleRun pref, only when postsTransaction is true (`packages/loot-core/src/server/schedules/app.ts:339`)
- createSchedule · throws: Error when no date condition (`packages/loot-core/src/server/schedules/app.ts:354`)
- createSchedule · throws: Error 'Date is required' when dateCond.value is null (`packages/loot-core/src/server/schedules/app.ts:357`)
- createSchedule · throws: Error when another schedule has the same name (`packages/loot-core/src/server/schedules/app.ts:369`)
- updateSchedule · throws: Error when schedule.rule is set (`packages/loot-core/src/server/schedules/app.ts:414`)
- updateSchedule · throws: Error when another schedule has the same name (`packages/loot-core/src/server/schedules/app.ts:423`)
- postTransactionForSchedule · reads day: currentDay() once, before the transaction is saved (`packages/loot-core/src/server/schedules/app.ts:610`)
- postTransactionForSchedule · advances: next date only when next_date is after postDay (`packages/loot-core/src/server/schedules/app.ts:629`)
- advanceSchedulesService · default: DEFAULT_UPCOMING_SCHEDULE_DAYS when custom_upcoming_length and preference are unset (`packages/loot-core/src/server/schedules/app.ts:723`)
- advanceSchedulesAfterSync · saves: lastScheduleRun only when syncSuccess is true (`packages/loot-core/src/server/schedules/app.ts:902`)
- sync listener · ignores events: while advancingAfterSync is true (`packages/loot-core/src/server/schedules/app.ts:910`)
- sync listener · skips: when db.getDatabase() is null (`packages/loot-core/src/server/schedules/app.ts:918`)
- sync listener · runs: only when lastScheduleRun pref differs from currentDay() (`packages/loot-core/src/server/schedules/app.ts:923`)
- app.method · registers: schedule/create wrapped with mutator and undoable (`packages/loot-core/src/server/schedules/app.ts:867`)
- app.method · runs: schedule/force-run-service calls advanceSchedulesService(true) (`packages/loot-core/src/server/schedules/app.ts:878`)

</details>

<details>
<summary><code>packages/sync-server/src/load-config.ts</code> (9)</summary>

- ACTUAL_CONFIG_PATH · precedence: ACTUAL_CONFIG_PATH overrides config.json (`packages/sync-server/src/load-config.ts:327`)
- config.json · lookup directory: projectRoot, then defaultDataDir (`packages/sync-server/src/load-config.ts:333`)
- config.json · lookup directory: defaultDataDir fallback when projectRoot has no config.json (`packages/sync-server/src/load-config.ts:336`)
- _FILE-suffixed environment variables · precedence: _FILE-suffixed environment variables overrides config.json and plain environment variables (`packages/sync-server/src/load-config.ts:347`)
- ACTUAL_OPENID_CLIENT_SECRET_FILE · sets secret path: openId.client_secret (`packages/sync-server/src/load-config.ts:350`)
- ACTUAL_GITHUB_TOKEN_FILE · sets secret path: github.token (`packages/sync-server/src/load-config.ts:351`)
- configSchema · validation: allowed: strict; unknown keys rejected (`packages/sync-server/src/load-config.ts:359`)
- ACTUAL_DATA_DIR · default fallback: /data if it exists, else projectRoot (`packages/sync-server/src/load-config.ts:21`)
- ACTUAL_SIMPLEFIN_ALLOWED_NETWORKS · format check: parseAllowedNetwork applied to each entry (`packages/sync-server/src/load-config.ts:70`)

</details>

<details>
<summary><code>packages/sync-server/src/app-sync.ts</code> (22)</summary>

- packages/sync-server/src/app-sync.ts · exports: handlers is the express app (`packages/sync-server/src/app-sync.ts:82`)
- config · expects.upload.fileSizeSyncLimitMB: raw body limit in mb for application/actual-sync (`packages/sync-server/src/app-sync.ts:71`)
- config · expects.upload.fileSizeLimitMB: JSON body limit in mb (`packages/sync-server/src/app-sync.ts:80`)
- validateBudgetSession · expects.apiKey: session created for API-key requests on listed routes (`packages/sync-server/src/app-sync.ts:60`)
- app · api key routes: GET list-user-files, get-user-file-info, download-user-file and POST sync, user-get-key accept API keys (`packages/sync-server/src/app-sync.ts:50`)
- generateGroupId · uuid format: throws TypeError if generated uuid fails isValidGroupId (`packages/sync-server/src/app-sync.ts:90`)
- requireFileAccess · expects.countUserAccess: access granted when UserService.countUserAccess > 0 (`packages/sync-server/src/app-sync.ts:156`)
- POST /sync · since missing: 422 unprocessable-entity (`packages/sync-server/src/app-sync.ts:180`)
- POST /sync · missing file id: 400 file-not-found (`packages/sync-server/src/app-sync.ts:192`)
- POST /sync · file access failure: 403 with fileAccessError text (`packages/sync-server/src/app-sync.ts:210`)
- POST /sync · response: built with SyncResponseSchema (merkle JSON, messages) (`packages/sync-server/src/app-sync.ts:230`)
- /user-get-key · returns: {status:'ok', data:{id, salt, test}} (`packages/sync-server/src/app-sync.ts:260`)
- /reset-user-file · group reset: groupId cleared on file; group file unlink failure is logged, not thrown (`packages/sync-server/src/app-sync.ts:320`)
- /upload-user-file · fileId: x-actual-file-id must be a string and pass isValidFileId (`packages/sync-server/src/app-sync.ts:350`)
- /upload-user-file · write failure: 500 {status:'error'} when atomicWriteFile fails (`packages/sync-server/src/app-sync.ts:410`)
- /upload-user-file · new file: new groupId generated and owner set to res.locals.user_id (`packages/sync-server/src/app-sync.ts:420`)
- /upload-user-file · missing owner: throws Error 'User ID is required for file creation' (`packages/sync-server/src/app-sync.ts:430`)
- /upload-user-file · sync state reset: new groupId generated when existing file has no groupId (`packages/sync-server/src/app-sync.ts:440`)
- /download-user-file · send: sendFile with dotfiles allowed and attachment Content-Disposition (`packages/sync-server/src/app-sync.ts:500`)
- /list-user-files · api key filter: rows limited to apiKeyFileIds when set (`packages/sync-server/src/app-sync.ts:530`)
- /get-user-file-info · fileId: read from x-actual-file-id header; missing file returns 400 reason file-not-found (`packages/sync-server/src/app-sync.ts:550`)
- /delete-user-file · fileId missing: 422 fileId-required (`packages/sync-server/src/app-sync.ts:600`)

</details>

**Also checked** (all that is known about these files):

- `packages/docs/docs/contributing/index.md`: upcoming-release-notes exists (`packages/docs/docs/contributing/index.md:122`)

## 6. Not verified (27)

These claims were **not** confirmed. They are listed so you know what was tried; do not rely on them. The reason is the verifier's.

<details>
<summary>Show the 27 claims that were not verified</summary>

- yarn typecheck · must run: before committing (`AGENTS.md:20`). Not verified: the verifier was unsure
- yarn test · runs once and exits by default: vitest --run (`AGENTS.md:43`). Not verified: the verifier's citation is invalid: no such file: node_modules/vitest/dist/chunks/cli-api.Bx28WXzL.js
- lage · continues on error: --continue (`AGENTS.md:52`). Not verified: the verifier's citation is invalid: no such file: node_modules/lage/dist/lage.js
- vitest · globals available: describe, it, expect, beforeEach (`AGENTS.md:240`). Not verified: the verifier's citation is invalid: no such file: node_modules/vitest/dist/chunks/defaults.B1FCaFfh.js
- packages/component-library/src/icons/ · editable: false (`AGENTS.md:446`). Not verified: the quote is not on AGENTS.md:446
- node · version: >=22 (`AGENTS.md:556`). Not verified: package.json says >=22.18.0
- yarn typecheck · must run: before committing (`packages/docs/docs/contributing/index.md:74`). Not verified: the verifier was unsure
- pull request · must include: before and after screenshot, or a video, in the Proof section (`packages/docs/docs/contributing/index.md:106`). Not verified: the verifier disproved it at packages/ci-actions/src/pr-description/check.mjs:140
- pull request · draft closure: closed after two weeks without activity (`packages/docs/docs/contributing/index.md:108`). Not verified: the verifier was unsure
- script `generate:release-notes` (`packages/docs/docs/contributing/index.md:111`). Not verified: the quote is not on packages/docs/docs/contributing/index.md:111
- release note · length: ideally one sentence (`packages/docs/docs/contributing/index.md:122`). Not verified: the verifier was unsure
- server settings · precedence: environment variable overrides config.json (`packages/docs/docs/config/index.md:5`). Not verified: the verifier's citation is invalid: no such file: node_modules/convict/src/main.js
- ACTUAL_DATA_DIR · default: /data if it exists, else / (`packages/docs/docs/config/index.md:25`). Not verified: the verifier disproved it at packages/sync-server/src/load-config.ts:23
- port · default: 5006 (`packages/docs/docs/config/index.md:70`). Not verified: the quote is not on packages/docs/docs/config/index.md:70
- port · environment variable: ACTUAL_PORT (`packages/docs/docs/config/index.md:70`). Not verified: the quote is not on packages/docs/docs/config/index.md:70
- trustedAuthProxies · default: trustedProxies (`packages/docs/docs/config/index.md:116`). Not verified: the verifier disproved it at packages/sync-server/src/load-config.ts:172
- webRoot · must contain: index.html (`packages/docs/docs/config/index.md:94`). Not verified: the verifier's citation is invalid: packages/sync-server/app.ts has no line 183
- ACTUAL_SIMPLEFIN_ALLOWED_NETWORKS · recommended: single bridge IP over subnet (`packages/docs/docs/config/index.md:130`). Not verified: the verifier was unsure
- compileQuery · internal table filters: applied only when rawMode is false (`packages/loot-core/src/server/aql/compiler.ts:1190`). Not verified: the verifier disproved it at packages/loot-core/src/server/aql/compiler.ts:868
- holdForNextMonth · precondition: buffers only when to-budget is greater than 0; otherwise returns false (`packages/loot-core/src/server/budget/actions.ts:631`). Not verified: the quote is not on packages/loot-core/src/server/budget/actions.ts:631
- copyPreviousMonth · skip rule: hidden or group-hidden budgets are not copied (`packages/loot-core/src/server/budget/actions.ts:238`). Not verified: the quote is not on packages/loot-core/src/server/budget/actions.ts:238
- getBudgetData · filter: excludes tombstoned categories (`packages/loot-core/src/server/budget/actions.ts:97`). Not verified: the quote is not on packages/loot-core/src/server/budget/actions.ts:97
- getNextDateFrom · uses: getNextDateAfter result only when it comes before getNextDate result (`packages/loot-core/src/server/schedules/app.ts:221`). Not verified: the verifier disproved it at packages/loot-core/src/server/schedules/app.ts:224
- advanceSchedulesService · sends: 'schedules-offline' when a post failed (`packages/loot-core/src/server/schedules/app.ts:834`). Not verified: the verifier disproved it at packages/loot-core/src/server/schedules/app.ts:772
- advanceSchedulesService · throws: AggregateError 'Failed to advance schedules' when any advancement error occurred (`packages/loot-core/src/server/schedules/app.ts:848`). Not verified: the verifier disproved it at packages/loot-core/src/server/schedules/app.ts:819
- /download-user-file · path containment: 403 'Access denied' unless path starts with resolve(config.get('userFiles')) (`packages/sync-server/src/app-sync.ts:492`). Not verified: the quote is not on packages/sync-server/src/app-sync.ts:492
- /delete-user-file · deletion: soft delete (deleted=true), revokes API keys without budget access and resets secrets in one transaction (`packages/sync-server/src/app-sync.ts:620`). Not verified: the quote is not on packages/sync-server/src/app-sync.ts:620

</details>
