// [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for the dynamic NAS table footer span.
// REASON  : A hard-coded colspan left the footer two columns short after selection/actions columns were composed.
// IMPACT  : NAS inventory table semantics and footer layout.
// REF     : NAS-FRONTEND-STABILITY-AUDIT-2026-08-22

import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/context/ToastContext';
import type { NasRow } from '@/components/features/radius/nas-inventory.types';
import { NasTable } from './NasTable';


// ============================================================
// CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Assert the NAS footer in the semantic table footer section.
// REASON      : DataTable now renders custom footer cells in <tfoot> instead of nesting them in body rows.
// RISK        : Test selector changes only; NAS footer span coverage remains unchanged.
// MITIGATION  : Keep the visible-column colspan assertion against the rendered footer cell.
// TESTING     : Focused NAS, DataTable, and frontend unit tests.
// APPROVAL    : Pending repository review.
// REF         : RADIUS-SESSION-UI-A11Y-2026-09-19
// ============================================================
// [DATE: 2026-09-03] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Provide an explicit read-only auth context for existing NAS table tests.
// REASON      : NasTable now correctly consumes the auth context for client-side action gating.
// RISK        : Tests without an auth context fail before exercising their existing table assertions.
// MITIGATION  : Keep the fixture read-only and leave backend authorization unchanged.
// TESTING     : Full frontend Vitest suite in the Node 24 compatibility container.
// APPROVAL    : Pending repository review.
// REF         : NAS-PROBE-RBAC-2026-09-03
// ============================================================

vi.mock('@/context/AuthContext', () => ({
 useAuth: () => ({
  hasPermission: () => false,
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

describe('NasTable footer', () => {
  // [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
  // CHANGE  : Reproduce the async inventory expansion from one loaded NAS to five.
  // REASON  : DataTable retained its initial one-row page size while the registry summary reported five visible devices.
  // IMPACT  : NAS inventory row-visibility regression coverage.
  // REF     : NAS-DATATABLE-PAGE-SIZE-SYNC-2026-09-20
  it('renders every loaded NAS after the async inventory grows', () => {
    const renderTable = (data: NasRow[]) => (
      <ToastProvider>
        <NasTable
          data={data}
          sites={[]}
          onEdit={vi.fn()}
          onDelete={vi.fn()}
          onAnalytics={vi.fn()}
          loading={false}
          selectedNas={[]}
          onSelectionChange={vi.fn()}
          hidePagination
        />
      </ToastProvider>
    );
    const devices = Array.from({ length: 5 }, (_, index) => ({
      ...nas,
      id: index + 1,
      nasname: `10.200.0.${index + 1}`,
      shortname: `Router-${index + 1}`,
    })) as NasRow[];
    const { rerender } = render(renderTable(devices.slice(0, 1)));

    rerender(renderTable(devices));

    expect(screen.getAllByRole('checkbox', { name: /Select row/ })).toHaveLength(5);
  });

  // [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
  // CHANGE  : Require the inventory summary to distinguish the loaded cursor window from the fleet total.
  // REASON  : Calling loaded rows "total" made local filters and sorting look fleet-wide.
  // IMPACT  : NAS inventory scope disclosure.
  // REF     : NAS-ENTERPRISE-UX-AUDIT-2026-09-20
  it('labels loaded rows separately from the available registry total', () => {
    render(
      <ToastProvider>
        <NasTable
          data={[nas]}
          loadedCount={100}
          availableTotal={240}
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

    expect(screen.getByLabelText('1 visible, 100 loaded, 240 available')).toBeInTheDocument();
    expect(screen.getByText((_, element) => element?.textContent?.trim() === '100 devices synchronized')).toBeInTheDocument();
  });

 // [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
 // CHANGE  : Cover compact NAS selection-box geometry without shrinking its interaction target.
 // REASON  : Oversized row selectors dominated the leading table column and reduced scan density.
 // IMPACT  : NAS inventory selection presentation only.
 // REF     : NAS-UI-POLISH-2026-09-20
  it('uses a 14px selection box inside an accessible interaction target', () => {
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

  const rowCheckbox = container.querySelector<HTMLInputElement>('input[aria-label="Select row 1"]');
  expect(rowCheckbox).not.toBeNull();
  expect(rowCheckbox?.closest('label')).toHaveClass('min-h-6', 'min-w-6');
   expect(rowCheckbox?.nextElementSibling).toHaveClass('h-3.5', 'w-3.5', 'border');
  });

  // [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
  // CHANGE  : Cover the readable inventory-view segmented control.
  // REASON  : The previous undersized control strip made the deployed polish visually indistinguishable.
  // IMPACT  : NAS inventory layout-control regression coverage.
  // REF     : NAS-UI-POLISH-VISIBLE-2026-09-20
  it('renders the inventory view as a readable segmented control', () => {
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

   expect(container.querySelector('[aria-label="Inventory view"]')).not.toBeNull();
   expect(container.querySelector('button[aria-pressed="true"]')).toHaveClass(
    'h-8',
    'border-primary/40',
    'bg-primary/10',
    'text-foreground',
   );
  });

  // [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
  // CHANGE  : Bound decorative NAS filler rows to a compact six-row registry frame.
  // REASON  : Ten filler rows created a large empty canvas that visually overwhelmed small fleets.
  // IMPACT  : NAS registry table density only; loaded records and pagination are unchanged.
  // REF     : NAS-REGISTRY-DENSITY-POLISH-2026-09-20
  it('keeps a compact six-row registry frame for small fleets', () => {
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

   expect(container.querySelectorAll('tbody > tr')).toHaveLength(6);
  });

  it('keeps the registry footer outside the horizontal table scroller', () => {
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

   const footer = container.querySelector('[data-ui-contract="operational-table-footer"]');
   expect(footer).not.toBeNull();expect(footer).toHaveTextContent('devices synchronized');
   expect(container.querySelector('tfoot')).toBeNull();expect(footer?.closest('table')).toBeNull();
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
   expect(icmpBadge).toHaveClass('text-amber-400');
  expect(icmpBadge).toHaveAttribute('title', expect.stringContaining('STALE'));
   expect(snmpBadge).toHaveClass('text-amber-400');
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
