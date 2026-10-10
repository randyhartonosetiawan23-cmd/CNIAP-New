# Main NAS-related workspaces — enterprise UI/UX review

## Checkpoint

- Authoritative checkout: `/home/ict-sysadmin/cniap-project`.
- Base commit: `0e5b9a4c491337ae0c2d38f20b28e33c5839a8dd`.
- Implementation is applied to original server files and mirrored locally. It is **uncommitted and not deployed** at this checkpoint.
- Production frontend remains `cniap-v2-frontend-vite-candidate:0e5b9a4c`; backend remains `cniap-v2-backend-candidate:2f58e098`.
- Backup and complete validation evidence: `/home/ict-sysadmin/cniap-backups/main-workspaces-enterprise-20261010/`.

## Scope: all twelve main workspaces

| Workspace | Route / view | Outcome |
| --- | --- | --- |
| NAS Inventory | `/radius/nas` | Verified enterprise reference and regression baseline |
| NAS detail | `/radius/nas/:id` | Canonical seven-section modal retained; validated identifiers and deterministic redirect |
| RADIUS Dashboard | `/radius` | Rebuilt NAS-aligned overview, factual KPIs, health table, scoped traffic, SLA, CoA and recoverable panels |
| Session Center | `/radius/sessions` | Verified five views, existing tables/dialogs, permission and mutation regression workflows |
| User Directory | `/radius/users` | Verified registry/editor/bulk/export workflows and responsive table parity |
| User detail | `/radius/users/:username` | Rebuilt identity heading, facts, quota observations, sessions/devices/domains/history/audit sections and permission-scoped actions |
| Guest Accounts | `/radius/guests` | Verified guest-specific registry/editor/settings workflows |
| Service Profiles | `/radius/profiles` | Added real profile analytics drilldown and profile-context return navigation |
| QoS Templates | `/radius/profiles?view=qos` | Verified independent rate/burst edit semantics and direct view navigation |
| Profile analytics | `/radius/profiles/:name` | Replaced fabricated quotas/growth/active counts with real configuration, cumulative accounting and loaded member data |
| Policy Engine | `/policy` | Verified rule/template/history/synchronization/editor workflows with the shared header refinements |
| Router Bandwidth | `/monitoring/router-bandwidth` | Rebuilt host/period/interface selection, current-report refresh, unit-aware charts and loaded-sample export |

## Confirmed defects and corrections

1. Profile analytics displayed fixed 18-hour / 50-GiB usage, 65% / 42% consumption, 20%-derived active users, +4.2% growth, a fixed two-device policy and inert configuration/audit controls. The page now renders live definitions, explicit cumulative endpoint metrics and loaded account membership. Configuration and related-workspace links work.
2. User details lacked an actual identity heading and stayed in a skeleton when the account request failed. The route now has the 72-px / 18-px operational header and explicit failed/loading/available states with retry.
3. User disconnect controls were exposed without UI write permission and dispatched directly. They now require `radius:write`, confirmation, synchronous duplicate-request guards, pending dismissal lock and retained error details. An accepted request is not described as proven session closure.
4. Account kbps values were divided by 1024 while labelled Mbps, and absent overrides were declared unlimited. Values now use decimal conversion and distinguish an explicit zero from an override not set on the account.
5. User quota errors were presented as zero usage, and session start time was called last-seen. Missing observations now remain unknown; device observation timestamps and session-start timestamps have distinct labels.
6. The dashboard showed a fixed 99.8% authentication success and sample 12-ms latency; refresh covered only two queries. Its independent data panels now refresh together and do not invent percentages or latency. Zero monitored NAS is not treated as full compliance.
7. Router Bandwidth forced theater mode, selected only a fixed host name and did not reliably refresh a report for an unchanged host. It now retains normal application navigation, allows source-host selection and refreshes the actual selected report and metadata.
8. Interface charts filled missing directional samples with zero and labelled source values as bytes/second without consulting item units. Missing directions remain gaps; bps / Bps conversion uses Zabbix item metadata and absent metadata keeps explicit source-unit labels. RX/TX is described as interface direction.
9. Generic legacy charts forced dark backgrounds and smoothing even on Dawn. The new operational chart follows Dawn/Midnight, preserves reported sample order/gaps and disables interpolation/animation for measured values.
10. Detail views and registry return links lost profile context; the profile analytics route was not reachable from its name cell. Encoded profile drilldown, exact search-context return and direct QoS view selection now work.

## Design and lifecycle

- NAS-aligned header, title, KPI density, semantic surfaces, neutral idle actions, focus, filter drawer and flat panels.
- Registry pages retain named search → scope/view → table ordering. Detail views use the same header/KPI language with keyboard-linked section tabs and compact definition lists.
- Desktop titles are 18 px; header controls are 36 px. Mobile headers wrap actions and keep long identity titles bounded with their full accessible name/title.
- Source-scoped authenticated query keys include identity, role and permissions. Requests consume abort signals; superseded router responses cannot replace the selected host's view.
- Panels distinguish successful zero, unavailable data, stale snapshot, loading and partial failure. Dependent heavy views load when opened.
- User usage is explicitly rolling 30 days. Loaded profile members use current-calendar-month UTC projection values; profile aggregate accounting is cumulative.
- Exports identify loaded scope. Interface CSV preserves raw source value, direction, timestamp and source units.
- No production records, policy publishes or NAS disconnects were performed by browser verification; mutation tests use isolated backend-shaped fixtures.

## Contract evidence and limits

- The live profile analytics payload's `active_users` is computed from distinct joined accounting members. It is labelled **Accounted members**, not current connectivity.
- **Confirmed backend contract:** the network-trend route does not accept `username`; analytics aggregate models do not carry `groupname`. Therefore detail pages no longer request this endpoint as a user/profile-scoped timeline. User history uses its actual username-filtered accounting collection; profile member activity uses actual group membership in the loaded account snapshot. Backend filtering correctness is not claimed repaired by this frontend change.
- **[NEEDS VERIFICATION]** User domain telemetry is not declared in the captured live RADIUS OpenAPI paths. The UI explicitly distinguishes endpoint unavailability from zero activity and permits manual retry.
- Router advanced analytics omits explicit rate units. The existing item-metadata endpoint supplies units when available; missing/ambiguous units remain source units.
- Loaded collection limits remain explicit: account/profile inventories 10,000, user open/history records 200, latest device history 10, dashboard failures 50 and Zabbix hosts 1,000.

## Validation

| Check | Result |
| --- | --- |
| Authoritative-server ESLint | Passed |
| TypeScript `tsc --noEmit` | Passed |
| Full server Vitest | **692 tests / 120 files passed** |
| Vite source-validation build | Passed; isolated `/tmp` output |
| Final combined Playwright run | **204 passed, 4 intentional duplicate mobile-matrix skips, 0 failed/flaky** |
| Baseline screenshots | 48: twelve views × two themes × desktop/mobile |
| After comparison screenshots | 144: twelve views × two themes × six widths |
| Pending/error dialog screenshots | 4 |
| Source readback / intended diff | Exact server paths checked; whitespace validation passed |

Widths: 1920, 1440, 1280, 1024, 768, 390 px. Browser scenarios cover all twelve pages, seven NAS detail sections, the existing Session/User/Guest/Profile/Policy workflows, user/read-only permissions, rejection/retry, profile links, scoped account history, missing telemetry, maintenance confirmation, router refresh/host-switch races, units, theme and page overflow.

The first combined pass exposed a test-position assumption: selecting the below-fold mobile QoS tab naturally scrolls the header away. The test now reviews header controls after explicitly bringing the header into view. The final full combined run is all green; no failed assertion is excluded from the reported final result.

### Selected visual evidence

| View | Desktop Dawn | Mobile Midnight |
| --- | --- | --- |
| NAS reference | [Desktop](assets/main-workspaces-enterprise-2026-10-10/after/nas-dawn-1440.png) | [Mobile](assets/main-workspaces-enterprise-2026-10-10/after/nas-midnight-390.png) |
| Dashboard | [Desktop](assets/main-workspaces-enterprise-2026-10-10/after/dashboard-dawn-1440.png) | [Mobile](assets/main-workspaces-enterprise-2026-10-10/after/dashboard-midnight-390.png) |
| User detail | [Desktop](assets/main-workspaces-enterprise-2026-10-10/after/user-detail-dawn-1440.png) | [Mobile](assets/main-workspaces-enterprise-2026-10-10/after/user-detail-midnight-390.png) |
| Profile analytics | [Desktop](assets/main-workspaces-enterprise-2026-10-10/after/profile-detail-dawn-1440.png) | [Mobile](assets/main-workspaces-enterprise-2026-10-10/after/profile-detail-midnight-390.png) |
| Router Bandwidth | [Desktop](assets/main-workspaces-enterprise-2026-10-10/after/router-bandwidth-dawn-1440.png) | [Mobile](assets/main-workspaces-enterprise-2026-10-10/after/router-bandwidth-midnight-390.png) |

Before comparisons: [Dashboard](assets/main-workspaces-enterprise-2026-10-10/before/dashboard-dawn-1440.png), [User detail](assets/main-workspaces-enterprise-2026-10-10/before/user-detail-midnight-1440.png), [Profile analytics](assets/main-workspaces-enterprise-2026-10-10/before/profile-detail-dawn-1440.png), [Router Bandwidth](assets/main-workspaces-enterprise-2026-10-10/before/router-bandwidth-dawn-1440.png).

## Release boundary

The authoritative source and local mirror are the completed implementation workspace. The temporary source-validation preview is stopped after evidence collection. Running frontend/backend identities and the unrelated `obsidian/04-Frontend-Internal/STRUCTURE_INTEGRATION_AUDIT.md` change are preserved.

Commit, clean-worktree image candidate, and deployment require a new explicit release instruction for this implementation.
