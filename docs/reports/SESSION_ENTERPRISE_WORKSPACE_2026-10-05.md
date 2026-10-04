# RADIUS Session & Audit Center — enterprise workspace

## Source and delivery status

- Authoritative source: `/home/ict-sysadmin/cniap-project` on `ict-sysadmin@10.200.0.254:2284`.
- Source baseline: `e4d84180acf864165ffe85ef79bcb4a50bac9202`.
- Implementation is applied to the original server files and mirrored locally. The local checkout also contains earlier NAS/Rust work and unrelated backend changes; its branch state is not the server baseline.
- Session changes are **uncommitted and not deployed**. The Vite build below is validation output, not a deployment image.
- Pre-change source backup and isolated verification tooling: `/home/ict-sysadmin/cniap-backups/sessions-enterprise-20261004/`.

## Implemented workspace

All five views share the NAS header/control rhythm, semantic surfaces, accessible keyboard tabs, compact tables, and explicit record scope:

| View | Scope and controls | Detail evidence |
| --- | --- | --- |
| Active sessions | Up to 100 loaded sessions; local search/selection/paging; separate global accounting counts | Composite NAS/user/session identity, framed IP, timing, transfer counters, available hardware context |
| Session history | Server-paged accounting; exact username and NAS IP | Accounting record number, open/closed ledger state, timestamps, recorded duration, counters, termination cause |
| Authentication logs | Server-paged events; exact username and raw reply outcome | Accepted/rejected/challenge/unknown distinction, timestamp, recorded reply |
| CoA actions audit | Username/year/month and newest loaded window; refresh, reset, load-more up to 1,000 | Request ID/type/status, target NAS/user, actor, timestamps, optional latency/error, masked sensitive attributes |
| Hotspot devices | Server search/paging; permission-gated block/allow/remove actions | Hardware classification, MAC/vendor/OS, bound identity, authorization, last NAS/seen |

Record dialogs use a scrolling evidence body and a persistent footer, including on mobile. Related user/NAS links respect read permissions and the configured application base path. Dawn status text uses darker semantic colors within the Session workspace, including dialog portals.

## Backend contract decisions

- Accounting and authentication APIs return `{ items, meta }`; the shared API client supplies the normalized `total` used by the tables. Browser fixtures exercise this real envelope.
- Accounting exposes `radacctid`, while frontend tables use `id`. `getAccountingRecords()` now normalizes this key, retaining already normalized IDs. The accounting detail regression verifies `Accounting record #41` using a backend-shaped fixture.
- Accounting supports username, NAS IP, limit, and offset. It does not implement date-range filtering.
- Authentication supports username, exact raw `reply`, limit, and offset. It does not implement NAS/date-range filtering. Session Center therefore exposes neither unsupported filter.
- Authentication shorthand is translated to the backend wire values: `accept` → `Access-Accept`, `reject` → `Access-Reject`, `challenge` → `Access-Challenge`.
- CoA audit supports username/year/month/limit, without offset pagination. A caller-supplied NAS filter describes only the loaded records. The UI does not fabricate a fleet total or retention claim.
- Disconnect/bandwidth responses represent request submission. Success messages do not claim that a NAS has already disconnected a client or applied a bandwidth change.
- Reconciliation closes accounting records stale for more than 60 minutes; it does not send disconnect requests. Its confirmation explains that distinction.
- Device deletion blocks/cleans authorization records; the confirmation does not represent this as a verified live disconnect.

Backend read/write checks remain the enforcement boundary. Session/audit/device queries and controls use `radius:read`, `radius:write`, `audit:read`, `device:read`, and `device:write` as applicable. An audit-only reader can open CoA evidence without triggering active-session/count requests.

## Data and action reliability

- Query keys follow settled filters, with caller cancellation on paginated/session requests. Late responses cannot overwrite a newer filter's result.
- Loading, failed/retry, empty, and cached-snapshot states are distinct. Failed counts are unavailable rather than reported as measured zero. Missing counters/timestamps are not fabricated.
- Active selection identity combines NAS, username, session ID, start time, framed IP, and available MAC; NAS-local session IDs cannot collide in the table.
- Duplicate in-flight row/device actions are guarded. Bulk disconnect requests run in chunks of at most five; failed targets remain selected for review.
- CoA filter debounce marks the export snapshot pending immediately, preventing export of the previous filter's records during the debounce window.
- Accounting/auth/device/audit CSV exports describe their loaded page/window and escape quotes/newlines. Active export uses the server endpoint and explicitly states its broader scope (up to 10,000 records; local search does not constrain it).
- Blob exports use the shared authenticated API client, including its configured API/app base path and error handling.

## Verification on authoritative source

Final results after accounting key normalization:

| Check | Result |
| --- | --- |
| `pnpm test` (ESLint, `tsc --noEmit`, full Vitest) | Passed: **639 tests / 111 files** |
| Vite production compilation for isolated preview | Passed |
| Playwright: Session enterprise + existing Session + shared NAS enterprise | Passed: **32 / 32** |
| Desktop/mobile, Dawn/Midnight, five-view navigation | Passed |
| Read-only/audit-only access, error retry, CSV download, CoA refresh | Passed |
| NAS typography/KPI parity, mobile width and keyboard tab links | Passed |
| Record footer viewport visibility and browser rendering errors | Passed |
| Remote frontend `git diff --check` | Passed |

The browser suite comprises 14 new Session cases, 6 existing Session cases, and 12 NAS cases. Older empty-stream assertions were updated for the shared `surface-0` workspace and exactly one empty-state row, without filler rows.

Regression coverage includes failed history/retry, late-filter races, failed-stream status, audit-only access, NAS-local ID collisions, missing CoA latency, exact reply values, accounting key normalization, bounded bulk requests, truthful bandwidth messages, CSV escaping, and export base-path handling.

Verification uses Node `v22.22.0`. The isolated Playwright configuration is outside the repository:

```sh
pnpm exec playwright test --config /home/ict-sysadmin/cniap-backups/sessions-enterprise-20261004/sessions-enterprise-playwright.config.cjs
```

It compiles the authoritative frontend to `/tmp/cniap-session-enterprise-preview-20261004`, serves only `127.0.0.1:39146`, and mocks API traffic. Browser artifacts, including Dawn/Midnight screenshots, are under `/tmp/cniap-session-enterprise-browser-20261004`. Mobile Dawn workspace/detail and desktop Midnight screenshots were visually reviewed.

**[NEEDS VERIFICATION]** These isolated browser tests do not establish real NAS CoA outcomes. Those outcomes must be inspected through engine/NAS audit evidence after an authorized operation. Production rollout and post-rollout checks are pending.

## Intended changed paths

- `frontend/src/app/radius/sessions/page.tsx`, its contract and behavior tests.
- `frontend/src/components/features/radius/SessionMonitor.tsx` and test.
- `frontend/src/components/features/radius/CoAAuditLog.tsx` and test.
- `frontend/src/components/features/radius/sessions/{SessionControlHeader,SessionObservabilityGrid,SessionRecordDialog}.tsx`.
- `frontend/src/components/features/radius/sessions/session-utils.ts` and test.
- `frontend/src/components/features/radius/nas/NasTabBar.tsx` (optional Session ID prefix; existing NAS default IDs preserved).
- `frontend/src/hooks/useActiveSessions.ts` and test.
- `frontend/src/services/{radius-api,hotspot-api,export-api}.ts`, export test, and `session-log-contract.test.ts`.
- `frontend/src/app/globals.css` (Session light-theme status scope).
- `frontend/e2e/radius/{sessions,sessions-enterprise}.spec.ts`.
- This report.

Before an image candidate: obtain commit authorization, inspect status/diff/history, commit only intended server paths, report the resulting source commit, and build from its clean worktree. Obtain explicit frontend deployment authorization before recreating the service; preserve rollback metadata and verify the running image against that source commit afterward.
