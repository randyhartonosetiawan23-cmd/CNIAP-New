// [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for the dynamic NAS table footer span.
// REASON  : A hard-coded colspan left the footer two columns short after selection/actions columns were composed.
// IMPACT  : NAS inventory table semantics and footer layout.
// REF     : NAS-FRONTEND-STABILITY-AUDIT-2026-08-22

import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/context/ToastContext';
import type { NasRow } from '@/components/features/radius/nas-inventory.types';
import { NasTable } from './NasTable';

const nas = {
 id: 1,
 nasname: '10.200.0.1',
 shortname: 'Core-Router',
 type: 'mikrotik',
 is_enabled: true,
 is_monitored: true,
 extra_data: { capabilities: ['icmp', 'snmp', 'radius'], device_role: 'core_nas' },
} as unknown as NasRow;

describe('NasTable footer', () => {
 it('spans every visible table column', () => {
  const { container } = render(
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

  const footerCell = container.querySelector('tbody tr:last-child td');
  const visibleHeaderCount = container.querySelectorAll('thead th').length;
  expect(footerCell).not.toBeNull();
  expect(footerCell).toHaveAttribute('colspan', String(visibleHeaderCount));
 });
});
