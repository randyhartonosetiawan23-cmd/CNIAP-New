# RADIUS Users / Guests — shared enterprise workspace

## Status

Implementation is updated in the authoritative server checkout at
`/home/ict-sysadmin/cniap-project`, based on
`cf3362807e20ec3a70b208cf3b6ba56f761a1eb1`.
Source, regression tests, lint, TypeScript, isolated Vite build, and browser
verification are complete. The changes have not been committed or deployed.

Production remains on `cniap-v2-frontend-vite-candidate:cf336280`. Both the
frontend and `cniap-v2-backend-candidate:fa7aebb6` were verified healthy with
zero restarts and `OOMKilled=false`. NAS source was used as the reference and
has no changes in this implementation.

## Confirmed contracts and findings

- The live OpenAPI exposes Users collection/read/create/update/delete and guest
  portal configuration/profile routes. Users collection accepts `skip`, `limit`,
  and username search `q`, and returns an array, without collection totals.
- Guests are RADIUS accounts identified by the `guest_` username prefix. The
  public portal generates `guest_{mac_clean}`. There is no guest-only collection
  or guest-scoped server export parameter in the inspected API contracts.
- The former Guest create flow put a fabricated account in `editingUser`,
  disabled its username field, and selected PATCH instead of POST.
- The former Guest export called the unfiltered all-user XLSX endpoint while
  describing its result as a guest registry export.
- Both registries replaced projected per-user session counts with counts from
  a separate active-session sample limited to 500. A missing or capped sample
  could therefore erase or undercount sessions.
- Authentication-success metrics were active-session counts; authentication
  and failure trends were generated with `Math.random()`. Guest trend values
  additionally assumed a fixed 25% of global traffic. Those were not observed
  authentication statistics.
- Failed registry refreshes replaced rows with an empty array, updated the sync
  timestamp, and turned unavailable diagnostics into zeros.
- Parent submit handlers caught API errors and closed dialogs themselves,
  defeating the editor's failure/Apply lifecycle. Empty metadata edits became
  `undefined`, preventing intentional clearing.
- Flat QoS changes were processed before full `custom_attributes` replacement.
  Sending the original attribute array could restore the previous limits.
  This ordering, canonical `upk/downk` rate format, and per-user session
  projection were also verified by read-only inspection of the running backend's
  original service source, not just the newer repository snapshot.
- Guest profile bandwidth is in **bits per second**, from
  `RadiusBandwidthProfile`; its Mbps preview must divide by 1,000,000. The former
  dialog divided by 1,000. Billing's separate Kbps model is not this contract.

## Implementation

The two routes now delegate to `UserRegistryWorkspace` with an explicit registry
kind. They share orchestration, header, metrics, search/filter/reset controls,
table, controlled selection, pagination, mutation lifecycle, and account editor.

- NAS ordering: header → KPI → named/bounded search and Filter/Reset → scope row
  → table. Header is 72px / 18px title; search is 36px / 12px with a 160px desktop
  title slot and 672px maximum width. Scope-to-table spacing follows NAS.
- Semantic Dawn/Midnight surfaces, compact selection, visible row actions,
  external responsive table footer, 10-row initial pagination, and persistent
  dialog action footers. Bulk controls retain the NAS bottom-bar placement.
- Metrics report loaded/enabled/disabled accounts, projected concurrent sessions,
  and recorded 30-day usage. There are no fabricated authentication trends or
  implied 24-hour success/failure totals.
- Registry failures retain the last successful snapshot and timestamp, show a
  retryable state, and pause account mutation/export controls. Older requests
  cannot overwrite a newer snapshot. WebSocket events refresh authoritative
  counts instead of incrementing anonymous/possibly duplicated deltas.
- Search includes username, name, department, comment, and group. Legacy stored
  `online`/`offline` filter keys remain compatible but are explicitly labeled
  **Enabled/Disabled authorization**, separate from live session connectivity.
- Guest creation uses a separate initial-values contract and a null edit record;
  only POST is used. Portal credential/profile defaults are used when available;
  there is no hardcoded fallback password. Create has a single submission action;
  Apply is available for edits and stays open.
- Credential validation matches the API's 1–64-character username whitelist and
  4–128-character password policy. Username case is preserved. Failure retains
  input, password rotation is omitted when blank, and metadata can be cleared.
- Changed QoS is expressed in one canonical custom-attribute set. Removed limits
  are removed from that set; unchanged advanced rate strings are preserved.
  Password/QoS attributes cannot be added through the generic attribute editor.
- Batches run in chunks of at most five requests. Outcomes are reported per
  completed/failed group, failed rows stay selected, and hidden selection is
  pruned when filters or data change. Synchronous pending guards prevent duplicate
  writes. Destructive actions use the shared confirmation flow.
- Disconnect results report acknowledged requests and the endpoint's maximum
  20 accounting sessions considered. Deleting/disabling an account is not
  described as automatically closing existing sessions.
- Default export is escaped CSV for **all visible matching rows in the loaded
  snapshot**, across table pages. Guest CSV is additionally constrained to guest
  usernames. Users retain a separately labeled all-registry server XLSX option
  with its 10,000-account limit and no local filters. Import/export duplication in
  the import dialog is consolidated into the registry header.
- Guest settings are available after a successful guest-profile capability
  request, whose server role gate matches policy updates. This avoids guessing
  authorization from frontend role labels. Credentials are masked, retention is
  validated, and failed/pending saves preserve the dialog. Only owned guest-policy
  fields are sent, leaving unrelated portal settings to the API merge contract.

## Verification

All checks were run against the authoritative server checkout:

- `pnpm test`: **666 tests / 116 files**, ESLint and TypeScript passed.
- Isolated Vite production validation build passed; output stayed under `/tmp`.
- Playwright: **46/46** desktop/mobile cases passed, including Users/Guests
  regressions, updated legacy Users smoke checks, and NAS enterprise checks.
- Final visual audit: **92 screenshots** across Midnight and Dawn, five widths
  (2000, 1440, 1024, 768, 390), initial/reset states, and editor/limits/attributes/
  import/settings dialogs. Geometry comparison reported **zero discrepancies**
  for search placement/size, Filter/Reset placement, immediate KPI-to-toolbar
  placement, and desktop table placement, using a 0.5px tolerance.
- At 1440px, NAS / Users / Guests search X is **408px**, width **672px**, height
  **36px**, and table Y is **432px**. The search origin is **188px** into content.
- The initial production comparison contained 30 additional baseline screenshots.
  Before repair, Users search was 1011px wide / 32px high at X232, and Guests
  search was 1035px wide at X232. Neither had the shared reset workflow.
- Browser API mutations were intercepted with backend-shaped fixtures; no
  production account/config/database writes were made during verification.
- Intended local original files matched server backups before mirroring. Source
  readback, scoped remote diff, and SHA-256 checks were captured; unrelated
  Obsidian and pre-existing local NAS/Session/Rust/backend work was preserved.

### Visual examples

| Midnight | Dawn |
| --- | --- |
| [Users desktop](assets/users-guests-2026-10-09/midnight/1440-users-initial.png) | [Users desktop](assets/users-guests-2026-10-09/dawn/1440-users-initial.png) |
| [Guests desktop](assets/users-guests-2026-10-09/midnight/1440-guests-initial.png) | [Guests desktop](assets/users-guests-2026-10-09/dawn/1440-guests-initial.png) |
| [Guest create / mobile](assets/users-guests-2026-10-09/midnight/390-guests-create.png) | [Guest create / mobile](assets/users-guests-2026-10-09/dawn/390-guests-create.png) |
| [Guest settings](assets/users-guests-2026-10-09/midnight/1440-guests-settings.png) | [Guest settings](assets/users-guests-2026-10-09/dawn/1440-guests-settings.png) |

Full backup, diff, live contracts, checksums, build/test logs and browser evidence:
`/home/ict-sysadmin/cniap-backups/users-guests-20261008/`.

## Deployment gate and remaining scope

The verified implementation is in the original server files, not inside a
running container. Production frontend has no source bind mount, so these source
changes require a new frontend image/release before appearing at the public URL.

Next release steps require explicit approval: commit the reviewed Users/Guests
paths, build from a clean worktree of that commit, then deploy only
`frontend-vite` with rollback metadata and post-deployment verification.

[NEEDS VERIFICATION] Operational end-to-end NAS authentication/session closure
after real account policy changes remains a live operational exercise; mocked UI
mutation tests establish request and interaction correctness, not RouterOS or
FreeRADIUS outcome. Collection scope is explicitly capped at 10,000 loaded
accounts; completeness is not asserted if that limit is reached.
