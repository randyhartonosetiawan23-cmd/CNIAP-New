# Users / Guests table parity — NAS reference

## Status

The prepared corrections are in the original server source under
`/home/ict-sysadmin/cniap-project`, based on
`2f58e0988a9bb5b047c2e3de18d393cb9370fcba`. Source backups, exact readback,
regressions and scoped diffs are captured. The new table changes are **not
committed or deployed**.

## Supplied-image analysis

- Header and row checkboxes did not share the same horizontal center.
- Action cells used one solid background across all rows, interrupting zebra
  striping and hover/selection continuity.
- The destructive icon remained red in idle state, unlike the NAS neutral
  toolbar with contextual destructive emphasis.
- Name and Department shared a single truncated line, reducing usable account
  context despite a wide identity column.
- Session counts were right aligned, while the NAS reference uses a centered
  numeric treatment.
- The Snipping Tool notification shown over some captures is a Windows overlay;
  it is excluded from application layout comparisons.

## Confirmed geometry and regression evidence

Before implementation, new browser regressions failed against the running public
frontend on desktop and mobile. The checkbox displacement was **12.25px**.

| Desktop measurement (1440px, Midnight) | NAS | Users before | Guests before | Users/Guests after |
| --- | ---: | ---: | ---: | ---: |
| Header-to-row checkbox center offset | 0px | -12.25px | -12.25px | **0px** |
| Selection column width | 56.5px | 32px | 32px | **56px** |

The fixed table forced a 32px selection column while the cell padding, header
wrapper and checkbox interaction target needed more room. That overflow shifted
the row control relative to its header. Auto-layout NAS naturally allocated the
required width.

## Prepared corrections

### `frontend/src/components/ui/DataTable.tsx`

- Fixed-layout selection allocates a 56px column and centers both checkbox
  interaction targets and visual boxes.
- Auto-layout selection retains its existing NAS behavior.
- Added optional `stickyActions`, defaulting to false. Positioning is applied to
  the actual Action column, including loading/filler cells, rather than a broad
  `td:last-child` selector that could also affect empty states.
- Sticky Action cells inherit the row's opaque zebra/hover surface. Selected
  sticky rows use an opaque semantic color mix, avoiding scroll-through bleed.
- Sticky cells do not independently animate the inherited background: a second
  color transition caused measurable alpha/hover lag behind the row transition.

### `frontend/src/components/features/radius/users/UserTable.tsx`

- Both routes retain this shared table and opt into sticky Action rendering.
- Name and Department have separate bounded lines with full-value titles.
  Identity remains inspectable and comments remain available via inspection,
  editing and CSV.
- Uniform 72px desktop / 88px mobile rows accommodate metadata and bounded
  two-line mobile identifiers without uneven wrapping.
- Identity uses the NAS bold primary hierarchy. Session values are centered;
  positive open-accounting counts have contextual information color.
- Action order follows the NAS operational pattern: session action, edit,
  inspect, delete. Idle controls are neutral, with hover/focus visibility and
  destructive color applied contextually.
- Removed route-level selectors that forced the Action lane background and
  positioning independently of actual table state.

Data fetching, backend contracts, pagination behavior, CSV scope and mutation
permission guards remain covered by the existing workflow regression suites.

## Verification

- Authoritative-server `pnpm test`: **671 tests / 116 files passed**, including
  ESLint and TypeScript.
- Isolated Vite production validation build passed; assets stayed under `/tmp`.
- Playwright: **112/112** desktop/mobile cases passed for Users/Guests, NAS and
  Session Center, including the new table regressions.
- Four new regression executions failed before the fix and passed afterward.
- Visual comparisons: **76 after screenshots** and **46 before screenshots**,
  covering Midnight/Dawn, six after widths (1920, 1440, 1280, 1024, 768, 390),
  idle, horizontal scroll, hover and selected states. The after checks reported
  **zero discrepancies** for selection alignment, Action surface continuity and
  mixed-record row density.
- NAS source was the reference and has no edits. Shared defaults remain covered
  by NAS and Session browser cases.
- Browser APIs used backend-shaped fixtures. No real account/config mutations
  were performed for this visual review.

### Visual review

| State | Midnight | Dawn |
| --- | --- | --- |
| Users | [Desktop](assets/users-guests-table-parity-2026-10-09/after/midnight-1440-users-idle.png) | [Desktop](assets/users-guests-table-parity-2026-10-09/after/dawn-1440-users-idle.png) |
| Guests | [Desktop](assets/users-guests-table-parity-2026-10-09/after/midnight-1440-guests-idle.png) | [Desktop](assets/users-guests-table-parity-2026-10-09/after/dawn-1440-guests-idle.png) |
| Users selected | [Desktop](assets/users-guests-table-parity-2026-10-09/after/midnight-1440-users-selected.png) | [Desktop](assets/users-guests-table-parity-2026-10-09/after/dawn-1440-users-selected.png) |
| Guests scrolled | [Mobile](assets/users-guests-table-parity-2026-10-09/after/midnight-390-guests-scroll.png) | [Mobile](assets/users-guests-table-parity-2026-10-09/after/dawn-390-guests-scroll.png) |

Backup, source diff, red/green traces, build/check logs, geometry and screenshots:
`/home/ict-sysadmin/cniap-backups/users-guests-table-parity-20261009/`.

## Release preparation

The change inventory consists of two runtime source files, one new browser
regression spec, this report and its visual evidence. A new frontend commit,
clean-worktree image build and explicitly authorized `frontend-vite` deployment
are required before the public pages receive these table corrections.
