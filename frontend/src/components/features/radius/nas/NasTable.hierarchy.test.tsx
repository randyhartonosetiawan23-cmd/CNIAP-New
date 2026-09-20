// [DATE: 2026-09-14] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add component regression coverage for the NAS hierarchy controls missing from the degraded runtime artifact.
// REASON  : Utility-only hierarchy tests could pass even when the operator-facing tree controls were absent from the bundle.
// IMPACT  : NAS inventory tree/flat selection and expand/collapse control availability.
// REF     : FRONTEND-DEGRADATION-RECOVERY-2026-09-14

import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { NasRow } from '@/components/features/radius/nas-inventory.types';
import { ToastProvider } from '@/context/ToastContext';
import { NasTable } from './NasTable';

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ hasPermission: () => false }),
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

describe('NasTable hierarchy controls', () => {
  it('exposes tree, flat, expand-all, and collapse-all controls', () => {
    render(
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

    expect(screen.getByRole('button', { name: 'Tree Hierarchy' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Flat Table' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Expand All' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Collapse All' })).toBeInTheDocument();
  });
});