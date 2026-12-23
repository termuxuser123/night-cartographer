# Onboarding: your first hour

This guide was checked by an AI and by plain code, not by a person; every line cites the file and line it comes from.

- 185 claims checked
- 166 verified
- 19 not verified
- 2 contradictions between docs and code

## 1. Run it

- **Package manager:** Yarn ^4.9.1 (`AGENTS.md:557`)
- **Runtime:** Node >=22.18.0 (`package.json:130`). Docs and code differ: the docs say >=22 (`AGENTS.md:556`)
- **Start:** `start` (`AGENTS.md:30`), `start:server-dev` (`AGENTS.md:33`), `start:desktop` (`AGENTS.md:36`), `start:browser` in @actual-app/web (`AGENTS.md:98`), `start` in @actual-app/sync-server (`AGENTS.md:144`)
- **Test:** `test` (`AGENTS.md:27`, `packages/docs/docs/contributing/index.md:76`), `test:debug` (`AGENTS.md:61`), `test` in @actual-app/core (`AGENTS.md:81`), `test` in @actual-app/api (`AGENTS.md:130`)
- **Typecheck:** `typecheck` (`AGENTS.md:21`, `packages/docs/docs/contributing/index.md:74`)
- **Lint:** `lint:fix` (`AGENTS.md:24`, `packages/docs/docs/contributing/index.md:75`)

## 2. Before you commit

The docs state no rules as musts that were checked.

## 3. Docs vs code (3)

Places where a doc and the code say different things. A doc may be out of date, or the code may not do what its author meant: nobody has decided which. Treat each as a question to ask, not as a verdict.

- Docs say: trustedAuthProxies default is trustedProxies (`packages/docs/docs/config/index.md:116`) / Code says: trustedAuthProxies default is [] (`packages/sync-server/src/load-config.ts:172`)  
  _Found by the Mapper, checked by its verifier, not by a person._
- Docs say: Node >=22 (`AGENTS.md:556`) / Code says: Node >=22.18.0 (`package.json:130`)  
  _Found by the Mapper, checked by its verifier, not by a person._
- Docs say: it links to `packages/sync-server/src/load-config.js` (`packages/docs/docs/config/index.md:8`) / Code says: no such file; it has `packages/sync-server/src/load-config.ts` instead  
  _Found by plain code that checks links, not by a person._

## 4. Config cheat sheet

| Setting | Default | Env var | Cite |
| --- | --- | --- | --- |
| ACTUAL_UPLOAD_FILE_SIZE_LIMIT_MB | 20 | ACTUAL_UPLOAD_FILE_SIZE_LIMIT_MB | `packages/docs/docs/config/index.md:54`, `packages/sync-server/src/load-config.ts:214` |
| ACTUAL_UPLOAD_FILE_SYNC_SIZE_LIMIT_MB | 20 | ACTUAL_UPLOAD_FILE_SYNC_SIZE_LIMIT_MB | `packages/docs/docs/config/index.md:42`, `packages/sync-server/src/load-config.ts:200` |
| ACTUAL_UPLOAD_SYNC_ENCRYPTED_FILE_SYNC_SIZE_LIMIT_MB | 50 | ACTUAL_UPLOAD_SYNC_ENCRYPTED_FILE_SYNC_SIZE_LIMIT_MB | `packages/docs/docs/config/index.md:48`, `packages/sync-server/src/load-config.ts:207` |
| allowedLoginMethods | ['password', 'header', 'openid'] | – | `packages/docs/docs/config/index.md:106`, `packages/sync-server/src/load-config.ts:148` |
| hostname | :: | – | `packages/docs/docs/config/index.md:76`, `packages/sync-server/src/load-config.ts:112` |
| loginMethod | password | – | `packages/docs/docs/config/index.md:100`, `packages/sync-server/src/load-config.ts:142` |
| port | 5006 | – | `packages/docs/docs/config/index.md:72`, `packages/sync-server/src/load-config.ts:106` |
| simplefinAllowedNetworks | docs: private networks and localhost blocked / code: [] | – | `packages/docs/docs/config/index.md:120`, `packages/sync-server/src/load-config.ts:154` |
| token_expiration | never | – | `packages/sync-server/src/load-config.ts:285` |
| trustedAuthProxies | [] | – | `packages/sync-server/src/load-config.ts:172` |
| trustedProxies | 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, fc00::/7, ::1/128 | – | `packages/sync-server/src/load-config.ts:160` |
| userCreationMode | manual | – | `packages/sync-server/src/load-config.ts:299` |
| webRoot | docs: @actual-app/web package files / code: actualAppWebBuildPath | – | `packages/docs/docs/config/index.md:92`, `packages/sync-server/src/load-config.ts:136` |

## 5. Surprises, by area

Open a file's block to read what was checked about it.

<details>
<summary><code>AGENTS.md</code> (10)</summary>

- . · test_default: vitest --run (`AGENTS.md:43`)
- lage · error_flag: --continue (`AGENTS.md:52`)
- script `build` in @actual-app/web (`AGENTS.md:101`)
- script `e2e` in @actual-app/web (`AGENTS.md:104`)
- script `vrt` in @actual-app/web (`AGENTS.md:107`)
- script `build` in @actual-app/api (`AGENTS.md:127`)
- eslint-plugin-actual · rule prefer-logger-over-console: logger instead of console in packages/loot-core/ (`AGENTS.md:172`)
- script `generate:i18n` (`AGENTS.md:256`)
- . · financial_number_wrapper: FinancialText (`AGENTS.md:260`)
- loot-core · platform_exports: conditional exports in package.json (`AGENTS.md:308`)

</details>

<details>
<summary><code>packages/docs/docs/contributing/index.md</code> (5)</summary>

- script `generate:release-notes` (`packages/docs/docs/contributing/index.md:113`)
- category · valid: Features (`packages/docs/docs/contributing/index.md:135`)
- category · valid: Enhancements (`packages/docs/docs/contributing/index.md:136`)
- category · valid: Bugfixes (`packages/docs/docs/contributing/index.md:137`)
- category · valid: Maintenance (`packages/docs/docs/contributing/index.md:138`)

</details>

<details>
<summary><code>packages/docs/docs/config/index.md</code> (3)</summary>

- _FILE environment variables · precedence: _FILE-suffixed environment variables overrides regular environment variables (`packages/docs/docs/config/index.md:18`)
- loginMethod · environment_variable: ACTUAL_LOGIN_METHOD (`packages/docs/docs/config/index.md:98`)
- simplefinAllowedNetworks · blocked_even_if_listed: link-local, multicast, and reserved ranges (`packages/docs/docs/config/index.md:130`)

</details>

<details>
<summary><code>packages/loot-core/src/server/api.ts</code> (19)</summary>

- IMPORT_MODE · default: false (`packages/loot-core/src/server/api.ts:65`)
- withMutation · undoDisabled: true (`packages/loot-core/src/server/api.ts:95`)
- validateMonth · month_format: YYYY-MM (`packages/loot-core/src/server/api.ts:103`)
- validateMonth · error: Invalid month format, use YYYY-MM (`packages/loot-core/src/server/api.ts:104`)
- validateMonth · budget_range_check_skipped_when: IMPORT_MODE is true (`packages/loot-core/src/server/api.ts:107`)
- validateMonth · error: No budget exists for month (`packages/loot-core/src/server/api.ts:111`)
- validateExpenseCategory · error: throws when id == null (`packages/loot-core/src/server/api.ts:117`)
- validateExpenseCategory · rejects_income_category: is_income !== 0 throws (`packages/loot-core/src/server/api.ts:130`)
- validateDay · date_format: YYYY-MM-DD, checked by monthUtils.isValidYearMonthDay (`packages/loot-core/src/server/api.ts:166`)
- validateScheduleDate · interval: positive integer when set (null allowed) (`packages/loot-core/src/server/api.ts:185`)
- checkFileOpen · error: No budget file is open (`packages/loot-core/src/server/api.ts:202`)
- batchPromise · default: null (`packages/loot-core/src/server/api.ts:206`)
- api/batch-budget-start · error: throws when a batch is already started (`packages/loot-core/src/server/api.ts:210`)
- api/schedule-delete · wrapper: withMutation (`packages/loot-core/src/server/api.ts:1460`)
- api/get-id-by-name · allowed_types: payees, categories, schedules, accounts (`packages/loot-core/src/server/api.ts:1468`)
- api/get-id-by-name · error: Provide a valid type (`packages/loot-core/src/server/api.ts:1471`)
- api/get-id-by-name · error: Not found: <type> with name <name> (`packages/loot-core/src/server/api.ts:1480`)
- installAPI · precedence: handlers overrides serverHandlers (`packages/loot-core/src/server/api.ts:1491`)
- validateMonth · relies_on: get-budget-bounds handler (`packages/loot-core/src/server/api.ts:108`)

</details>

<details>
<summary><code>packages/loot-core/src/server/aql/compiler.ts</code> (19)</summary>

- compileQuery · validateRefs default: true (`packages/loot-core/src/server/aql/compiler.ts:1107`)
- compileQuery · schemaConfig default: {} (`packages/loot-core/src/server/aql/compiler.ts:1105`)
- compileQuery · tableViews default: {} (`packages/loot-core/src/server/aql/compiler.ts:1110`)
- compileQuery · error contract: only CompileError is rethrown via getCompileError with the compile stack; other errors are rethrown unchanged (`packages/loot-core/src/server/aql/compiler.ts:1210`)
- defaultConstructQuery · withDead behavior: tombstone filter is skipped when queryState.withDead is set (`packages/loot-core/src/server/aql/compiler.ts:1240`)
- generateSQLWithState · return shape: returns { sql, state } (`packages/loot-core/src/server/aql/compiler.ts:1266`)
- addTombstone · tombstone filter: adds tombstone = 0 condition only when the table schema has a tombstone field (`packages/loot-core/src/server/aql/compiler.ts:33`)
- appendWhere · empty where behavior: returns a WHERE prefix when whereStr is empty, otherwise appends with AND (`packages/loot-core/src/server/aql/compiler.ts:38`)
- dateToInt · conversion: strips dashes and parses to an integer (YYYYMMDD form) (`packages/loot-core/src/server/aql/compiler.ts:24`)
- getFieldDescription · missing table error: throws CompileError when table is absent from the schema (`packages/loot-core/src/server/aql/compiler.ts:60`)
- val · string literal escaping: single quotes in string literals are doubled (`packages/loot-core/src/server/aql/compiler.ts:357`)
- validateArgLength · max default: max defaults to min when omitted (`packages/loot-core/src/server/aql/compiler.ts:371`)
- validateArgLength · too few arguments error: throws CompileError 'Too few arguments' when arr.length < min (`packages/loot-core/src/server/aql/compiler.ts:375`)
- validateArgLength · too many arguments error: throws CompileError 'Too many arguments' when arr.length > max (`packages/loot-core/src/server/aql/compiler.ts:378`)
- saveStack · state requirement: throws CompileError when state or state.compileStack is missing (`packages/loot-core/src/server/aql/compiler.ts:386`)
- getCompileError · empty stack behavior: returns the original error unchanged when the compile stack is empty (`packages/loot-core/src/server/aql/compiler.ts:416`)
- isAggregateQuery · groupBy rule: any groupBy expression makes the query aggregate (`packages/loot-core/src/server/aql/compiler.ts:1035`)
- AGGREGATE_FUNCTIONS · members: $sum and $count (`packages/loot-core/src/server/aql/compiler.ts:1011`)
- _uid · initial value: 0 (`packages/loot-core/src/server/aql/compiler.ts:6`)

</details>

<details>
<summary><code>packages/loot-core/src/server/budget/actions.ts</code> (22)</summary>

- getBudgetTable · table_selection: reflect_budgets when isTrackingBudget() is true, otherwise zero_budgets (`packages/loot-core/src/server/budget/actions.ts:50`)
- isTrackingBudget · default: envelope when no budgetType preference row exists (`packages/loot-core/src/server/budget/actions.ts:58`)
- isTrackingBudget · tracking_value: true only when the budgetType preference equals 'tracking' (`packages/loot-core/src/server/budget/actions.ts:59`)
- getBudget · default: 0 when no budget row exists or amount is falsy (`packages/loot-core/src/server/budget/actions.ts:127`)
- setBudget · amount_coercion: non-number amount becomes 0 via safeNumber (`packages/loot-core/src/server/budget/actions.ts:139`)
- setBudget · write_mode: db.update when a row for month and category exists, otherwise db.insert with id `${dbMonth(month)}-${category}` (`packages/loot-core/src/server/budget/actions.ts:149`)
- calcBufferedAmount · clamp: amount is clamped to between -buffered and max(toBudget, 0) (`packages/loot-core/src/server/budget/actions.ts:43`)
- copyPreviousMonth · skip_income: income categories are skipped unless the budget is tracking (`packages/loot-core/src/server/budget/actions.ts:233`)
- copyPreviousMonth · skip_hidden: categories hidden or in a hidden group are skipped (`packages/loot-core/src/server/budget/actions.ts:236`)
- getBudgetData · filter: tombstoned categories are excluded for the given month (`packages/loot-core/src/server/budget/actions.ts:96`)
- getAllMonths · range_end: rangeInclusive from startMonth to the latest created month in sheet meta; latest is null when no months exist (`packages/loot-core/src/server/budget/actions.ts:110`)
- getCategoryAverage · empty_result: returns 0 when no months are eligible (`packages/loot-core/src/server/budget/actions.ts:474`)
- getCategoryAverage · rounding: mean of month sums is Math.round-ed to an integer (`packages/loot-core/src/server/budget/actions.ts:485`)
- getCategoryWeeklyAverage · empty_result: returns 0 when the trimmed window is null (`packages/loot-core/src/server/budget/actions.ts:521`)
- getCategoryWeeklyAverage · rounding: not rounded; returns total divided by window.numWeeks (`packages/loot-core/src/server/budget/actions.ts:538`)
- holdForNextMonth · guard: buffers the amount only when to-budget is greater than 0; otherwise returns false (`packages/loot-core/src/server/budget/actions.ts:626`)
- resetHold · effect: sets the month buffer to 0 (`packages/loot-core/src/server/budget/actions.ts:640`)
- coverOverspending · early_return: returns without change when amountToCover >= 0 or leftoverFrom <= 0 (`packages/loot-core/src/server/budget/actions.ts:669`)
- coverOverspending · cap: coverable amount is capped at leftoverFrom (`packages/loot-core/src/server/budget/actions.ts:674`)
- transferAvailable · clamp: amount is clamped to between 0 and the to-budget leftover (`packages/loot-core/src/server/budget/actions.ts:714`)
- copyUntilYearEnd · range: copies to months after month and up to and including year end (`packages/loot-core/src/server/budget/actions.ts:819`)
- addMovementNotes · note_format: appends a '- ' bulleted line to the budget-<month> notes row (`packages/loot-core/src/server/budget/actions.ts:901`)

</details>

<details>
<summary><code>packages/loot-core/src/server/schedules/app.ts</code> (24)</summary>

- getRuleForSchedule · error: throws Error when id is null (`packages/loot-core/src/server/schedules/app.ts:180`)
- setNextDate · error_contract: throws RuleError when no rule is found for a schedule (`packages/loot-core/src/server/schedules/app.ts:245`)
- setNextDate · default: conditions default to the schedule's rule conditions when conditions is null (`packages/loot-core/src/server/schedules/app.ts:250`)
- createSchedule · default: scheduleId is schedule.id or a new uuidv4() (`packages/loot-core/src/server/schedules/app.ts:350`)
- createSchedule · error: throws Error when no date condition is provided (`packages/loot-core/src/server/schedules/app.ts:354`)
- createSchedule · error: throws Error when date condition value is null (`packages/loot-core/src/server/schedules/app.ts:357`)
- createSchedule · error: throws Error when another active schedule has the same name (`packages/loot-core/src/server/schedules/app.ts:369`)
- updateSchedule · error: throws Error when schedule.rule is set (rule cannot be changed) (`packages/loot-core/src/server/schedules/app.ts:414`)
- updateSchedule · error: throws Error when another active schedule has the same name (`packages/loot-core/src/server/schedules/app.ts:423`)
- updateSchedule · error: throws Error when date condition value is null (`packages/loot-core/src/server/schedules/app.ts:433`)
- updateActions · amount_source: synced set-amount action value comes from getScheduledAmount of the amount condition value (`packages/loot-core/src/server/schedules/app.ts:158`)
- postTransactionForSchedule · default: transaction date is postDay when today is true, otherwise schedule.next_date (`packages/loot-core/src/server/schedules/app.ts:615`)
- postTransactionForSchedule · default: transaction cleared is false (`packages/loot-core/src/server/schedules/app.ts:617`)
- postTransactionForSchedule · ordering: currentDay is read once and reused for the transaction date (`packages/loot-core/src/server/schedules/app.ts:610`)
- postTransactionForSchedule · ordering: advances to the next occurrence via skipNextDate when a later occurrence exists, otherwise completes the schedule (`packages/loot-core/src/server/schedules/app.ts:630`)
- advanceSchedulesService · condition: posts only schedules whose status is paid, due or missed (`packages/loot-core/src/server/schedules/app.ts:730`)
- advanceSchedulesService · side_effect: sends sync-event with transactions table when transactions were posted (`packages/loot-core/src/server/schedules/app.ts:840`)
- advanceSchedulesAfterSync · guard: returns early when lastScheduleRun already equals today's day (`packages/loot-core/src/server/schedules/app.ts:892`)
- advanceSchedulesAfterSync · day_source: runDay is read once from currentDay (`packages/loot-core/src/server/schedules/app.ts:890`)
- advanceSchedulesAfterSync · retry_contract: lastScheduleRun is saved only when the sync succeeded, so failed runs stay retryable (`packages/loot-core/src/server/schedules/app.ts:902`)
- app.events.on('sync') · guard: ignores sync events while advancingAfterSync is true (`packages/loot-core/src/server/schedules/app.ts:910`)
- trackJSONPaths · registration: returns addSyncListener(onApplySync) to keep schedules_json_paths in sync (`packages/loot-core/src/server/schedules/app.ts:580`)
- onRuleUpdate · storage: schedules_json_paths row is written with INSERT OR REPLACE using $[index] JSON paths (`packages/loot-core/src/server/schedules/app.ts:559`)
- app · method_registration: schedule/create is registered as mutator(undoable(createSchedule)) (`packages/loot-core/src/server/schedules/app.ts:867`)

</details>

<details>
<summary><code>packages/sync-server/src/load-config.ts</code> (5)</summary>

- port · environment_variable: ACTUAL_PORT (`packages/sync-server/src/load-config.ts:107`)
- loginMethod · environment_variable: ACTUAL_LOGIN_METHOD (`packages/sync-server/src/load-config.ts:143`)
- ipNetworks · validate: each entry passed to parseAllowedNetwork (`packages/sync-server/src/load-config.ts:70`)
- environment variable · precedence: ACTUAL_CONFIG_PATH overrides the default config.json lookup in projectRoot and dataDir (`packages/sync-server/src/load-config.ts:327`)
- configSchema · validate: strict (`packages/sync-server/src/load-config.ts:359`)

</details>

<details>
<summary><code>packages/sync-server/src/app-sync.ts</code> (18)</summary>

- POST /sync · since_required_response: 422 since-required (`packages/sync-server/src/app-sync.ts:181`)
- POST /sync · missing_file_id_response: 400 file-not-found (`packages/sync-server/src/app-sync.ts:192`)
- POST /sync · access_denied_status: 403 file-access-not-allowed (`packages/sync-server/src/app-sync.ts:211`)
- POST /sync · parse_error_status: 500 internal-error (`packages/sync-server/src/app-sync.ts:168`)
- POST /sync · response_merkle_encoding: JSON.stringify of trie (string) (`packages/sync-server/src/app-sync.ts:231`)
- POST /sync · response_content_type: application/actual-sync (`packages/sync-server/src/app-sync.ts:235`)
- POST /sync · response_sync_method_header: simple (`packages/sync-server/src/app-sync.ts:236`)
- express.raw (application/actual-sync) · limit_source: upload.fileSizeSyncLimitMB, in MB (`packages/sync-server/src/app-sync.ts:71`)
- express.raw (application/encrypted-file) · limit_source: upload.syncEncryptedFileSizeLimitMB, in MB (`packages/sync-server/src/app-sync.ts:77`)
- express.json · limit_source: upload.fileSizeLimitMB, in MB (`packages/sync-server/src/app-sync.ts:80`)
- verifyFileExists · api_key_scope_denied_response: 403 file-access-not-allowed (`packages/sync-server/src/app-sync.ts:121`)
- POST /upload-user-file · atomic_write_failure_status: 500 {status: error} (`packages/sync-server/src/app-sync.ts:412`)
- GET /download-user-file · path_containment_check: path must start with resolved config userFiles directory, else 403 (`packages/sync-server/src/app-sync.ts:493`)
- GET /download-user-file · containment_failure_response: 403 Access denied (`packages/sync-server/src/app-sync.ts:495`)
- GET /download-user-file · sendFile_options: dotfiles: allow (`packages/sync-server/src/app-sync.ts:500`)
- POST /delete-user-file · missing_fileId_response: 422 fileId-required (`packages/sync-server/src/app-sync.ts:598`)
- POST /delete-user-file · owner_check: requireFileOwner: file owner or server admin (`packages/sync-server/src/app-sync.ts:614`)
- POST /delete-user-file · delete_behavior: soft delete (deleted: true) in one transaction, also revokes API keys without budget access and resets every SecretName… (`packages/sync-server/src/app-sync.ts:623`)

</details>

## 6. Not verified (19)

These claims were **not** confirmed. They are listed so you know what was tried; do not rely on them. The reason is the verifier's.

<details>
<summary>Show the 19 claims that were not verified</summary>

- . · yarn_working_directory: root directory (`AGENTS.md:41`). Not verified: the verifier was unsure
- lage · cache_location: .lage/ (`AGENTS.md:50`). Not verified: the verifier was unsure
- . · new_file_type_strict: no @ts-strict-ignore in new files (`AGENTS.md:249`). Not verified: the verifier was unsure
- . · narrowing_preference: satisfies over as and ! (`AGENTS.md:280`). Not verified: the verifier was unsure
- node · version: >=22 (`AGENTS.md:556`). Not verified: package.json says >=22.18.0
- electron · version: >= 35.0 (`AGENTS.md:558`). Not verified: package.json declares no version for electron
- pr · requires_proof: true (`packages/docs/docs/contributing/index.md:106`). Not verified: the verifier cited a doc, not code
- pr · requires_release_note: true (`packages/docs/docs/contributing/index.md:107`). Not verified: the verifier's citation is invalid: the quote is not on packages/ci-actions/bin/release-notes-check.mjs:89
- pr · link_issue: Fixes #<ticket_number> (`packages/docs/docs/contributing/index.md:105`). Not verified: the verifier cited a doc, not code
- pr · draft_inactivity_close: two weeks (`packages/docs/docs/contributing/index.md:108`). Not verified: the verifier was unsure
- authors · type: array of GitHub usernames (`packages/docs/docs/contributing/index.md:140`). Not verified: the verifier's citation is invalid: the quote is not on packages/ci-actions/bin/release-notes-check.mjs:58
- summary · style: one sentence, non-technical unless category is Maintenance (`packages/docs/docs/contributing/index.md:122`). Not verified: the verifier was unsure
- summary · phrasing: imperative command matching the PR title (`packages/docs/docs/contributing/index.md:142`). Not verified: the verifier was unsure
- environment variable · precedence: environment variable overrides config.json (`packages/docs/docs/config/index.md:5`). Not verified: the verifier's citation is invalid: no such file: node_modules/convict/src/main.js (convict 6.2.5; sync-server/src/load-config.ts:343 calls `configSchema.loadFile(configPath);`)
- trustedAuthProxies · default: trustedProxies (`packages/docs/docs/config/index.md:116`). Not verified: the verifier disproved it at packages/sync-server/src/util/validate-user.ts:47
- withMutation · sync_event_condition: sent only when connection.getNumClients() > 1 (`packages/loot-core/src/server/api.ts:84`). Not verified: the quote is not on packages/loot-core/src/server/api.ts:84
- compiler.ts · type strictness: file opts out of strict type checking via @ts-strict-ignore (grandfathered; new files must not do this) (`packages/loot-core/src/server/aql/compiler.ts:5`). Not verified: the verifier was unsure
- coverOverbudgeted · cap: coverable amount is capped at categoryLeftover (`packages/loot-core/src/server/budget/actions.ts:749`). Not verified: the verifier's citation is invalid: the quote is not on packages/loot-core/src/server/budget/actions.ts:750
- _FILE environment variables · precedence: _FILE environment variables overrides config.json and plain environment variable (`packages/sync-server/src/load-config.ts:347`). Not verified: the verifier's citation is invalid: the quote is not on packages/sync-server/src/config-file-env.ts:42

</details>
