# Frontend Audit Report (Phase 1 Baseline)

Date: 2026-04-23
Scope: CNIAP frontend baseline and high-risk path review
Audited area: frontend app shell, providers, request boundary, dashboard/widget seam, lint/type/test/build gates

## Evidence Artifacts

- Baseline lint log: `frontend/audit/phase1/lint.log`
- Baseline type-check log: `frontend/audit/phase1/type-check.log`
- Baseline unit-test log: `frontend/audit/phase1/test-unit.log`
- Baseline Playwright log: `frontend/audit/phase1/test-e2e.log`
- Baseline production build log: `frontend/audit/phase1/build.log`

## Baseline Results (Automated)

- Lint: PASS (exit 0)
- Type-check: PASS (exit 0)
- Unit tests: PASS (23 files, 305 tests)
- Playwright E2E: FAIL (exit 1)
- Production build: PASS (exit 0)

## Findings (Severity-Ordered)

### 1) Critical - E2E gate is not executable (Playwright package/version split)

- Category: Runtime / test infrastructure / release gate
- Impact: Entire E2E verification phase is blocked; integration regressions can ship undetected.
- Evidence:
  - `playwright test` fails before running suites with:
    - `Playwright Test did not expect test.describe() to be called here`
    - `No tests found`
  - Package graph shows mixed Playwright package versions:
    - `@playwright/test 1.58.2`
    - `playwright 1.52.0`
- Affected files:
  - `frontend/package.json`
  - `frontend/playwright.config.ts`
- Reproduction:
  1. `cd frontend`
  2. `npm run test:e2e`
  3. `pnpm ls @playwright/test playwright --depth 4`
- Recommended priority: P0
- Remediation:
  - Pin `playwright` and `@playwright/test` to the exact same version.
  - Run with a narrower `testDir` (avoid root-level mixed discovery) and avoid overlapping legacy + new E2E trees in one pass unless intentional.
  - Re-run E2E gate and archive report artifact.

### 2) High - Public portal/auth flows are likely blocked by global auth guard route list

- Category: Runtime / UX / route access
- Impact: Public captive portal routes can be treated as protected routes and redirected to login, breaking guest onboarding flows.
- Evidence:
  - Root layout wraps app with `AuthGuard` via `ClientRootLayout`.
  - `AuthGuard` public routes list includes login/register/forgot-password/auth paths, but not portal routes.
  - App includes public-facing portal routes under `/portal`, `/portal/register`, `/portal/reset`.
- Affected files:
  - `frontend/src/app/ClientRootLayout.tsx`
  - `frontend/src/components/features/auth/AuthGuard.tsx`
  - `frontend/src/app/portal/page.tsx`
  - `frontend/src/app/portal/register/page.tsx`
  - `frontend/src/app/portal/reset/page.tsx`
- Reproduction:
  1. Start app
  2. Open `/cniap/portal` in logged-out state
  3. Observe redirect behavior vs expected public access
- Recommended priority: P0/P1
- Remediation:
  - Add portal paths to explicit public allowlist or split layouts so public portal is not wrapped by authenticated guard.

### 3) High - Request boundary is fragmented (mixed `apiFetch` and raw `fetch` paths)

- Category: Contract / consistency / error handling
- Impact: Inconsistent auth header behavior, inconsistent envelope unwrapping, and divergent error semantics across pages.
- Evidence:
  - Canonical client exists in `apiFetch` with auth, timeout, redirect-on-401, and response envelope unwrapping.
  - Several high-traffic/public pages and hooks use direct `fetch` paths.
- Affected files (sample):
  - `frontend/src/lib/api-client.ts`
  - `frontend/src/hooks/useWidgetRegistry.ts`
  - `frontend/src/services/exportApi.ts`
  - `frontend/src/app/analytics/reports/page.tsx`
  - `frontend/src/app/portal/page.tsx`
- Reproduction:
  1. Search for direct fetch usage: `fetch(`
  2. Compare auth/error handling and response shape to `apiFetch`
- Recommended priority: P1
- Remediation:
  - Keep raw `fetch` only for justified binary/download/public cases and codify wrapper helpers for those cases.
  - Migrate internal API calls to `apiFetch` or a specialized exported helper built on top of it.

### 4) Medium - Provider and shell complexity at root increases hydration and behavior coupling risk

- Category: Performance / architecture / maintainability
- Impact: Root shell couples many providers and global UI behaviors, increasing blast radius and startup complexity.
- Evidence:
  - Deep global provider stack in `GlobalProviders`.
  - `ClientRootLayout` includes global behavior (`PerformancePatch`, `CommandMenu`, `AuthGuard`, `ErrorBoundary`) for all routes.
  - `TimeRangeContext` includes both global state and a concrete UI component (`TimeRangeSelector`) in same module.
- Affected files:
  - `frontend/src/providers/GlobalProviders.tsx`
  - `frontend/src/app/ClientRootLayout.tsx`
  - `frontend/src/context/TimeRangeContext.tsx`
- Recommended priority: P2
- Remediation:
  - Separate route-scoped providers (public vs authenticated), and split context state from view components.
  - Keep root shell minimal and lazy-load non-critical global UI.

### 5) Medium - Dashboard/widget seam still contains legacy/typedness debt and duplicated data paths

- Category: Scalability / maintainability / type safety
- Impact: Migration seam complexity slows feature work and raises regression risk.
- Evidence:
  - Large monolithic widget registry context and type casts (`as any`, explicit ESLint suppressions).
  - Parallel dashboard data paths (`useDashboardData`, `useWidgetData`, registry-based layouts) with inconsistent typing.
  - Referenced target file (`WidgetManager.tsx`) does not exist at path in plan; indicates potential stale architecture map.
- Affected files:
  - `frontend/src/context/WidgetRegistryContext.tsx`
  - `frontend/src/hooks/useDashboardData.ts`
  - `frontend/src/hooks/useWidgetData.ts`
  - `frontend/src/components/features/engine/DashboardGrid.tsx`
- Recommended priority: P2
- Remediation:
  - Define one canonical widget data contract and retire legacy hooks incrementally behind tests.
  - Split registry context into domain modules (definitions, persistence, mutations).

### 6) Medium - Quality debt hidden by inline suppressions despite clean lint gate

- Category: Lint / quality debt
- Impact: Gate appears green while risk accumulates in suppressions and type escapes.
- Evidence:
  - Multiple `eslint-disable` and `no-explicit-any` suppression sites exist across hooks, widgets, charts, and contexts.
- Sample affected files:
  - `frontend/src/hooks/useDashboardData.ts`
  - `frontend/src/context/WidgetRegistryContext.tsx`
  - `frontend/src/components/charts/EnhancedChartsClient.tsx`
  - `frontend/src/components/ui/DateRangePicker.tsx`
- Recommended priority: P2
- Remediation:
  - Track suppressions as first-class debt item and burn down by category in Phase 3.

### 7) Low/Medium - Build warning indicates static-generation disablement on edge runtime pages

- Category: Performance / deployment behavior
- Impact: Potentially larger runtime cost and reduced static optimization for affected routes.
- Evidence:
  - Build warning: `Using edge runtime on a page currently disables static generation for that page`.
- Affected area:
  - Route(s) using edge runtime (exact route not printed in baseline log)
- Recommended priority: P3
- Remediation:
  - Identify edge-runtime routes and verify they are intentionally dynamic; move non-edge paths back to static where possible.

## Architecture Drift and Consistency Notes

- Canonical API model exists (`apiFetch`) but adoption is partial.
- Root route guard and route-level public/auth split are not fully aligned with portal use-cases.
- Widget/dashboard architecture appears mid-migration (new registry model plus legacy hooks).
- Route/component map in planning docs references at least one file path that is stale.

## Phase 1 Exit Criteria Check

- Issue catalog with severity: COMPLETE
- Reproduction steps and impacted paths: COMPLETE
- Baseline automated evidence logs captured: COMPLETE
- Manual critical path review notes: COMPLETE
- Recommended remediation priority by issue: COMPLETE

## Recommended Next Execution Order (Phase 2+)

1. Fix Playwright package/version mismatch and test discovery scoping (unblock E2E gate).
2. Fix public route allowlist/layout split for portal/authenticated boundaries.
3. Standardize request boundary usage (apiFetch-first, justified exceptions only).
4. Refactor provider/shell layering and reduce root coupling.
5. Execute suppression/type debt burn-down with targeted test additions.
6. Run full gate and compare against this baseline artifact.
