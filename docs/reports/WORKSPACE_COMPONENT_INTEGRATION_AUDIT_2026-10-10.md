# Main workspace component / integration audit

## Checkpoint and conclusion

- Authoritative checkout: `/home/ict-sysadmin/cniap-project`.
- Active source base / frontend revision: `7e32b93e37c5a0098641ca8d920dffc0e83cd1fc`.
- Backend image: `cniap-v2-backend-candidate:2f58e098`.
- **Conclusion:** the main workspace visual baseline is consistent, but deeper contract/permission/navigation review found integration defects not established by the previous visual tests. The confirmed frontend defects are corrected in original server files and the local mirror. This checkpoint is **uncommitted and not deployed**.
- Remaining operational integration boundaries are stated below; an all-green fixture suite is not treated as proof of real NAS/engine enforcement.

## End-to-end review scope

Review includes all twelve main views: NAS Inventory, canonical NAS detail modal, RADIUS Dashboard, Session Center, Users, User detail, Guests, Service Profiles, QoS, Profile detail, Policy, Router Bandwidth.

The import dependency map covers **14 entry points, 142 local modules, 98 component files, 7 service files and 7 hook files**, including sidebar, global header/search and command menu. This is a dependency inventory; critical integrations are backed by the targeted runtime and behavioral checks below, rather than implying every possible component/device operation was exercised.

[Component/dependency map](assets/workspace-component-integration-2026-10-10/component-integration-map.json)

## Confirmed defects corrected

| Finding | Original behavior | Correction / regression |
| --- | --- | --- |
| Dashboard CoA permission | Metrics requested with `radius:read`; deployed backend requires `audit:read` and returns 403 | Gate request and refresh by audit permission, show access requirement, exclude denied panel from sync health |
| Nested NAS CoA permission | Analytics tab requested fleet CoA regardless of audit permission | Gate NAS child query and disclose access requirement; zero-sample aggregates do not imply real zero latency |
| Accounting date scope | UI labelled last 30 days and sent `start_date`, but endpoint accepts only username/NAS/limit/offset | Remove unsupported date field; label newest loaded records/all dates; export names disclose loaded scope |
| Operational tab relationships | Inactive tabs referenced panel IDs absent from the DOM | Retain controlled panel nodes; mount only active content; verify keyboard navigation |
| Profile editor relationships / pending state | Tabs lacked full tab-panel linkage and remained changeable during a pending save | Unique linked IDs, persistent panels, active-only fields, disabled pending navigation |
| Same-route profile / router / dashboard URLs | URL fields read only in initial local state | Derive supported view/search/host/period/NAS/window from current location and write changes back using canonical router navigation |
| Permission/menu mismatch | Role-only nav hid backend-authorized operational pages and could show denied ones | Operational menu entries use effective API permissions across sidebar, header search and command menu; unrelated role navigation retained |
| CoA cache / manual read guard | Legacy audit cache lacked principal namespace; manual refetch bypassed scheduling-only permission check | Identity-scoped audit query with abort signals; query function checks permission too |
| Session Center refresh integration | Outer refresh invalidated old `radius/coa-logs` key after the child moved namespaces | Shared identity-scoped invalidation refreshes the actual managed audit collection |
| NAS analytics drilldown | Plain root `/traffic` link missed app basename and its destination kept a fleet-level traffic dataset | Router-aware `/radius?nas=...` link reaches the genuinely scoped NAS traffic overview |
| Nested telemetry widget | Legacy dark surfaces, invented missing zero buckets, smoothing/connected labels and fake fallback NAS address | Shared theme-aware chart, only reported samples, explicit historical byte scope, unavailable unsupported user/profile scope, real CSV and refresh controls |
| Unit consistency | Nested flow byte values used binary conversion with MB/GB labels | Shared B/KiB/MiB/GiB formatting |

Pagination total was initially suspected, then **confirmed already correct**: shared `apiFetch` unwraps envelopes and flattens `meta.total`. The adapter now validates the resulting page; no unsupported pagination defect is claimed.

## Real deployed backend observations

Diagnostics use deployed backend handlers and real data under a **read-only SQL transaction**, savepoints and statement timeout, with an ASGI dependency principal fixture. Production token/session activity and account data are not modified. Only response shapes/statuses and sanitized selected-account/profile placeholders are recorded; original credentials or account payloads are not included in this report.

Verified successful reads: global RADIUS stats, user collection/detail/rolling usage, profiles/QoS definitions, active sessions, accounting collection, quota observations, CoA metrics/logs with audit permission, profile analytics, policy registry/statistics/history and Zabbix host registry.

Specific contract checks:

- Accounting response uses `items` plus `meta.total/limit/offset/has_next/has_prev`; shared client normalization remains valid.
- A username-filtered accounting request with a future `start_date=2099-...` still returned earlier records: the date parameter is ignored by the deployed route.
- Radius-only principal: stats **200**, CoA metrics **403**. Audit permission: CoA metrics **200**.
- User domain telemetry route: **404**, also absent from captured live OpenAPI.
- Zabbix hosts request: **200 with an empty list** during this diagnostic. No actual host/series was therefore available for live RX/TX verification.
- Profile analytics `active_users` is an accounted-member aggregate, not a connectivity proof; existing corrected labels remain valid.
- No real mutation/disconnect/reconciliation/policy publish was performed by these checks.

## Per-workspace integration outcome

| Workspace | Component / data / navigation outcome |
| --- | --- |
| NAS Inventory | 72-px desktop header/18-px title, table/filter baseline and authorized discoverability verified |
| NAS details | Seven sections preserved; nested analytics permission/theme/scoped overview link corrected |
| Dashboard | Partial-panel permission behavior and current URL NAS/window filtering verified; global KPI scope retained |
| Session Center | Existing five views, managed CoA refresh, export, errors and permissions verified together |
| Users | Registry/editor/batch/export behavior preserved; menu and search permission alignment verified |
| User detail | Username-scoped accounting, real pagination, all-date labels, quotas and permission-gated audit verified |
| Guests | Guest-specific create/settings/export and cross-registry consistency regression suite passed |
| Service Profiles | Same-route search/view URLs, real detail links and editor semantics verified |
| QoS | Independent directional rate/burst windows and URL view restoration preserved |
| Profile detail | Actual configuration/member/cumulative accounting scope and return links preserved |
| Policy | Template POST/edit PATCH, required fields, permission, history and partial publish reporting regression suite passed |
| Router Bandwidth | Same-route host/period/view/search, current report refresh, aborted obsolete responses and metadata-based units verified in browser fixtures |

## Validation and comparison

| Check | Result |
| --- | --- |
| Authoritative-server ESLint / TypeScript | Passed |
| Full Vitest | **706 passed / 124 files** |
| Source-validation Vite build | Passed; isolated `/tmp` output |
| Final combined Playwright suite | **236 passed, 4 intentional duplicate mobile viewport-matrix skips, 0 failed/flaky** |
| Runtime API diagnostic | **18 real GET observations** plus two permission status checks |
| Before captures | 60: twelve main views plus three critical workflow variants, two themes, desktop/mobile |
| After main comparisons | 144: twelve views × two themes × six viewport widths |
| After workflow captures | 12: radius-only Dashboard, accounting history and NAS Analytics |
| Total curated screenshots | **216** |
| Desktop measurements | All twelve main views: 72-px headers, 18-px titles |
| Responsive page check | No document overflow in measured before/after main views; table scrolling stays inside its container |

Widths: 1920, 1440, 1280, 1024, 768 and 390 px. Final full suite uses backend-shaped pagination/permission fixtures updated from the deployed contract, including valid nested NAS analytics/flow payloads. Mutations in browser tests are intercepted.

The combined suite caught the managed Session Center CoA refresh regression; it was fixed and the entire final suite rerun successfully. The final result does not omit that failure.

### Critical before / after evidence

| Workflow | Before | After |
| --- | --- | --- |
| Radius-only Dashboard | [Mobile Midnight](assets/workspace-component-integration-2026-10-10/before/radius-only-dashboard-midnight-390.png) | [Mobile Midnight](assets/workspace-component-integration-2026-10-10/workflows/radius-only-dashboard-midnight-390.png) |
| Account history / date scope | [Desktop Dawn](assets/workspace-component-integration-2026-10-10/before/account-history-dawn-1440.png) | [Desktop Dawn](assets/workspace-component-integration-2026-10-10/workflows/account-history-dawn-1440.png) |
| Nested NAS analytics | [Desktop Dawn](assets/workspace-component-integration-2026-10-10/before/nas-analytics-dawn-1440.png) | [Desktop Dawn](assets/workspace-component-integration-2026-10-10/workflows/nas-analytics-dawn-1440.png) |

Main comparisons: [NAS](assets/workspace-component-integration-2026-10-10/after/nas-dawn-1440.png), [Dashboard](assets/workspace-component-integration-2026-10-10/after/dashboard-dawn-1440.png), [User detail](assets/workspace-component-integration-2026-10-10/after/user-detail-dawn-1440.png), [Profiles](assets/workspace-component-integration-2026-10-10/after/profiles-dawn-1440.png), [Router Bandwidth](assets/workspace-component-integration-2026-10-10/after/router-bandwidth-dawn-1440.png).

## Evidence boundaries and release state

- **[CONFIRMED]** Visual/source/permission/navigation corrections are implemented and regression-tested from the authoritative checkout.
- **[CONFIRMED]** Existing public frontend and backend remain healthy on `7e32b93e` / `2f58e098`; this audit has not deployed the new corrections.
- **[CONFIRMED]** User-domain endpoint is unavailable (404); UI distinguishes this from zero activity. This frontend correction does not create a DNS attribution backend.
- **[NEEDS VERIFICATION]** Live per-router interface telemetry where the diagnostic host registry is empty; fixture charts validate UI/contract handling, not real host measurements.
- **[NEEDS VERIFICATION]** Real NAS/Go/Rust enforcement acknowledgments and completed disconnect/device effects; fixtures and publish responses are not that proof.
- **[NEEDS VERIFICATION]** Full login/JWT/session-update workflow: the read-only API diagnostic deliberately uses a principal dependency fixture.

Complete backups, readbacks, diffs, component map, geometry, private sanitized runtime observations, unit/browser logs and checksums are preserved at:

`/home/ict-sysadmin/cniap-backups/integration-workspaces-audit-20261010/`

Source mirror and visual checksums are compared before closing the audit. Temporary preview is stopped after evidence capture. The unrelated `obsidian/04-Frontend-Internal/STRUCTURE_INTEGRATION_AUDIT.md` modification remains preserved.

Commit, clean-worktree candidate image and deployment require the next explicit release authorization.
