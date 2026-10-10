# RADIUS Profiles / QoS / Policy — NAS-aligned workspace

## Checkpoint

- Investigation started 2026-10-09; source validation completed 2026-10-10.
- Authoritative checkout: `/home/ict-sysadmin/cniap-project`.
- Base commit: `575bad19f2948425c622bc363f4c5f9e15ff47ae`.
- Implementation is in the original server files and mirrored locally. It is **uncommitted and not deployed** at this checkpoint.
- The running frontend remains `cniap-v2-frontend-vite-candidate:575bad19`; backend remains `cniap-v2-backend-candidate:2f58e098`.

## Confirmed defects corrected

1. Policy templates were treated as existing records, resulting in update attempts without an ID. Templates now open explicit create drafts and submit `POST /policy/rules`.
2. The Policy editor omitted required `slug` input and offered unsupported effects. Slug generation/validation and supported `permit`, `deny`, `drop` effects now follow the server schema.
3. QoS editing could initialize from defaults. Editors now mount with the selected record and preserve independent upload/download limits, burst rates, thresholds, windows, minimum rates, priority, and quota.
4. Save failures were swallowed by route handlers and dialogs closed despite rejection. Failed saves now retain input and error details; pending saves prevent duplicate submission and dismissal.
5. Profile/QoS and Policy/statistics loads were coupled. Independent authenticated queries now retain successful snapshots and expose retryable errors for each failed resource.
6. Policy status and advanced QoS filters were not applied. Enabled/disabled, priority, burst, and rate-bound filters now affect the loaded inventory.
7. Invented KPI trends, unsupported feature claims, and always-healthy sync indicators were removed. Statistics distinguish configured flags, loaded inventory, and backend-reported cumulative counts.
8. Deployment success was described as enforced rules. The live deployment service can return top-level `success` even when a target message ID contains `error:`. UI now checks both targets and distinguishes publishing from engine application.

## Workspace and contracts

- Shared hierarchy: header → factual KPI strip → named registry/search/Filter/Reset → view or scope row → table and external pagination footer.
- NAS-aligned semantic surfaces, neutral idle actions, keyboard focus, sticky action columns, page jump, and refresh-preserved table pagination.
- Profiles and QoS remain separate linked tabpanels. Custom attributes, schedules, vendor metadata, and existing assignments are retained when editing.
- Mbps values are converted to integer bits per second. Empty optional fields remain `null`; upload/download burst windows are independent.
- Policy writes whitelist editable fields and exclude IDs, versions, hit counters, audit projections, and A/B response metadata.
- Recursive conditions support the live comparison vocabulary and typed JSON values. Group/action controls use `type="button"` inside forms.
- Read/write controls follow `radius:read`, `radius:write`, `policy:read`, and `policy:write`; denied pages issue no protected collection reads.
- Query cache keys include authenticated identity, role, superuser status, and permissions. Requests consume abort signals; mutations cancel/invalidate the relevant identity-scoped inventories.
- Lists request up to 10,000 rows; titles and footers describe **loaded** inventory and identify reaching the list limit.
- Read-only inspection redacts sensitive RADIUS attributes. History loads on demand and labels records as backend-reported publish history.

## Validation

| Check | Result |
| --- | --- |
| Server ESLint | Passed |
| Server TypeScript `tsc --noEmit` | Passed |
| Full server Vitest | 683 tests / 118 files passed |
| Source-validation Vite build | Passed; isolated `/tmp` output |
| Browser scenarios | 158 distinct passed; 2 intentional duplicate-matrix skips |
| Final Profiles/Policy focused run | 46 passed, 2 skipped, 0 failed |
| Visual evidence | 48 after comparisons + 16 deployed-baseline captures + 8 editor screenshots |
| Remote/local source checksums | All 32 implementation/test paths matched |
| Intended-path `git diff --check` | Passed |

Browser validation covers Dawn/Midnight, desktop/mobile, template POST vs edit PATCH, slug/default validation, typed nested conditions, selected-record QoS initialization, metadata preservation, failed saves and discard, pending locks, stale refresh recovery, partial publishing, RBAC, redacted inspection, history, search, and pagination. Existing NAS, Users/Guests, and Session regression scenarios were included.

The combined regression run initially passed 156 scenarios and timed out in two multi-navigation visual tests. After giving the 24-view matrices an appropriate per-test duration, both passed. The final focused run also passed both matrices and all 44 other focused scenarios. Counts above combine distinct passing scenarios, rather than claiming a single all-green combined invocation.

Browser APIs are backend-shaped isolated fixtures. Mutation requests, deployment, and credentials in screenshots are synthetic; these tests do not change production records or publish real policies. Baseline screenshots use the running frontend image with the same intercepted fixtures.

### Measured desktop parity (1440 px, both themes)

| Geometry | NAS | Profiles | QoS | Policy |
| --- | --- | --- | --- | --- |
| Header height | 72 px | 72 px | 72 px | 72 px |
| Title font | 18 px | 18 px | 18 px | 18 px |
| Registry search X | 408 px | 408 px | 408 px | 408 px |
| Registry search width / height | 672 / 36 px | 672 / 36 px | 672 / 36 px | 672 / 36 px |
| Table top Y | 432 px | 432 px | 432 px | 432 px |

Comparison widths: 1920, 1440, 1280, 1024, 768, and 390 px. Table scrolling remains inside the registry; page/header controls do not overflow the viewport. Dialog action footers remain visible on desktop and mobile.

## Visual review

| View | Desktop Dawn | Mobile Midnight |
| --- | --- | --- |
| NAS reference | [Desktop](assets/profiles-policy-workspace-2026-10-10/after/nas-dawn-1440.png) | [Mobile](assets/profiles-policy-workspace-2026-10-10/after/nas-midnight-390.png) |
| Service profiles | [Desktop](assets/profiles-policy-workspace-2026-10-10/after/profiles-dawn-1440.png) | [Mobile](assets/profiles-policy-workspace-2026-10-10/after/profiles-midnight-390.png) |
| QoS templates | [Desktop](assets/profiles-policy-workspace-2026-10-10/after/qos-dawn-1440.png) | [Mobile](assets/profiles-policy-workspace-2026-10-10/after/qos-midnight-390.png) |
| Policy | [Desktop](assets/profiles-policy-workspace-2026-10-10/after/policy-dawn-1440.png) | [Mobile](assets/profiles-policy-workspace-2026-10-10/after/policy-midnight-390.png) |

- [QoS selected-record editor](assets/profiles-policy-workspace-2026-10-10/dialogs/desktop-qos-editor-dawn.png)
- [Profile attributes editor](assets/profiles-policy-workspace-2026-10-10/dialogs/mobile-profile-editor-midnight.png)
- [Deployed Profiles baseline](assets/profiles-policy-workspace-2026-10-10/before/profiles-dawn-1440.png)
- [Deployed Policy baseline](assets/profiles-policy-workspace-2026-10-10/before/policy-midnight-1440.png)

## Evidence and release boundary

Complete backups, source diffs/readbacks, live API contracts, validation logs, browser reports, before/after geometry, runtime state, and checksums:

`/home/ict-sysadmin/cniap-backups/profiles-policy-workspace-20261009/`

The temporary loopback source-validation preview is stopped after evidence capture. Production frontend/backend identities and healthy states are preserved; the unrelated `obsidian/04-Frontend-Internal/STRUCTURE_INTEGRATION_AUDIT.md` modification is preserved.

Commit, clean-worktree image build, and frontend recreation require the next explicit release authorization. Runtime engine application/acknowledgment remains **[NEEDS VERIFICATION]**: neither the current deploy response nor its history supplies that proof.
