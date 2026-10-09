# Users / Guests — performance investigation and enterprise polish

## Status and source gate

The implementation is updated in the original authoritative server files under
`/home/ict-sysadmin/cniap-project`, based on frontend commit
`f439e7daa3ff405a3a1ace2091954077e432b8c8`. Originals, readback checksums, and scoped
diffs were captured. These new optimization changes are **not committed or
deployed**. Production remains on frontend `f439e7da` and backend `fa7aebb6`.

Evidence: `/home/ict-sysadmin/cniap-backups/users-guests-performance-20261009/`.

## Screenshot analysis

The supplied real-data screenshots exposed gaps not represented by a two-row
fixture:

- The Actions column extended beyond the right edge.
- Separate Comment and Department columns consumed space; long Department
  values wrapped into several lines and produced uneven row heights.
- Search summary repeated large counts and could truncate inside the NAS-sized
  title slot. The scope strip exposed implementation detail (`guest_` and a
  10,000 limit) in routine operator copy.
- Users/Guests reported zero sessions while NAS reported open accounting.
- The 30-day usage label did not match its data source: quota enrichment reads
  the **current calendar month in UTC**, not a rolling 30-day window.

## Confirmed loading and data findings

Read-only diagnostics against the running service measured 3,555 accounts / 718
guests initially, growing to 3,556 / 719 during the investigation. Counts are
point-in-time observations, not fixed inventory assertions.

1. Every registry load requested up to 10,000 users, including the Guest page.
   The full response was about **1.50 MB**; the first 100 rows were about
   **43 KB**.
2. The frontend awaited registry, profiles, portal defaults and guest-policy
   requests together. A slow auxiliary endpoint delayed useful rows.
3. The backend issued one Redis `SCARD` for each username and hardcoded Redis
   DB 1. That projection was empty. The other Redis database also contained
   stale memberships, so simply changing database selection would be incorrect.
4. Open accounting remained nonzero in PostgreSQL. A single grouped query
   against `radacct`, with `acctstoptime IS NULL`, matches the session registry
   semantics and avoids per-account Redis round trips.
5. The legacy distinct-username collection had no ordering. Its initial bounded
   slice and offset behavior could be nondeterministic.
6. Session events and interval polling could trigger repeated full reads, and
   replacing table data could reset client pagination while an operator was
   browsing later pages.

## Implemented optimization

### Backend

- Replace per-username Redis reads with one `_get_open_session_counts` query,
  filtered to the requested usernames and grouped by username.
- Propagate accounting failures as registry errors rather than reporting
  unavailable counts as successful zeros.
- Order distinct usernames for both normal and searched collection requests.
- Preserve the existing array response and field names; no migration is needed
  for these changes.

### Frontend

- `useUserRegistryData` uses authenticated-user/role-scoped TanStack Query
  caching, abort signals, and in-flight request deduplication.
- Cold loads publish the first **100 rows**, then load the full snapshot in the
  background when necessary. Existing data remains visible during refresh.
- Guests use the supported `q=guest_` query and retain strict client-side prefix
  scoping. A fresh complete Users snapshot can supply Guests immediately.
- No offset accumulation is performed against an unordered legacy endpoint.
  The full request replaces the initial slice, preserving account identity.
- Ordinary profiles load when the account editor needs them. Guest policy and
  portal requests are independent of row rendering, with five-minute caching
  and freshness refresh. Pending or failed profile lookups are handled in the
  editor without removing existing assignments.
- WebSocket event storms respect the selected cadence instead of triggering a
  full read every 500ms. Mutations cancel obsolete snapshot reads and invalidate
  the appropriate Users/Guests caches.
- CSV export waits for initial expansion; capped loaded-window export remains
  possible with explicit scope. Query failures retain the last snapshot and
  remain retryable.

## Enterprise polish

- Consolidated account identity, name and Department into a bounded two-line
  cell. Full metadata remains available via inspection, editing and CSV.
- Seven operational columns, fixed table layout, bounded groups and creation
  metadata, and a dedicated sticky Actions lane. Actions remain reachable on
  narrow viewports while the remaining columns scroll.
- Mixed student/guest records use consistent 60px desktop / 72px mobile row geometry. Mobile identifiers have a bounded two-line display. Empty metadata
  uses truthful account/guest copy rather than stretching or inventing names.
- Restored page jump for hundreds of pages. Refresh preserves the current page;
  a shrinking filtered result clamps to an available page.
- Concise count/scope copy fits the 160px NAS title slot. Utility icons have
  consistent spacing. NAS source and default shared-table behavior are preserved.
- Labels now distinguish **Open sessions / accounting** from live connectivity,
  and **Monthly usage / current month UTC** from rolling usage. CSV headers use
  `open_accounting_sessions` and `monthly_usage_bytes`; the legacy API field
  `total_usage_30d` remains wire-compatible.

## Measurements

Warm read-only comparison used the original pre-change bulk method and optimized
method in the same isolated validation process, against the same database and
models. Values are medians of three runs, excluding mapper warmup. No production
container source was patched and no database/cache repair was performed.

| Scope | Rows | Before | After | Improvement |
| --- | ---: | ---: | ---: | ---: |
| First slice | 100 | 138.7 ms | 40.4 ms | 71% |
| Guests | 719 | 509.4 ms | 222.8 ms | 56% |
| Full registry | 3,556 | 2,106.2 ms | 867.2 ms | 59% |

Optimized per-user session counts matched the accounting query. The measured
full snapshot reported **37** open accounting records versus the old projection's
zero at that checkpoint; these counts change with operational traffic.

Initial row payload is approximately **97% smaller** than the full registry.
Total full-snapshot bytes are unchanged; the improvement is early useful data,
scope-specific loading, fewer repeated reads, and faster backend enrichment.

A controlled browser fixture held the full request for two seconds and profiles
for five seconds. Useful rows appeared at **6.82s before** and **1.97s after**
(with the partial snapshot visible); full expansion finished at **4.07s after**.
This is a reproducible delayed-endpoint scenario, **not a production latency SLA**.

## Verification

- Original-server frontend ESLint and TypeScript passed.
- **671 frontend tests / 116 files** passed.
- **4 backend regressions** passed against the authoritative checkout, using
  isolated in-memory accounting and deterministic-directory tables. Shared-data
  test fixtures and migration setup were excluded.
- Scoped backend Ruff checks passed. The changed service was also executed
  read-only against real accounting for the benchmark and count comparison.
- Isolated Vite validation build passed; assets remained under `/tmp`.
- **108 desktop/mobile integration cases** passed across Users/Guests, NAS and
  Session Center. **38 Users/Guests cases** were rechecked after the final
  mixed-metadata density adjustment and all passed.
- Final visual review: **36 screenshots**, six widths
  (1920, 1440, 1280, 1024, 768, 390), Midnight/Dawn, and 3,556 realistic accounts.
  Search placement/size, KPI-to-toolbar placement, desktop table position,
  action reachability and mixed-row heights had **zero discrepancies** against
  the defined checks. There are 12 additional pre-change comparison screenshots.
- UI API requests were intercepted; no real account/config mutations were used
  for browser verification. Database diagnostics used read-only transactions.
- Unrelated work was preserved. The new changes are in original server source,
  not solely a local patch or running-container filesystem.

### Visual review

- [Users — after, desktop](assets/users-guests-performance-2026-10-09/after/midnight-1440-users.png)
- [Guests — after, desktop](assets/users-guests-performance-2026-10-09/after/midnight-1440-guests.png)
- [Users — after, Dawn](assets/users-guests-performance-2026-10-09/after/dawn-1440-users.png)
- [Guests — after, mobile](assets/users-guests-performance-2026-10-09/after/midnight-390-guests.png)
- [Users — before, desktop](assets/users-guests-performance-2026-10-09/before/midnight-1440-users.png)

## Release gate

Frontend optimization requires a new frontend release to reach the public URL.
Correct session counts and removal of Redis round trips require a backend
release as well.

The authoritative backend already differs from deployed `fa7aebb6`: **27 tracked
paths** now differ, plus the new regression file. This includes earlier committed
CoA, hotspot, messaging, TaskIQ and migration-related changes, not just this
optimization. A build from the main checkout would include those changes;
backend release scope must be reviewed and explicitly authorized before a clean
committed candidate is built and deployed.

[NEEDS VERIFICATION] Full backend-release validation and live post-deployment
latency/count checks remain release work. The measurements above establish the
scoped source change, not approval or validation of every pre-existing backend
release delta.
