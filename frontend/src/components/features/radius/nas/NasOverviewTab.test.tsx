// [DATE: 2026-08-27] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Cover the displayed NAS telemetry channel count with the read-only AuthContext contract.
// REASON  : The overview rendered five channel badges but reported the denominator
//           as four, making a complete capability set appear incomplete; the overview now gates mutations by permission.
// IMPACT  : NAS detail Overview operator-facing telemetry summary.
// REF     : NAS-OVERVIEW-CHANNEL-COUNT-2026-08-27, NAS-DETAIL-RBAC-2026-09-04

import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NasRow } from '../nas-inventory.types';
import { NasOverviewTab } from './NasOverviewTab';

const state = vi.hoisted(() => ({ canWrite: false, capabilities: ['icmp', 'snmp', 'flow'] }));
const apiFetchMock = vi.hoisted(() => vi.fn());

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
    Select: ({ children, value, onValueChange }: { children?: ReactNode; value?: string; onValueChange?: (value: string) => void }) => (
      <div>
        {value === 'core_nas' && <button type="button" onClick={() => onValueChange?.('access_point')}>Choose access point</button>}
        {children}
      </div>
    ),
    SelectContent: Wrapper,
    SelectItem: Wrapper,
    SelectTrigger: Wrapper,
    SelectValue: () => null,
  };
});

vi.mock('@/components/ui/Button', () => ({
  Button: ({ children, onClick, disabled }: { children?: ReactNode; onClick?: () => void; disabled?: boolean }) => (
    <button type="button" onClick={onClick} disabled={disabled}>{children}</button>
  ),
}));
vi.mock('@/context/ToastContext', () => ({
  useToast: () => ({ showSuccess: vi.fn(), showError: vi.fn() }),
}));
vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ hasPermission: () => state.canWrite }),
}));
vi.mock('@/lib/api-client', () => ({ apiFetch: apiFetchMock }));
vi.mock('./nas-inventory.utils', () => ({
  formatThroughput: (value: number) => `${value} bps`,
  getNasCapabilities: () => state.capabilities,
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
  beforeEach(() => {
    state.canWrite = false;
    state.capabilities = ['icmp', 'snmp', 'flow'];
    apiFetchMock.mockReset();
  });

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

  it('shows DNS as disabled when the device capability profile omits it', () => {
    render(
      <NasOverviewTab
        liveNas={makeNas()}
        zabbixIntegration={{ value: 'Observer' }}
        snmpLastSample="No data"
        snmpPollDuration="No data"
        snmpReason="No data"
        refreshMode="60"
        trafficIntelligence={{
          ingressBps: 0, egressBps: 0, ingressLabel: 'Ingress', egressLabel: 'Egress',
          sourceLabel: 'Rust', sourceDetail: 'No data',
        }}
      />,
    );

    const dnsBadge = screen.getByText('DNS Resolver').closest('.cursor-help');
    expect(dnsBadge).toHaveTextContent('Monitoring Disabled');
    expect(dnsBadge).toHaveTextContent('disabled');
  });

  it('keeps the RADIUS service selected when only the device role changes', async () => {
    state.canWrite = true;
    state.capabilities = ['icmp', 'snmp', 'flow', 'radius'];
    apiFetchMock.mockResolvedValueOnce({});
    render(
      <NasOverviewTab
        liveNas={makeNas()}
        zabbixIntegration={{ value: 'Observer' }}
        snmpLastSample="No data"
        snmpPollDuration="No data"
        snmpReason="No data"
        refreshMode="60"
        trafficIntelligence={{
          ingressBps: 0, egressBps: 0, ingressLabel: 'Ingress', egressLabel: 'Egress',
          sourceLabel: 'Rust', sourceDetail: 'No data',
        }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Choose access point' }));
    expect(screen.getByRole('button', { name: 'RADIUS AAA' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Apply Service Settings' }));

    await waitFor(() => expect(apiFetchMock).toHaveBeenCalledOnce());
    const [, options] = apiFetchMock.mock.calls[0];
    const payload = JSON.parse(options.body);
    expect(payload.extra_data).toMatchObject({ device_role: 'access_point', capabilities: expect.arrayContaining(['radius']) });
    expect(payload.is_enabled).toBe(true);
  });
});
