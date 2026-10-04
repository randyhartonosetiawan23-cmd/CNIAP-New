// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for diagnostics without probe or interface samples.
// REASON  : Missing telemetry was presented as operational, reachable, all ports up, and all probes responsive.
// IMPACT  : NAS detail diagnostic truthfulness contract.
// REF     : NAS-ENTERPRISE-UX-AUDIT-2026-09-20

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { Nas } from '@/types';
import { NasDiagnosticAuditHeader } from './NasDiagnosticAuditHeader';

describe('NasDiagnosticAuditHeader sample truthfulness', () => {
  it('does not diagnose an ICMP outage when its capability is disabled', () => {
    render(<NasDiagnosticAuditHeader
      liveNas={{ id: 7, nasname: '192.0.2.7', is_enabled: true, is_online: false, packet_loss: 100,
        extra_data: { capabilities: ['snmp'] }, telemetry_channels: { icmp: { state: 'inactive' } } } as unknown as Nas}
      sortedInterfaces={[]}
      interfaceSummary={{ totalPorts: 0, freshPorts: 0, stalePorts: 0, noSamplePorts: 0, totalFaults: 0 }}
    />);
    expect(screen.queryByText('CRITICAL DOWN')).toBeNull();
    expect(screen.queryByText('UNREACHABLE')).toBeNull();
    expect(screen.getByText('DISABLED')).toBeInTheDocument();
  });
  it('does not treat stale ICMP counters as current packet loss', () => {
    render(<NasDiagnosticAuditHeader
      liveNas={{ id: 7, nasname: '192.0.2.7', is_enabled: true, is_online: true, latency_ms: 300, packet_loss: 100, telemetry_channels: { icmp: { state: 'stale' } } } as Nas}
      sortedInterfaces={[]}
      interfaceSummary={{ totalPorts: 0, freshPorts: 0, stalePorts: 0, noSamplePorts: 0, totalFaults: 0 }}
    />);
    expect(screen.queryByText('DEGRADED')).toBeNull();
    expect(screen.queryByText('UNREACHABLE')).toBeNull();
    expect(screen.getAllByText('STALE').length).toBeGreaterThan(0);
  });

  it('keeps disabled devices neutral and opens audit within the application base path', () => {
    render(<NasDiagnosticAuditHeader
      liveNas={{ id: 7, nasname: '192.0.2.7', is_enabled: false, is_online: false, packet_loss: 100 } as Nas}
      sortedInterfaces={[]}
      interfaceSummary={{ totalPorts: 0, freshPorts: 0, stalePorts: 0, noSamplePorts: 0, totalFaults: 0 }}
    />);
    expect(screen.queryByText('CRITICAL DOWN')).toBeNull();
    expect(screen.getAllByText('UNMANAGED').length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: 'Security Logs' })).toHaveAttribute('href', '/cniap/audit?search=192.0.2.7');
  });
  it('uses neutral unknown states when probes have no samples', () => {
    render(
      <NasDiagnosticAuditHeader
        liveNas={{ id: 7, nasname: '192.0.2.7', shortname: 'Edge-07', is_online: true, latency_ms: null, packet_loss: null } as Nas}
        sortedInterfaces={[]}
        interfaceSummary={{ totalPorts: 0, freshPorts: 0, stalePorts: 0, noSamplePorts: 0, totalFaults: 0 }}
        snmpLastSample={null}
      />,
    );

    expect(screen.getAllByText('NO SAMPLE').length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText('OPERATIONAL')).toBeNull();
    expect(screen.queryByText('ALL UP')).toBeNull();
    expect(screen.queryByText(/Probes normal/)).toBeNull();
  });

  it('does not classify stale interface state as a current link fault', () => {
    render(
      <NasDiagnosticAuditHeader
        liveNas={{ id: 7, nasname: '192.0.2.7', shortname: 'Edge-07', is_online: true, latency_ms: null, packet_loss: null } as Nas}
        sortedInterfaces={[{
          id: '1:ether1', name: 'ether1', index: 1, status: 'down', speed_bps: 0,
          traffic_in_bps: 0, traffic_out_bps: 0, sample_state: 'stale',
        }]}
        interfaceSummary={{ totalPorts: 1, freshPorts: 0, stalePorts: 1, noSamplePorts: 0, totalFaults: 12 }}
        snmpLastSample="2026-09-20T10:30:00Z"
      />,
    );

    expect(screen.queryByText('DEGRADED')).toBeNull();
    expect(screen.queryByText(/1 port link down/)).toBeNull();
    expect(screen.getAllByText('NO SAMPLE').length).toBeGreaterThanOrEqual(1);
  });
});
