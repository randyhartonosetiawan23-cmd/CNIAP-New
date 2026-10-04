// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Lock the RADIUS Session route to the verified NAS page hierarchy.
// REASON  : Browser audit confirmed that typography parity did not remove the extra navigation and KPI layers before the Session workspace.
// IMPACT  : Frontend presentation regression coverage only; RADIUS data, API calls, and mutation handlers remain unchanged.
// REF     : RADIUS-SESSIONS-NAS-STRUCTURE-AUDIT-2026-09-19

// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for Session alignment, responsive KPI density, and tab semantics.
// REASON  : Browser geometry audit found an extra route inset, a taller KPI layer, and incomplete tab relationships.
// IMPACT  : Frontend layout and accessibility contracts only; RADIUS data and mutation behavior remain unchanged.
// REF     : RADIUS-UI-LAYOUT-AUDIT-2026-09-19

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const routeSource = readFileSync("src/app/radius/sessions/page.tsx", "utf8");
const monitorSource = readFileSync("src/components/features/radius/SessionMonitor.tsx", "utf8");
const controlSource = readFileSync("src/components/features/radius/sessions/SessionControlHeader.tsx", "utf8");
const gridSource = readFileSync("src/components/features/radius/sessions/SessionObservabilityGrid.tsx", "utf8");
const tableSource = readFileSync("src/components/ui/DataTable.tsx", "utf8");
const tabSource = readFileSync("src/components/features/radius/nas/NasTabBar.tsx", "utf8");
const renderedRouteSource = routeSource.replace(/^\/\/.*$/gm, "");

describe("RADIUS session route visual contract", () => {
   it("uses shared enterprise surfaces and accessible tab states", () => {
   expect(routeSource).toContain('data-testid="radius-sessions-page"');
   expect(routeSource).toContain('<SessionControlHeader');
   expect(routeSource).toContain('data-ui-contract="session-control-strip"');
   expect(controlSource).toContain('data-ui-contract="page-header"');
    expect(tabSource).toContain('aria-selected={selected}');
   expect(routeSource).toContain("bg-surface-0");
   expect(routeSource).toContain("bg-surface-1");
   expect(controlSource).toContain("rounded-none");
   expect(tabSource).toContain("focus-visible:ring-2");
   expect(renderedRouteSource).not.toMatch(/font-black|tracking-widest|transition-all|shadow-xl|shadow-black/);
  });

 it("keeps the empty live-session state compact and explicit", () => {
  expect(routeSource).toContain('data-ui-contract="session-workspace"');
  expect(monitorSource).toContain("minRows={0}");
  expect(monitorSource).toContain('emptyTitle="No active sessions"');
  expect(monitorSource).toContain('emptyDescription="RADIUS has not reported an active session yet."');
  expect(tableSource).toContain("py-16");
  expect(tableSource).not.toContain("py-24");
  expect(tableSource).not.toContain("zoom-in-95");
  expect(tableSource).not.toContain("shadow-[inset_0_0_20px");
 });

  it("uses the NAS page hierarchy instead of stacked route-local layers", () => {
   expect(routeSource).toContain('<SessionControlHeader');
   expect(routeSource).toContain('<SessionObservabilityGrid');
   expect(routeSource).toContain('data-ui-contract="session-control-strip"');
   expect(routeSource).toContain('data-ui-contract="session-workspace"');
   expect(routeSource).not.toContain('data-ui-contract="session-navigation"');
   expect(routeSource).not.toContain('<MetricCard');
   expect(controlSource).toContain('data-ui-contract="page-header"');
   expect(controlSource).toContain('min-h-[72px]');
   expect(gridSource).toContain('data-ui-contract="session-observability-grid"');
    expect(gridSource).toContain('md:grid-cols-4');
    expect(gridSource).toContain('min-h-[118px]');
    });

  // [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
  // CHANGE  : Prevent duplicate active-session navigation and route wrappers.
  // REASON  : The Session page exposed the same active-session workflow through
  //           a main tab and a nested explorer tab, while rendering its page root twice.
  // IMPACT  : Session route hierarchy and active-session navigation only.
  // REF     : RADIUS-SESSIONS-UI-DE-DUPLICATION-2026-09-19
  it("keeps one workspace navigation layer and one page root", () => {
    expect(routeSource.match(/data-testid="radius-sessions-page"/g)).toHaveLength(1);
    expect(routeSource.match(/<NasTabBar/g)).toHaveLength(1);
    expect(tabSource.match(/role="tablist"/g)).toHaveLength(1);
    expect(routeSource).not.toContain("SessionExplorerPanel");
    expect(routeSource).not.toContain("ActiveSubTab");
    expect(routeSource).toContain("id: 'audit'");
  });

  it("keeps the route aligned with the shared NAS content rhythm", () => {
    expect(routeSource).toContain('role="region" aria-label="Session and audit workspace"');
    expect(routeSource).not.toContain('<main');
    expect(gridSource).toContain('grid grid-cols-2 gap-2 bg-surface-0 p-3 md:grid-cols-4 md:p-4');
    expect(controlSource).toContain('min-h-[72px] flex-wrap items-center');
  });

  it("gates session, device, and audit controls by explicit permissions", () => {
    expect(routeSource).toContain("hasPermission('radius:read')");
    expect(routeSource).toContain("hasPermission('radius:write')");
    expect(routeSource).toContain("hasPermission('device:read')");
    expect(routeSource).toContain("hasPermission('device:write')");
    expect(routeSource).toContain("hasPermission('audit:read')");
  });

  it("does not present fabricated session metrics or native confirmations", () => {
    expect(routeSource).not.toContain("84.2k Hrs");
    expect(routeSource).not.toContain("value: 'Normal'");
    expect(routeSource).not.toContain("confirm(`Purge");
    expect(monitorSource).not.toContain("confirm(`Confirm session termination");
  });

  it("keeps operational actions keyboard-visible and pagination wired", () => {
    expect(monitorSource).toContain("clientSidePagination");
    expect(monitorSource).toContain("canWrite");
    expect(routeSource).toContain("totalCount={accTotal}");
    expect(routeSource).toContain("totalCount={authTotal}");
    expect(routeSource).toContain("totalCount={devicesTotal}");
    expect(monitorSource).not.toContain('onRefresh={() => { void refresh(); }}');
  });

   it("exposes linked keyboard tabs and panels", () => {
    expect(routeSource).toContain('idPrefix="session"');
    expect(tabSource).toContain('aria-controls={panelId(tab.id)}');
    expect(tabSource).toContain('tabIndex={selected ? 0 : -1}');
    expect(routeSource).toContain('role="tabpanel"');
    expect(routeSource).not.toContain('aria-pressed={mainTab === tab.id}');
   });
 });
