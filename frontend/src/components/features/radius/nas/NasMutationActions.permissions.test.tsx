// ============================================================
// CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-03] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Add regression coverage for NAS mutation-control permission gating.
// REASON      : Read-only operators must not receive add, import, enable, disable, or decommission controls in the inventory workspace.
// RISK        : A client-gating regression could expose destructive mutation controls before the backend rejects them.
// MITIGATION  : Verify read-only visibility separately while retaining backend authorization.
// TESTING     : Focused Vitest component tests and frontend type-check.
// APPROVAL    : Pending repository review.
// REF         : NAS-PROBE-RBAC-2026-09-03
// ============================================================

import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { NasBulkActions } from './NasBulkActions';
import { NasControlHeader } from './NasControlHeader';

const authState = vi.hoisted(() => ({ permissions: new Set<string>() }));

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    hasPermission: (permission: string) => authState.permissions.has(permission),
  }),
}));

describe('NAS mutation controls', () => {
  it('hides add and import controls from read-only operators', () => {
    authState.permissions = new Set(['radius:read']);

    render(
      <NasControlHeader
        onAddNas={vi.fn()}
        onBatchImport={vi.fn()}
        onRefresh={vi.fn()}
        onExport={vi.fn()}
        isApiHealthy
        lastSyncTime="just now"
      />,
    );

    expect(screen.queryByRole('button', { name: /Add NAS/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Batch import NAS/i })).toBeNull();
    expect(screen.getByRole('button', { name: /Refresh NAS registry/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Export registry/i })).toBeInTheDocument();
  });

  it('hides bulk mutations but keeps selection clearing available to read-only operators', () => {
    authState.permissions = new Set(['radius:read']);

    render(
      <NasBulkActions
        selectedCount={2}
        onAction={vi.fn()}
        onClear={vi.fn()}
      />,
    );

    expect(screen.queryByRole('button', { name: /Enable (RADIUS client on )?selected devices/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Disable (RADIUS client on )?selected devices/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Decommission/i })).toBeNull();
    expect(screen.getByRole('button', { name: /Clear selected devices/i })).toBeInTheDocument();
  });
});
