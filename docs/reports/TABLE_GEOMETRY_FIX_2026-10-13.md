# Table geometry and visual consistency corrections — 2026-10-13

## Status

Verified source fixes are present in the authoritative checkout `/home/ict-sysadmin/cniap-project`, based on deployed commit `ccfe7eea20b05ac9f85f08555125940cbb9378c0`. These new changes are a pre-release checkpoint; they have not been committed, image-built, or deployed. The deployed frontend remains `cniap-v2-frontend-vite-candidate:ccfe7eea`.

Originals, revision backups, source diffs/readback hashes, source-validation build logs, browser reports and screenshot geometry are retained under `/home/ict-sysadmin/cniap-backups/table-geometry-fix-20261011/`. The directory name is retained from the preparation label; final verification occurred on October 13.

## Confirmed causes and fixes

| Finding | Confirmed cause | Fix and verification |
| --- | --- | --- |
| NAS actions encroach on neighboring telemetry | Default action-column width 110px was insufficient for four 32px actions plus spacing/padding | Permission-aware widths 184/148/112/80px; fixed layout with a minimum derived from actual column widths; opaque pinned Action surface and edge separator; visible overflow directions with keyboard-operable arrows |
| Unclear access to offscreen NAS columns | A wide table had no explicit continuation controls | Named focusable scroll region and directional controls; all telemetry remains available, including complete Outage/SLA header at the right-hand end. This does not claim all eleven data columns fit every viewport |
| Checkbox contrast differs across NAS/Users/Guests | Users overrode the shared border with a faint token; generic styling contained hardcoded dark colors | Shared semantic operational checkbox border/background and checked colors; border contrast measured >=3:1 on row surfaces in both themes |
| Checked marker can remain invisible | Nested marker incorrectly used a peer selector even though it was not a sibling of the input | Controlled visible marker; native indeterminate select-all state and accessible mixed state; keyboard and native state regressions |
| Guest identity appears above the row center | Metadata reserved 30px even with only one subtitle | Natural metadata height, preserving the row frame; Guest identity/status centers differ by <=2px; fixture usernames fit their cells |
| Profiles/Rules absorb excessive whitespace | Identity columns were unsized while other columns had fixed widths | Explicit relative weights and measured pixel allocation after reserving fixed selection/action widths. CSS calc-based col widths were rejected during visual review because the browser treated them as equal columns |
| Profile row heights differ with policy flags | 180px Session policy plus wrapping badge container produced multiple badge lines | 280px policy allocation, proportionate columns and one badge line; mixed zero/one/two badge rows stay 72px (<=1px measurement tolerance) at 1280/1440/1920px |
| Role badges look like health state | CORE/SW/AP reused health-like green/amber/blue treatments | Shared neutral categorical badges for device role and account groups; connectivity/authorization retain meaningful status colors |
| Locale changes table grouping/decimals | Counters used browser locale while byte formatting used a decimal point; rate formatting also used browser locale | Shared explicit en-GB numeric formatter for affected operational cells, footer counts, byte labels and profile rates; Indonesian-locale browser checks cover `1,127,275`, `35.08 MB`, and `12.75 Mbps` |
| Selected row/action briefly show different colors | Row background animated while the opaque pinned cell changed immediately | Synchronized immediate operational row surface; the existing desktop/mobile zebra/hover/selected parity regression passes |

Profile/QoS copy uses “No description”, configured vendor fields use “Not set”, and device limits use singular/plural labels. Source configuration values and identifiers are not inferred from screenshot spelling; the suspected “Mahsiswa” record spelling remains a separate data-verification question.

## Coverage

- ESLint and TypeScript passed against authoritative source.
- **715 unit tests across 127 files passed** after the final application-source edit.
- Isolated Vite source-validation build passed; loopback preview port 39178 is separate from deployed services.
- Broad existing browser suite: 271 passed, 4 intentional duplicate-matrix skips, one selected-row/action transition mismatch found.
- After fixing that mismatch, targeted final geometry and table-parity suite: **22 passed, 2 intentional mobile duplicate-width skips**, zero failures/flaky tests. The desktop geometry scenarios explicitly measure 1280/1440/1920px; mobile overflow/alignment/checkbox scenarios remain active.
- Combined final applicable coverage: **290 distinct passed scenarios, 6 intentional skips**. This is merged coverage with the failed parity case replaced by its successful final regression; it is not a claim that a single final run executed all scenarios.
- **112 paired stress-data screenshots**: 56 before and 56 final after, Midnight/Dawn at 390/1280/1440/1920px for NAS, Users, Guests, Profiles, QoS and Policy; NAS left/right scroll states are both captured.
- Stress fixtures include long account metadata, one-line guest metadata, four NAS actions, mixed profile policy flags, large counters, and Indonesian browser locale.

Earlier development runs, including the corrected missing await in a keyboard-focus test, remain in private evidence. No failed test was removed to hide application behavior.

## Evidence and runtime boundaries

See [assets/table-geometry-fix-2026-10-13](assets/table-geometry-fix-2026-10-13/) for screenshots and measured before/after geometry. Source/local mirror checksums are verified before closing this checkpoint.

Frontend and backend container identity/image/health/restart/OOM state is compared with the captured baseline. The unrelated remote Obsidian modification remains preserved. Browser API requests are intercepted by isolated fixtures: these tests verify frontend behavior, not device-side enforcement, real login/JWT integration, or completeness of live telemetry.

## Release gate

Obtain explicit authorization for the new source commit and frontend deployment. Review exact intended paths, commit the verified remote source, build from a clean committed worktree and follow the existing candidate/rollback/runtime-public verification procedure.
