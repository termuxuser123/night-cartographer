# Run of 2026-12-22: 8 hours unattended

The worker ran from **05:44 to 13:44 IST** (2026-12-22T00:14:10Z to 08:14:10Z), started once with
`scripts/start-night.sh` and ended by itself at its deadline. No human touched the code or the agents
during the run. Two human actions on CI are listed in [`../human-actions.jsonl`](../human-actions.jsonl).

## Check it yourself

```bash
npm ci && npm run build
node dist/verify-log.js --data runs/2026-12-22 --run-store runs/2026-12-22/omega/runs.json
```

Expected: `PASS` for all 6 stores, `1146 chained line(s), span 8.00h`. Every line of `run-log.jsonl` carries the
SHA-256 of the line before it, so editing, removing or inserting a line breaks the chain.

Omega's run store `omega/runs.json` is encrypted with a key that stays on the machine that ran the night. When the
key isn't there, the check uses the plain export `omega/runs.export.json` instead, matched to the encrypted file's
SHA-256 and to the hash-chained run log.

## Files

| File | What it is |
|---|---|
| `run-log.jsonl` | The timestamped, hash-chained run log (every step, job outcome and wait) |
| `worker.out` | The worker's plain-text output, as it was written during the night |
| `queue.jsonl` | Omega work queue events (leases, holds, retries, outcomes) |
| `journal.jsonl` | Omega saga journal (each side-effecting step and its result) |
| `omega/runs.json` | Omega durable run store (the run that was scheduled and succeeded), encrypted |
| `omega/runs.export.json` | Plain export of that store (run id, status, times, and the store file's SHA-256), written by `nightshift export-runs` |
| `omega-trace.jsonl` | Omega trace events |
| `budget/` | Tirion and map run ledgers (spend caps) |
| `night.json` | The night's key, start and deadline |
| `morning-2026-12-22.md` / `.json`, `onboarding.md` | The morning report, regenerated from this unchanged log by the report code in `main` |
| `original-report/` | The report exactly as the worker wrote it at 13:44, before the report code was fixed |
| `ci-retrigger-2026-12-22.txt` | Record of the human CI restart at 08:33 IST |
| `external-snapshot-2026-12-22.json` | Read-only snapshot taken after the run: SonarQube gate status of PRs #36–#72 and the fork's CI runs (shows no CI runs 02:33–08:33 IST) |

The night key is `2026-12-21` because a night runs from 12:00 UTC to 12:00 UTC.
