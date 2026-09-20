// [DATE: 2026-08-27] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Cover the displayed NAS telemetry channel count with the read-only AuthContext contract.
// REASON  : The overview rendered five channel badges but reported the denominator
//           as four, making a complete capability set appear incomplete; the overview now gates mutations by permission.
// IMPACT  : NAS detail Overview operator-facing telemetry summary.
// REF     : NAS-OVERVIEW-CHANNEL-COUNT-2026-08-27, NAS-DETAIL-RBAC-2026-09-04

import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { NasRow } from '../nas-inventory.types';
import { NasOverviewTab } from './NasOverviewTab';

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
vi.mock('@/context/ToastContext', () => ({
  useToast: () => ({ showSuccess: vi.fn(), showError: vi.fn() }),
}));
vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ hasPermission: () => false }),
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

describe('NasOverviewTab telemetry summary', () => {
  it('reports the five rendered telemetry channels', () => {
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

    expect(screen.getByText(/3 of 5 channels active/i)).toBeInTheDocument();
  });
});
