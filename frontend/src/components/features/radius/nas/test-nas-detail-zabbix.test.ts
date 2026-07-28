import { describe, expect, it } from 'vitest';
import { deriveTrafficIntelligenceDisplay, deriveZabbixIntegrationDisplay } from './NasDetailModal';
import { mergeNasDetailState } from './nas-inventory.utils';
import type { Nas } from '@/types';
import type { ZabbixHost } from '@/services/zabbix-api';

describe('deriveZabbixIntegrationDisplay', () => {
  it('returns not linked when the NAS has no zabbix host id', () => {
    const display = deriveZabbixIntegrationDisplay(null, null);

    expect(display.value).toBe('Not linked');
    expect(display.status).toBe('warning');
    expect(display.tooltip).toContain('not linked');
  });

  it('shows linked but pending refresh when host id exists without host details', () => {
    const display = deriveZabbixIntegrationDisplay('12345', null);

    expect(display.value).toBe('Linked · 12345');
    expect(display.status).toBe('warning');
    expect(display.tooltip).toContain('has not refreshed yet');
  });

  it('maps available hosts to success and unavailable hosts to danger', () => {
    const availableHost: ZabbixHost = {
      hostid: '101',
      host: 'nas-101',
      name: 'NAS 101',
      status: '0',
      available: '1',
      groups: [],
    };

    const unavailableHost: ZabbixHost = {
      ...availableHost,
      hostid: '102',
      status: '0',
      available: '2',
    };

    expect(deriveZabbixIntegrationDisplay('101', availableHost)).toMatchObject({
      value: 'Linked · Available',
      status: 'success',
    });

    expect(deriveZabbixIntegrationDisplay('102', unavailableHost)).toMatchObject({
      value: 'Linked · Unavailable',
      status: 'danger',
    });
  });
});


// [DATE: 2026-07-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Cover WAN-scoped Rx/Tx presentation in NAS traffic intelligence.
// REASON  : All-interface aggregation double-counted routed traffic and ingress/egress labels hid the observation perspective.
// IMPACT  : NAS detail traffic cards.
// REF     : NAS-TRAFFIC-DIRECTION-AUDIT-2026-07-16

describe('deriveTrafficIntelligenceDisplay', () => {
  it('uses interfaces tagged as WAN and presents WAN Rx/Tx as download/upload', () => {
    const nas = {
      interface_info: { interface_tags: { wan1: ['WAN'], lan1: ['Local/LAN'] } },
      interfaces: [
        { name: 'wan1', traffic_in_bps: 100, traffic_out_bps: 25 },
        { name: 'lan1', traffic_in_bps: 20, traffic_out_bps: 95 },
      ],
      traffic_in_bps: 0,
      traffic_out_bps: 0,
    } as unknown as Nas;

    expect(deriveTrafficIntelligenceDisplay(nas)).toMatchObject({
      ingressBps: 100,
      egressBps: 25,
      sourceLabel: 'SNMP WAN aggregate',
      ingressLabel: 'Download (Rx)',
      egressLabel: 'Upload (Tx)',
    });
  });

  it('keeps zero-traffic WAN samples attributed to SNMP instead of flow fallback', () => {
    const nas = {
      interface_info: { interface_tags: { wan1: ['WAN'] } },
      interfaces: [
        { name: 'wan1', traffic_in_bps: 0, traffic_out_bps: 0 },
      ],
      traffic_in_bps: 999,
      traffic_out_bps: 999,
    } as unknown as Nas;

    expect(deriveTrafficIntelligenceDisplay(nas)).toMatchObject({
      ingressBps: 0,
      egressBps: 0,
      sourceLabel: 'SNMP WAN aggregate',
    });
  });

  it('uses device-centric labels when no WAN observation point is configured', () => {
    const nas = {
      interface_info: {},
      interfaces: [
        { name: 'lan1', traffic_in_bps: 20, traffic_out_bps: 95 },
      ],
      traffic_in_bps: 0,
      traffic_out_bps: 0,
    } as unknown as Nas;

    expect(deriveTrafficIntelligenceDisplay(nas)).toMatchObject({
      ingressBps: 20,
      egressBps: 95,
      ingressLabel: 'Received (Rx)',
      egressLabel: 'Transmitted (Tx)',
    });
  });
});


// [DATE: 2026-07-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Cover field-aware reconciliation between canonical detail and live NAS telemetry.
// REASON  : A one-time detail response previously overrode later WebSocket status and metric updates.
// IMPACT  : NAS detail live operational state.
// REF     : NAS-DETAIL-LIVE-RECONCILIATION-2026-07-20
describe('mergeNasDetailState', () => {
  it('keeps canonical configuration while live operational fields win', () => {
    const live = {
      id: 1,
      shortname: 'list-copy',
      is_online: true,
      traffic_in_bps: 900,
      active_sessions: 12,
      interface_info: { source: 'list' },
    } as unknown as Nas;
    const canonical = {
      id: 1,
      shortname: 'canonical-name',
      is_online: false,
      traffic_in_bps: 100,
      active_sessions: 2,
      interface_info: { source: 'canonical' },
    } as unknown as Nas;

    expect(mergeNasDetailState(live, canonical, { source: 'local' })).toMatchObject({
      shortname: 'canonical-name',
      is_online: true,
      traffic_in_bps: 900,
      active_sessions: 12,
      interface_info: { source: 'local' },
    });
  });
});
