# Shared operational table and filter polish — 2026-10-11

## Status and source

Verified source changes are present in the authoritative checkout at `/home/ict-sysadmin/cniap-project`, based on `9daf66d4357a21b18b68923aea41bab620e779c6`. This is a pre-release checkpoint: no commit, container image build, deployment, shared-service restart, or production data mutation was performed for this polish.

Remote originals, revision backups, readback hashes, diffs, build logs, browser reports, and runtime facts are retained in `/home/ict-sysadmin/cniap-backups/table-filter-polish-20261011/`. The unrelated remote Obsidian audit modification is preserved. Local mirrors are compared with captured remote originals before copying; any conflicting local work must be retained and reported.

## Confirmed differences and changes

| Area | Before | Verified change |
| --- | --- | --- |
| Table presentation | Detail tables used generic pagination and decimal formatting for counts | Shared `OperationalTable` wraps the existing table with operational spacing, footer and pagination; integer counts render as integers, while generic default tables retain their established numeric formatting |
| Loading and empty states | Fixed ten-row skeletons differed from the operational frame; empty prompts appeared among filler rows | Loading follows the minimum operational body size, default six rows, with row classes respected; one centered empty row replaces empty filler grids |
| Filters | NAS used a separate custom drawer; other workspaces duplicated dialog structure | Shared Radix `OperationalFilterDrawer`, consistent 320px maximum width, viewport-contained height, desktop 80px top offset, scrollable fields, persistent Reset filters/Done footer, shared overlay and neutral pressed state |
| Keyboard and layering | Different implementations for focus and NAS site selection | Accessible dialog title/description, contained Tab focus, Escape/Done closing and trigger-focus restoration; shared labeled Radix selectors remain above the modal overlay |
| Pagination controls | Small NAS standalone controls and inconsistent generic/detail controls | Shared footer uses 32px row-size and previous/next controls, optional page jump, explicit loaded/matching scope, and pending-state locking |
| Row actions | Some actions faded as a group or had small icon targets | Neutral visible idle actions with 32px targets; write/read-only action-column widths follow the available controls |
| Badges and detail filters | Divergent compact badge geometry and native domain selector | Consistent minimum badge height/leading and shared labeled domain time-window selector |

NAS inventory still uses its supported cursor continuation contract: its page deliberately hides local page-size controls and displays loaded/available scope plus Load more or completion status. Standalone NAS table pagination uses the shared footer. Visual consistency does not turn a loaded cursor window into a fleet-wide filtered query.

## Scope

Shared table consumers: NAS inventory, dashboard session stream, Session Center, Users/Guests registries, Service Policies, QoS profiles, Policy Engine, user detail sessions/devices/domains/accounting, profile members and CoA audit tables.

Shared filter consumers: NAS inventory, dashboard stream, Session Center, Users/Guests, Service Policies, QoS and Policy Engine. Router Bandwidth and the canonical NAS detail dialog are covered by the existing twelve-workspace regression matrix.

## Verification

- Authoritative checkout: ESLint, `tsc --noEmit`, **711 unit tests in 126 files passed** after the final application-source edit.
- Isolated Vite production-asset validation build passed; preview ran on loopback port 39174, separately from deployed services.
- Existing workspace browser suite: **236 passed, 4 intentional duplicate-matrix skips, zero failures/flaky tests**.
- Added table/filter spec: **36 distinct scenarios validated** across desktop/mobile and Dawn/Midnight, including persistent footer, modal focus, reset/search preservation, select layering, integer counts, and detail page traversal.
- Following the shared NAS footer adjustment, NAS enterprise and the polish scenarios were checked again. The final targeted run passed 44 scenarios; four NAS geometry assertions initially assumed local paging on a cursor-based page. Those assertions were corrected to verify cursor completion and absence of local paging, and all four passed. The earlier aggregate seven-route test was split into route-specific tests to avoid exhausting a 60-second test budget. Raw development failures remain in private evidence.
- Combined final applicable coverage: **272 distinct passed scenarios and 4 intentional skips**, with the final NAS/application changes revalidated by the targeted runs. This count is not a claim that a single final run executed all 276 scenarios.
- **152 paired screenshots**: 76 before and 76 final after, seven registry/filter views plus five detail-table views, Dawn/Midnight at 1440px and 390px. Broader existing browser matrices also cover the twelve workspaces at six widths.

Screenshots and geometry are under [assets/table-filter-polish-2026-10-11](assets/table-filter-polish-2026-10-11/). Browser fixtures intercept application API requests; these checks prove frontend behavior under controlled responses, not live device enforcement or authentication integrations.

## Runtime boundary

The deployed frontend remains `cniap-v2-frontend-vite-candidate:9daf66d4`; backend remains `cniap-v2-backend-candidate:2f58e098`. Runtime identity/health/restart/OOM state is compared with the captured baseline before closing the task.

Previously documented live-service limits remain relevant to end-to-end claims: domain telemetry was absent (404), Zabbix host diagnostics returned an empty list, and RouterOS/Go/Rust policy application or disconnect acknowledgment was not established by fixture-based browser checks. This polish adds no assertion of device-side enforcement.

## Release gate

Obtain explicit authorization for the intended commit and frontend deployment. Then review the exact changed paths, commit the verified remote source, build a candidate from a clean committed worktree, preserve rollback metadata, and verify image/source identity and deployed behavior using the established release procedure.
