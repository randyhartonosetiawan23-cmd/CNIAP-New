// [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Cover ledger loading, error, and empty presentation states.
// REASON  : A failed monthly query previously rendered a silent blank audit section.
// IMPACT  : NAS detail Interface Monthly Traffic Ledger reliability.
// REF     : NAS-FRONTEND-STABILITY-AUDIT-2026-08-22

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { NasNetworkTab } from './NasNetworkTab';

vi.mock('@/components/ui/DataTable', () => ({ DataTable: () => <div data-testid="iface-table" /> }));
vi.mock('@/components/ui/Select', () => ({
 Select: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
 SelectContent: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
 SelectItem: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
 SelectTrigger: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
 SelectValue: () => null,
}));
vi.mock('@/context/AuthContext', () => ({
 useAuth: () => ({ hasPermission: () => true }),
}));

function baseProps() {
 return {
  interfaceSummary: {
   totalPorts: 1, freshPorts: 1, stalePorts: 0, noSamplePorts: 0,
   totalBps: 0, throughputScope: 'all-interfaces', totalFaults: 0, latestObservedAt: null,
  },
  isDiscoveringInterfaces: false,
  handleDiscoverInterfaces: vi.fn(),
  interfaceDiscoveryMessage: null,
  sortedInterfaces: [],
  interfaceColumns: [],
  formatThroughput: (value: number) => `${value} bps`,
  effectiveSelectedLedgerYear: '2026',
  setSelectedLedgerYear: vi.fn(),
  availableYears: ['2026'],
  resolvedSelectedLedgerIface: '',
  setSelectedLedgerIface: vi.fn(),
  ledgerInterfaceOptions: [],
  handleExportMonthly: vi.fn(),
  isExporting: false,
  selectedLedgerInterface: null,
  ledgerData: [],
  ledgerDirectionLabels: { received: 'Received (Rx)', transmitted: 'Transmitted (Tx)' },
  formatBytes: (value: number) => `${value} B`,
 };
}

describe('NasNetworkTab ledger states', () => {
 it('announces loading instead of a blank section', () => {
  render(<NasNetworkTab {...baseProps()} ledgerIsLoading />);
  expect(screen.getByText(/loading monthly samples/i)).toBeInTheDocument();
 });

 it('offers a retry action on query failure', () => {
  const onRetryLedger = vi.fn();
  render(<NasNetworkTab {...baseProps()} ledgerIsError onRetryLedger={onRetryLedger} />);
  fireEvent.click(screen.getByRole('button', { name: /retry/i }));
  expect(onRetryLedger).toHaveBeenCalled();
 });

 it('explains when an interface has no monthly samples yet', () => {
  render(<NasNetworkTab {...baseProps()} />);
  expect(screen.getByText(/no monthly samples recorded/i)).toBeInTheDocument();
 });
});
