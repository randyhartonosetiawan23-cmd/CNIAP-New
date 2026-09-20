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
