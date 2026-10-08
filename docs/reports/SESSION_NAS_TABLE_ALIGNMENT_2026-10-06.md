# Session Center — NAS-consistent tables and controls

## Source and delivery state

Authoritative source: `/home/ict-sysadmin/cniap-project`. Baseline/frontend live commit: `1bb035affeaeb03bc78e65c646e426e6e836384f`.

This implementation is applied to original server files and mirrored locally; it is not yet committed or deployed. The existing NAS registry toolbar, tables, and filter panel were inspected directly on the server and used as the visual/interaction baseline.

## Consistent components

- `SessionTableToolbar`: one named table scope, monospaced visible/loaded counts, bounded search, 36px controls, a filter-count badge, and conditional Reset. Search uses the exact NAS registry spacing, font size, background, border, and focus classes.
- `SessionFilterSelect` / `SessionFilterInput`: shared controls in a right-hand 320px drawer. The drawer traps focus, closes with Escape, restores focus to its opener, and retains changes while filtering. Reset/Clear all restores the view's defaults.
- `SessionTableCells`: Active and History now share identity, gateway/session-ID, recorded timing, and download/upload renderers. Other tabs share identity/gateway typography as applicable. Full IDs remain available in detail evidence and truncation titles.
- `SessionTableFooter`: common NAS-style loaded scope, page position, segmented Rows per page, and accessible previous/next controls.
- Optional `DataTable.footerOutside`: Session footers stay outside the horizontal table canvas, so paging controls fit the mobile viewport. The default table-footer behavior remains covered by its existing regression and NAS consumers retain it.
- Header actions follow the NAS control order: Refresh, Export, and the permission-gated reconciliation action.
- CoA uses a real sortable table instead of request cards, with identity, NAS, request type, status/error, creation time, actor, latency, and one detail action. Its four summary cards count only the current loaded audit window.

## Filter and data scope

| View | Search/filter behavior | Paging and sorting |
| --- | --- | --- |
| Active sessions | Local username/NAS/client-IP/session-ID/MAC/hostname search; loaded NAS gateway and recorded-age filters | Loaded snapshot, client paging; global active count remains separate |
| Session history | Exact username and NAS IP sent to server | Server limit/offset paging; sorting is on the loaded page |
| Authentication | Exact username and raw RADIUS reply sent to server | Server paging; challenges/unknown replies remain distinct |
| CoA audit | Exact username and year/month sent to server; NAS/status scope is the newest loaded window | Client paging within that window; Load more increases fetch limit up to 1,000, without inventing a server offset/total |
| Devices | Device-name/MAC/identity query sent to server; authorization/type filters apply to the loaded page | Server paging; export includes visible records from that loaded page |

The UI does not introduce unsupported date/NAS authentication filters. Reset may reuse a fresh matching query cache; explicit Refresh verifies the reset server query. It does not need an unnecessary network request to establish that the filters cleared.

## Confirmed Hotspot Devices runtime blocker

Live backend logs show repeated HTTP 404 for `GET /api/v1/hotspot/devices?limit=50`. The running `cniap-v2-core-backend-v2` image is `cniap-v2-backend-candidate:fa7aebb6`.

Read-only inspection of its `/api/v1/openapi.json` independently confirms that the device collection route is absent. The original server source contains the route. Evidence: `/home/ict-sysadmin/cniap-backups/sessions-nas-alignment-20261006/runtime-device-capability.json`.

The frontend now presents **Device registry unavailable on this backend**, disables inapplicable search/filter controls, suppresses repeated 404 retries, and does not display four misleading unavailable KPI values. This state has a failing-before/passing-after regression and browser coverage.

**[NEEDS ACTION]** Loading that registry requires a backend release containing the collection endpoint. The authoritative backend differs from the deployed baseline in 26 paths (including CoA/service work), so a backend release needs its own review, validation, and explicit deployment approval. This frontend change does not activate a route inside the running backend image.

## Verification

All checks ran against the authoritative server checkout:

- ESLint and TypeScript: passed.
- Full unit/regression suite: **649 tests / 113 files passed**.
- Production compilation for isolated preview: passed.
- Playwright: **56/56 passed** — 44 Session cases and 12 NAS regression cases, across desktop/mobile and Dawn/Midnight.
- Direct computed-style comparison: Session Active/History search controls match NAS height, font size, border color, and background; Active/History identity cell typography matches.
- Drawer positioning, keyboard close/focus restoration, gateway filtering/reset, server history filters, page-size/offset, CoA table/status filtering, and the observed device-404 condition: passed.
- External-footer regression: failed on the original table, then passed with the optional placement change; page transitions remain functional.
- No page-level horizontal overflow in the visual captures. Table columns retain contained horizontal scrolling while footer controls stay in the page canvas.

Verification preview: `127.0.0.1:39149`, with generated output outside the repository at `/tmp/cniap-session-nas-preview-20261006`. All screenshot mutation/API traffic is intercepted; test record values are not production data. No operational writes or service deployment were performed for this pass.

## Screenshot review

| Component | Before | Updated |
| --- | --- | --- |
| Active table | [Before](assets/session-nas-alignment-2026-10-06/before-desktop-midnight-active.png) | [After](assets/session-nas-alignment-2026-10-06/after-desktop-midnight-active.png) |
| History table | [Before](assets/session-nas-alignment-2026-10-06/before-desktop-midnight-history.png) | [After](assets/session-nas-alignment-2026-10-06/after-desktop-midnight-history.png) |
| CoA audit | [Before](assets/session-nas-alignment-2026-10-06/before-desktop-midnight-audit.png) | [After](assets/session-nas-alignment-2026-10-06/after-desktop-midnight-audit.png) |
| Shared filter drawer | — | [After](assets/session-nas-alignment-2026-10-06/after-desktop-midnight-active-filters.png) |
| Mobile History/footer | — | [After](assets/session-nas-alignment-2026-10-06/after-mobile-dawn-history.png) |
| Live device capability failure | — | [Accurate 404 state](assets/session-nas-alignment-2026-10-06/after-desktop-midnight-devices-404.png) |

![NAS-aligned Active Sessions table](assets/session-nas-alignment-2026-10-06/after-desktop-midnight-active.png)
