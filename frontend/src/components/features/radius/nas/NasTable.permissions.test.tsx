// ============================================================
// CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-03] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Add regression coverage for NAS row-action permission gating.
// REASON      : Read-only operators must be able to inspect NAS analytics without receiving mutation or active-probe controls.
// RISK        : A client-gating regression could expose active control-plane actions before the backend rejects them.
// MITIGATION  : Verify read-only and privileged visibility separately while retaining backend authorization.
// TESTING     : Focused Vitest component tests and frontend type-check.
// APPROVAL    : Pending repository review.
// REF         : NAS-PROBE-RBAC-2026-09-03
// ============================================================

import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ToastProvider } from '@/context/ToastContext';
import type { NasRow } from '@/components/features/radius/nas-inventory.types';
import { NasTable } from './NasTable';

const authState = vi.hoisted(() => ({ permissions: new Set<string>() }));

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    hasPermission: (permission: string) => authState.permissions.has(permission),
  }),
}));

const nas = {
  id: 1,
  nasname: '10.200.0.1',
  shortname: 'Core-Router',
  type: 'mikrotik',
  is_enabled: true,
  is_monitored: true,
  extra_data: { capabilities: ['icmp', 'snmp', 'radius'], device_role: 'core_nas' },
} as unknown as NasRow;

function renderTable() {
  return render(
    <ToastProvider>
      <NasTable
        data={[nas]}
        sites={[]}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onAnalytics={vi.fn()}
        loading={false}
        selectedNas={[]}
        onSelectionChange={vi.fn()}
      />
    </ToastProvider>,
  );
}

describe('NasTable row actions', () => {
  it('hides active and mutating actions from read-only operators', () => {
    authState.permissions = new Set(['radius:read']);

    renderTable();

    expect(screen.queryByRole('button', { name: /Probe RADIUS on Core-Router/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Edit Core-Router/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Delete Core-Router/i })).toBeNull();
    expect(screen.getByRole('button', { name: /Open analytics for Core-Router/i })).toBeInTheDocument();
  });

  it('shows probe and mutation actions only with their corresponding permissions', () => {
    authState.permissions = new Set(['radius:read', 'radius:write', 'radius:coa']);

    renderTable();

    expect(screen.getByRole('button', { name: /Probe RADIUS on Core-Router/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Edit Core-Router/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Delete Core-Router/i })).toBeInTheDocument();
  });
});
