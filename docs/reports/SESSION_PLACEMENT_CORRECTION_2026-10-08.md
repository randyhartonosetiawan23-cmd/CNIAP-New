# RADIUS Session & Audit Center — placement correction against NAS

## Scope and status

NAS is the reference. This pass updates only Session Center components and their tests. Original server source: `/home/ict-sysadmin/cniap-project`; committed/live baseline: `71933110fc1375b1cfd0a6a9ed88419fd7325bdc`.

The correction is applied to the authoritative server source and mirrored locally. It is not yet committed or deployed. NAS page/component source has no diff from the baseline.

## Confirmed cause of the mismatch

Previous verification compared search size and styling but did not compare its position within the full page structure.

- NAS: **KPI → registry/search/Filter/Reset toolbar → inventory-view controls → table**.
- Previous Session Center: **KPI → tabs → search/Filter/Reset toolbar → table**.

The misplaced tab row pushed the Session toolbar 48px below the NAS position. The new browser regression failed on the previous implementation (`afterMetrics`: NAS 0px, Session 48px).

The unavailable-device summary also expanded the intrinsic title column. Its search began 26.6px to the right of the NAS search and lost that width at the narrower desktop breakpoint.

## Implemented correction

- Session Center now uses **KPI → search/Filter/Reset → Session view controls → table** in actual DOM order, on desktop and mobile.
- `SessionViewNavigation` occupies the same secondary-control location and segmented-control pattern as the NAS inventory-view row. It selects Session datasets rather than adding inapplicable NAS hierarchy actions.
- The table panels follow their controlling tablist, with one unique view selector, linked tab/panel IDs, arrow/Home/End navigation, and focused-tab restoration after changing the mounted workspace.
- The desktop title slot stays at the NAS 160px reference width. Long unavailable-state summaries retain their full text and tooltip but cannot shift the search column.
- Filter open/closed text styling follows NAS. Reset stays beside Filter rather than moving the search to a separate row on desktop.
- The border/gap between secondary controls and the data table matches NAS. Desktop table start is 70px after the search-toolbar bottom; the table gap after the view-control row is 9px, including the table border.

Existing filter contracts, local/server scopes, pending-write guards, export scope, detail evidence, and the missing-backend-capability message are retained.

## Measured comparison

At 1440×1000, before horizontal scrolling, NAS and the corrected Active/History/Auth/CoA views all measure:

| Metric | NAS | Session |
| --- | ---: | ---: |
| Search left offset within workspace | 188px | 188px |
| Absolute search X | 408px | 408px |
| Search width | 672px | 672px |
| Toolbar top after KPI section | 0px | 0px |
| Table top after search toolbar | 70px | 70px |
| Table gap after secondary controls | 9px | 9px |

Devices with HTTP 404 also retain the same search X/width and Filter placement, while omitting table/summary metrics that cannot be established.

The geometry audit checks absolute/relative search position, width, search vertical alignment, Filter/Reset position/right inset, the toolbar/KPI boundary, and the post-view table gap at **2000, 1440, 1024, 768, and 390px**. Both initial and Reset-visible states were captured. Final discrepancy list: **empty** (0.5px tolerance).

At narrower widths, the different number of legitimate view controls can wrap differently; verification compares the control-row boundary and subsequent table gap rather than inventing empty padding to imitate unrelated actions.

## Verification

- Final authoritative ESLint, TypeScript, and full unit suite: **651 tests / 113 files passed**.
- Final Playwright suite: **70/70 passed** (58 Session cases and 12 NAS regressions).
- Placement regression: failed before the DOM-order correction, passed afterward.
- Unavailable-device column alignment regression: passed after fixed title-slot correction.
- Keyboard tab/panel linkage, focus restoration, filter drawer, reset, search clear, paging/cache recovery, details, clipboard feedback, and duplicate-request guards: passed.
- 55 same-viewport placement screenshots plus complete rectangle data: `/home/ict-sysadmin/cniap-backups/session-placement-20261008/after-viewport/geometry.json`.
- Original source backup: `/home/ict-sysadmin/cniap-backups/session-placement-20261008/source-before/`.

No production data mutations, backend changes, service restarts, or deployments were performed in this pass. The Hotspot Devices collection endpoint still requires the previously identified backend release.

## Direct comparisons

- [NAS reference, 1440px](assets/session-placement-2026-10-08/1440-nas.png)
- [Corrected Active Sessions, same viewport](assets/session-placement-2026-10-08/1440-active.png)
- [Corrected History with Reset visible](assets/session-placement-2026-10-08/1440-history-reset.png)
- [Corrected CoA, same viewport](assets/session-placement-2026-10-08/1440-audit.png)
- [Unavailable Devices without search-column drift](assets/session-placement-2026-10-08/1440-devices.png)
- [Mobile ordering](assets/session-placement-2026-10-08/390-active.png)

![NAS reference](assets/session-placement-2026-10-08/1440-nas.png)
![Corrected RADIUS Session & Audit Center](assets/session-placement-2026-10-08/1440-active.png)
