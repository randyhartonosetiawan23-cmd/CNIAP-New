// ============================================================
// CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-04] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Add permission-visibility regression coverage for NAS header mutation controls.
// REASON      : The browser test fixture must model the explicit permission that the header requires; read-only users must remain unable to see mutation affordances.
// RISK        : A client-gating regression could expose NAS creation or import controls before backend authorization rejects the request.
// MITIGATION  : Assert both denied and radius:write-authorized header states while retaining backend authorization as the enforcement boundary.
// TESTING     : Focused Vitest component test and NAS Playwright suite.
// APPROVAL    : Pending repository review.
// REF         : NAS-PROBE-RBAC-2026-09-03
// ============================================================

import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { NasControlHeader } from './NasControlHeader';

const authState = vi.hoisted(() => ({ permissions: new Set<string>() }));

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    hasPermission: (permission: string) => authState.permissions.has(permission),
  }),
}));

function renderHeader(isExporting = false) {
  return render(
    <NasControlHeader
      onAddNas={vi.fn()}
      onBatchImport={vi.fn()}
      onRefresh={vi.fn()}
      onExport={vi.fn()}
      isApiHealthy
      lastSyncTime="Just now"
      isExporting={isExporting}
    />,
  );
}

describe('NasControlHeader mutation controls', () => {
  it('announces and disables an in-flight registry export', () => {
    renderHeader(true);
    expect(screen.getByRole('button', { name: 'Exporting registry' })).toBeDisabled();
  });
  it('hides creation and import controls from read-only operators', () => {
    authState.permissions = new Set(['radius:read']);

    renderHeader();

    expect(screen.queryByRole('button', { name: 'Add NAS' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Batch import NAS' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Refresh NAS registry' })).toBeInTheDocument();
  });

  it('shows creation and import controls with radius:write', () => {
    authState.permissions = new Set(['radius:read', 'radius:write']);

    renderHeader();

    expect(screen.getByRole('button', { name: 'Add NAS' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Batch import NAS' })).toBeInTheDocument();
  });

  // [DATE: 2026-09-28] [randyhartonosetiawan23@mhs.politala.ac.id]
  // CHANGE  : Keep the primary NAS action on the shared, theme-aware neutral Button contract.
  // REASON  : Hardcoded off-white zinc stays light in Dawn while the shared primary action switches to a dark surface.
  // IMPACT  : Add NAS action contrast and visual consistency in both themes.
  // REF     : NAS-DAWN-CONTRAST-2026-09-28
  it('uses the shared neutral action treatment for the primary NAS action', () => {
    authState.permissions = new Set(['radius:read', 'radius:write']);

    renderHeader();

    const addButton = screen.getByRole('button', { name: 'Add NAS' });
    expect(addButton).toHaveClass('bg-action-primary', 'text-action-primary-foreground', 'hover:bg-action-primary/90');
    expect(addButton).not.toHaveClass('bg-sky-500');
  });

  // [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
  // CHANGE  : Keep registry transfer actions reachable at mobile breakpoints.
  // REASON  : Import and export previously disappeared entirely below the sm breakpoint.
  // IMPACT  : Mobile NAS administration action availability.
  // REF     : NAS-ENTERPRISE-UX-AUDIT-2026-09-20
  it('keeps import and export controls available on narrow screens', () => {
    authState.permissions = new Set(['radius:read', 'radius:write']);

    renderHeader();

    expect(screen.getByRole('button', { name: 'Export registry' })).not.toHaveClass('hidden');
    expect(screen.getByRole('button', { name: 'Batch import NAS' })).not.toHaveClass('hidden');
  });
});
