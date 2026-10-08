import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const routeSource = readFileSync('src/app/radius/sessions/page.tsx', 'utf8');
const monitorSource = readFileSync('src/components/features/radius/SessionMonitor.tsx', 'utf8');
const auditSource = readFileSync('src/components/features/radius/CoAAuditLog.tsx', 'utf8');
const controlSource = readFileSync('src/components/features/radius/sessions/SessionControlHeader.tsx', 'utf8');
const gridSource = readFileSync('src/components/features/radius/sessions/SessionObservabilityGrid.tsx', 'utf8');
const tableSource = readFileSync('src/components/ui/DataTable.tsx', 'utf8');
const tabSource = readFileSync('src/components/features/radius/sessions/SessionViewNavigation.tsx', 'utf8');
const renderedRouteSource = routeSource.replace(/^\/\/.*$/gm, '');

describe('RADIUS session route visual contract', () => {
  it('uses shared enterprise surfaces and accessible tab states', () => {
    expect(routeSource).toContain('data-testid="radius-sessions-page"');
    expect(routeSource).toContain('<SessionControlHeader');
    expect(routeSource).toContain('data-ui-contract="session-control-strip"');
    expect(controlSource).toContain('data-ui-contract="page-header"');
    expect(tabSource).toContain('aria-selected={activeTab === tab.id}');
    expect(routeSource).toContain('bg-surface-0');
    expect(routeSource).toContain('bg-surface-1');
    expect(controlSource).toContain('rounded-none');
    expect(tabSource).toContain('focus-visible:ring-2');
    expect(renderedRouteSource).not.toMatch(/font-black|tracking-widest|transition-all|shadow-xl|shadow-black/);
  });
  it('keeps the empty accounting snapshot compact and explicit', () => {
    expect(tabSource).toContain("'session-workspace'");
    expect(monitorSource).toContain('minRows={0}');
    expect(monitorSource).toContain("'No active sessions'");
    expect(monitorSource).toContain("'RADIUS has not reported an active session yet.'");
    expect(tableSource).toContain('py-16');
    expect(tableSource).not.toContain('py-24');
    expect(tableSource).not.toContain('zoom-in-95');
  });
  it('retains the NAS header and four-card summary scale', () => {
    expect(controlSource).toContain('min-h-[72px]');
    expect(gridSource).toContain('data-ui-contract="session-observability-grid"');
    expect(gridSource).toContain('md:grid-cols-4');
    expect(gridSource).toContain('min-h-[118px]');
    expect(routeSource).not.toContain('<MetricCard');
  });
  it('keeps one view selector and one page root', () => {
    expect(routeSource.match(/data-testid="radius-sessions-page"/g)).toHaveLength(1);
    expect(routeSource.match(/<SessionViewNavigation/g)).toHaveLength(1);
    expect(tabSource.match(/role="tablist"/g)).toHaveLength(1);
    expect(routeSource).not.toContain('SessionExplorerPanel');
    expect(routeSource).not.toContain('ActiveSubTab');
  });
  it('places search/filter before view controls and panel data in every workspace', () => {
    for (const source of [routeSource, monitorSource, auditSource]) {
      const navigationIndex = source.search(/^\s*\{navigation\}\s*$/m);
      expect(source.indexOf('</SessionTableToolbar>')).toBeLessThan(navigationIndex);
      expect(navigationIndex).toBeLessThan(source.indexOf('<SessionWorkspacePanel'));
    }
    expect(routeSource).not.toContain('className="contents"');
    expect(routeSource).not.toContain('order-1');
  });
  it('gates controls by explicit permissions', () => {
    for (const permission of ['radius:read', 'radius:write', 'device:read', 'device:write', 'audit:read']) expect(routeSource).toContain(`hasPermission('${permission}')`);
  });
  it('does not fabricate metrics or use native confirmations', () => {
    expect(routeSource).not.toContain('84.2k Hrs');
    expect(routeSource).not.toContain("value: 'Normal'");
    expect(routeSource).not.toContain('confirm(`Purge');
    expect(monitorSource).not.toContain('confirm(`Confirm session termination');
  });
  it('retains wired paging and a single refresh owner', () => {
    expect(monitorSource).toContain('clientSidePagination');
    for (const count of ['accTotal', 'authTotal', 'devicesTotal']) expect(routeSource).toContain(`totalCount={${count}}`);
    expect(monitorSource).not.toContain('onRefresh={() => { void refresh(); }}');
  });
  it('exposes linked tabs and panels', () => {
    expect(tabSource).toContain('id={`session-tab-${tab.id}`}');
    expect(tabSource).toContain('aria-controls={`session-panel-${tab.id}`}');
    expect(tabSource).toContain('tabIndex={activeTab === tab.id ? 0 : -1}');
    expect(tabSource).toContain("role={id ? 'tabpanel' : undefined}");
  });
});
