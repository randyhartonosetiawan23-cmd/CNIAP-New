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

 // [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
 // CHANGE  : Cover canonical stale ICMP/SNMP states when legacy activity booleans remain true.
 // REASON  : Legacy booleans previously painted stale backend channels healthy and hid freshness loss.
 // IMPACT  : NAS status and telemetry badge truthfulness regression coverage.
 // REF     : NAS-CANONICAL-CHANNEL-PRECEDENCE-2026-08-22
 it('keeps canonical stale channel states instead of promoting legacy booleans to healthy', () => {
  const staleNas = {
   ...nas,
   is_online: true,
   is_snmp_active: true,
   latency_ms: 0.25,
   telemetry_channels: {
    icmp: { state: 'stale', last_seen: '2026-08-22T14:00:00Z', reason: 'sample_too_old', source: 'icmp' },
    snmp: { state: 'stale', last_seen: '2026-08-22T14:00:00Z', reason: 'sample_too_old', source: 'snmp' },
   },
  } as unknown as NasRow;

  const { container } = render(
   <ToastProvider>
    <NasTable
     data={[staleNas]}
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

  const exactText = (value: string) => Array.from(container.querySelectorAll('span')).find((element) => element.textContent === value);
  const icmpBadge = exactText('ICMP');
  const snmpBadge = exactText('SNMP');
  expect(icmpBadge).toHaveClass('text-sky-400');
  expect(icmpBadge).toHaveAttribute('title', expect.stringContaining('STALE'));
  expect(snmpBadge).toHaveClass('text-sky-400');
  expect(snmpBadge).toHaveAttribute('title', expect.stringContaining('STALE'));
  expect(exactText('Telemetry stale')).toBeDefined();
 });

 // [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
 // CHANGE  : Cover fixed minimum widths for the leading identity and IP columns.
 // REASON  : A 100% identity width participated in table shrinkage and clipped leading operator context.
 // IMPACT  : NAS inventory horizontal layout regression coverage.
 // REF     : NAS-LEADING-COLUMN-CLIPPING-2026-08-22
 it('preserves explicit minimum widths for the identity and IP columns', () => {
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

  const headers = Array.from(container.querySelectorAll('thead th'));
  const identityHeader = headers.find((header) => header.textContent?.includes('Identity'));
  const ipHeader = headers.find((header) => header.textContent?.includes('IP Address'));
  expect(identityHeader).toHaveStyle({ width: '330px' });
  expect(identityHeader).toHaveClass('min-w-[330px]');
  expect(ipHeader).toHaveStyle({ width: '200px' });
  expect(ipHeader).toHaveClass('min-w-[200px]');
 });
});
