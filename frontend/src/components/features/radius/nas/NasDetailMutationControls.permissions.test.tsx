// ============================================================
// CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-04] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Add read-only regression coverage for NAS Detail mutation controls.
// REASON      : Detail controls must apply the same explicit radius:write gate as the NAS registry.
// RISK        : Read-only operators could be offered write actions that fail only after a server request.
// MITIGATION  : Assert that read-only users retain telemetry visibility while creation/discovery/configuration controls are absent.
// TESTING     : Focused Vitest component test, type-check, lint, and NAS browser regression suite.
// APPROVAL    : Pending repository review.
// REF         : NAS-PROBE-RBAC-2026-09-03
// ============================================================

import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { NasRow } from '../nas-inventory.types';
import { NasNetworkTab } from './NasNetworkTab';
import { NasOverviewTab } from './NasOverviewTab';

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    hasPermission: () => false,
  }),
}));

vi.mock('@/components/ui/Tooltip', () => {
  const Wrapper = ({ children }: { children?: ReactNode }) => <>{children}</>;
  return {
    Tooltip: Wrapper,
    TooltipContent: Wrapper,
    TooltipPortal: Wrapper,
    TooltipProvider: Wrapper,
    TooltipTrigger: Wrapper,
  };
});

vi.mock('@/components/ui/Select', () => {
  const Wrapper = ({ children }: { children?: ReactNode }) => <>{children}</>;
  return {
    Select: Wrapper,
    SelectContent: Wrapper,
    SelectItem: Wrapper,
    SelectTrigger: Wrapper,
    SelectValue: () => null,
  };
});

vi.mock('@/components/ui/Button', () => ({
  Button: ({ children }: { children?: ReactNode }) => <button type="button">{children}</button>,
}));
vi.mock('@/components/ui/DataTable', () => ({ DataTable: () => <div data-testid="iface-table" /> }));
vi.mock('@/context/ToastContext', () => ({
  useToast: () => ({ showSuccess: vi.fn(), showError: vi.fn() }),
}));
vi.mock('@/lib/api-client', () => ({ apiFetch: vi.fn() }));
vi.mock('./nas-inventory.utils', () => ({
  formatThroughput: (value: number) => `${value} bps`,
  getNasCapabilities: () => ['icmp', 'snmp', 'flow'],
  getNasDeviceRole: () => 'core_nas',
  getNasParentId: () => null,
}));

function makeNas(): NasRow {
  return {
    id: 42,
    nasname: '192.0.2.42',
    shortname: 'edge-42',
    vendor: 'mikrotik',
    is_enabled: true,
    is_online: true,
    telemetry_channels: {},
    extra_data: {},
    snmp_port: 161,
    snmp_version: 'v2c',
    latency_ms: null,
    ports: 1812,
    active_sessions: 0,
    management_mac: null,
    uptime_human: null,
    last_seen: null,
    cpu_percent: null,
    cpu_temperature: null,
    memory_percent: null,
    storage_percent: null,
    snmp_poll_latency_ms: null,
  } as unknown as NasRow;
}

describe('NAS Detail mutation controls', () => {
  it('keeps overview telemetry visible but hides configuration controls from read-only operators', () => {
    render(
      <NasOverviewTab
        liveNas={makeNas()}
        zabbixIntegration={{ value: 'Observer' }}
        snmpLastSample="No data"
        snmpPollDuration="No data"
        snmpReason="No data"
        refreshMode="60"
        trafficIntelligence={{
          ingressBps: 0,
          egressBps: 0,
          ingressLabel: 'Ingress',
          egressLabel: 'Egress',
          sourceLabel: 'Rust',
          sourceDetail: 'No data',
        }}
      />,
    );

    expect(screen.getByText(/active telemetry channels/i)).toBeInTheDocument();
    expect(screen.queryByText(/service capabilities & hierarchy controls/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /edit ip address/i })).toBeNull();
  });

  it('keeps interface telemetry visible but hides SNMP discovery from read-only operators', () => {
    render(
      <NasNetworkTab
        interfaceSummary={{
          totalPorts: 1,
          freshPorts: 1,
          stalePorts: 0,
          noSamplePorts: 0,
          totalBps: 0,
          throughputScope: 'all-interfaces',
          totalFaults: 0,
          latestObservedAt: null,
        }}
        isDiscoveringInterfaces={false}
        handleDiscoverInterfaces={vi.fn()}
        interfaceDiscoveryMessage={null}
        sortedInterfaces={[]}
        interfaceColumns={[]}
        formatThroughput={(value) => `${value} bps`}
        effectiveSelectedLedgerYear="2026"
        setSelectedLedgerYear={vi.fn()}
        availableYears={['2026']}
        resolvedSelectedLedgerIface=""
        setSelectedLedgerIface={vi.fn()}
        ledgerInterfaceOptions={[]}
        handleExportMonthly={vi.fn()}
        isExporting={false}
        selectedLedgerInterface={null}
        ledgerData={[]}
        ledgerDirectionLabels={{ received: 'Received', transmitted: 'Transmitted' }}
        formatBytes={(value) => `${value} B`}
      />,
    );

    expect(screen.getByText(/network interface telemetry/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /discover interfaces/i })).toBeNull();
  });
});
