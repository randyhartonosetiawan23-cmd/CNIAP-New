// [2026-05-31] Codex
// CHANGE : Added regression coverage for NAS inventory bucket derivation and multi-group filtering.
// REASON : The NAS module now derives additional operational buckets from canonical telemetry channels, and those mappings must remain stable.
// IMPACT : NAS inventory utils, filter panel, and list-level filtering behavior.
// REF : frontend/src/components/features/radius/nas/nas-inventory.utils.ts, frontend/src/app/radius/nas/page.tsx

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NasRow, NasInventoryFilters } from '../nas-inventory.types';
import {
  deriveAuthBucket,
  deriveLiveTrafficMbps,
  derivePollingBucket,
  deriveStandardStatus,
  getNasDetailStatus,
  getNasCapabilities,
  getNasDeviceRole,
  getNasParentId,
  buildNasHierarchy,
  getTrafficDirectionLabels,
  getWanInterfaceNames,
  buildTelemetryTrendSeries,
   matchesNasInventoryFilters,
   normalizeNasInventoryFilters,
   normalizeNasTelemetryNumbers,
   sanitizeNasUpdateCredentials,
   toggleInterfaceTag,
  getFlowFreshnessPresentation,
  resolveFlowSummaryState,
 } from './nas-inventory.utils';

const NOW = '2026-05-31T12:00:00.000Z';

function makeNas(overrides: Partial<NasRow> = {}): NasRow {
 return {
 id: 1,
 nasname: 'nas-1',
 shortname: 'NAS-1',
 type: 'mikrotik',
 vendor: 'MikroTik',
 server: '10.0.0.1',
 community: 'public',
 snmp_version: 'v3',
 snmp_security_name: 'secName',
 snmp_auth_protocol: 'SHA',
 snmp_priv_protocol: 'AES',
 description: 'Core NAS',
 comment: 'Operational device',
 tags: ['core'],
 is_enabled: true,
 is_monitored: true,
 is_online: true,
 has_secret: true,
 is_radius_active: true,
 last_radius_seen: NOW,
 last_seen: NOW,
 site_id: 42,
 latency_ms: 12,
 traffic_in_bps: 1_000_000,
 traffic_out_bps: 500_000,
 cpu_percent: 10,
 memory_percent: 20,
 cpu_temperature: 45,
 telemetry_channels: {
 snmp: { state: 'healthy', last_seen: NOW },
 icmp: { state: 'healthy', last_seen: NOW },
 flow: { state: 'healthy', last_seen: NOW },
 radius: { state: 'healthy', last_seen: NOW },
 dns: { state: 'healthy', last_seen: NOW },
 } as NasRow['telemetry_channels'],
 ...overrides,
 } as NasRow;
}

beforeEach(() => {
 vi.useFakeTimers();
 vi.setSystemTime(new Date(NOW));
});

afterEach(() => {
 vi.useRealTimers();
});

describe('NAS inventory bucket derivation', () => {
  it('shows disabled devices as unmanaged even when the last reachability sample is online', () => {
    expect(getNasDetailStatus(makeNas({ is_enabled: false, is_online: true }))).toBe('Unmanaged');
    expect(getNasDetailStatus(makeNas({ is_enabled: true, is_online: true }))).toBe('Online');
    expect(getNasDetailStatus(makeNas({ is_enabled: true, is_online: false }))).toBe('Unreachable');
  });

 it('prefers SNMP channel state when deriving polling freshness', () => {
 expect(derivePollingBucket(makeNas())).toBe('fresh');
 expect(
 derivePollingBucket(
 makeNas({
 telemetry_channels: {
 snmp: { state: 'inactive', last_seen: NOW },
 icmp: { state: 'healthy', last_seen: NOW },
 flow: { state: 'healthy', last_seen: NOW },
 radius: { state: 'healthy', last_seen: NOW },
 dns: { state: 'healthy', last_seen: NOW },
 } as NasRow['telemetry_channels'],
 }),
 ),
 ).toBe('expired');
 });

 it('derives auth posture from SNMPv3 and radius secret activity', () => {
 expect(deriveAuthBucket(makeNas())).toBe('secure');
 expect(
 deriveAuthBucket(
 makeNas({
 snmp_version: 'v2c',
 snmp_security_name: null,
 snmp_auth_protocol: null,
 snmp_priv_protocol: null,
 }),
 ),
 ).toBe('legacy');
 expect(
 deriveAuthBucket(
 makeNas({
 snmp_version: 'v3',
 snmp_security_name: null,
 snmp_auth_protocol: null,
 snmp_priv_protocol: null,
 community: null,
 has_secret: true,
 is_radius_active: true,
 last_radius_seen: NOW,
 }),
 ),
 ).toBe('mixed');
 expect(deriveAuthBucket(makeNas({ is_monitored: false }))).toBe('unknown');
 });
});

describe('NAS inventory filter matching', () => {
 it('matches a NAS row when all active bucket filters align', () => {
 const filters: NasInventoryFilters = {
 query: 'core',
 vendors: ['mikrotik'],
 statuses: ['operational'],
 zones: ['42'],
 healthStates: ['healthy'],
 pollingStates: ['fresh'],
 authStates: ['secure'],
 latencyBuckets: ['low'],
 trafficBuckets: ['light'],
 lastSeenBuckets: ['fresh'],
 registry: { siteId: null, enabled: 'any', monitored: 'any', capability: null, deviceRole: null },
 };

 expect(matchesNasInventoryFilters(makeNas(), 'Main Site', filters)).toBe(true);
 });

 it('rejects a NAS row when one canonical bucket does not match', () => {
 const filters: NasInventoryFilters = {
 query: 'core',
 vendors: ['mikrotik'],
 statuses: ['operational'],
 zones: ['42'],
 healthStates: ['healthy'],
 pollingStates: ['fresh'],
 authStates: ['legacy'],
 latencyBuckets: ['low'],
 trafficBuckets: ['light'],
 lastSeenBuckets: ['fresh'],
 registry: { siteId: null, enabled: 'any', monitored: 'any', capability: null, deviceRole: null },
 };

 expect(matchesNasInventoryFilters(makeNas(), 'Main Site', filters)).toBe(false);
 });

 // [2026-08-21] Registry group mirrors the server-side /nas/page filters.
 // REF: NAS-PAGE-SERVER-FILTERS-2026-08-21
 it('applies the registry group client-side', () => {
 const base = { siteId: null, enabled: 'any', monitored: 'any', capability: null, deviceRole: null } as const;

 expect(
 matchesNasInventoryFilters(makeNas(), 'Main Site', {
 query: '', vendors: [], statuses: [], zones: [], healthStates: [], pollingStates: [],
 authStates: [], latencyBuckets: [], trafficBuckets: [], lastSeenBuckets: [],
 registry: { ...base, siteId: 42 },
 }),
 ).toBe(true);

 expect(
 matchesNasInventoryFilters(makeNas(), 'Main Site', {
 query: '', vendors: [], statuses: [], zones: [], healthStates: [], pollingStates: [],
 authStates: [], latencyBuckets: [], trafficBuckets: [], lastSeenBuckets: [],
 registry: { ...base, siteId: 7 },
 }),
 ).toBe(false);

 expect(
 matchesNasInventoryFilters(makeNas({ is_enabled: false }), 'Main Site', {
 query: '', vendors: [], statuses: [], zones: [], healthStates: [], pollingStates: [],
 authStates: [], latencyBuckets: [], trafficBuckets: [], lastSeenBuckets: [],
 registry: { ...base, enabled: 'yes' },
 }),
 ).toBe(false);

 expect(
 matchesNasInventoryFilters(
 makeNas({ extra_data: { capabilities: ['icmp', 'snmp'], device_role: 'core_nas' } }),
 'Main Site',
 {
 query: '', vendors: [], statuses: [], zones: [], healthStates: [], pollingStates: [],
 authStates: [], latencyBuckets: [], trafficBuckets: [], lastSeenBuckets: [],
 registry: { ...base, capability: 'snmp', deviceRole: 'core_nas' },
 },
 ),
 ).toBe(true);
 });
});


describe('NAS inventory filter normalization', () => {
 it('fills newly added filter groups when persisted storage is from an older shape', () => {
 expect(
 normalizeNasInventoryFilters({
 query: 'core',
 vendors: ['mikrotik'],
 statuses: ['operational'],
 zones: ['42'],
 }),
 ).toEqual({
 query: 'core',
 vendors: ['mikrotik'],
 statuses: ['operational'],
 zones: ['42'],
 healthStates: [],
 pollingStates: [],
 authStates: [],
 latencyBuckets: [],
 trafficBuckets: [],
 lastSeenBuckets: [],
 registry: { siteId: null, enabled: 'any', monitored: 'any', capability: null, deviceRole: null },
 });
 });

 it('drops invalid persisted values instead of propagating unsafe state', () => {
 expect(
 normalizeNasInventoryFilters({
 query: 42,
 vendors: ['mikrotik', 99],
 pollingStates: 'fresh',
 authStates: [null, 'secure'],
 registry: { siteId: 'x', enabled: 'maybe', capability: 'telnet' },
 }),
 ).toEqual({
 query: '',
 vendors: ['mikrotik'],
 statuses: [],
 zones: [],
 healthStates: [],
 pollingStates: [],
 authStates: ['secure'],
 latencyBuckets: [],
 trafficBuckets: [],
 lastSeenBuckets: [],
 registry: { siteId: null, enabled: 'any', monitored: 'any', capability: null, deviceRole: null },
 });
 });
});


// [DATE: 2026-07-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Cover WAN metadata synchronization and unambiguous interface direction labels.
// REASON  : WAN badges were stored separately from the aggregation scope, while ingress/egress labels were misread as subscriber direction.
// IMPACT  : NAS inventory and detail traffic semantics.
// REF     : NAS-TRAFFIC-DIRECTION-AUDIT-2026-07-16

describe('NAS interface traffic semantics', () => {
 it('combines legacy WAN names with interfaces tagged as WAN', () => {
 expect(
 getWanInterfaceNames({
 wan_interfaces: ['ether1'],
 interface_tags: {
 ether1: ['WAN'],
 ether2: ['SFP', 'WAN'],
 ether3: ['Local/LAN'],
 },
 }),
 ).toEqual(['ether1', 'ether2']);
 });

 it('keeps WAN tags and the legacy WAN scope synchronized', () => {
 const enabled = toggleInterfaceTag(
 { interface_tags: { ether9: ['Local/LAN'] }, wan_interfaces: [] },
 'ether9',
 'WAN',
 );
 expect(enabled.interface_tags).toMatchObject({ ether9: ['Local/LAN', 'WAN'] });
 expect(enabled.wan_interfaces).toEqual(['ether9']);

 const disabled = toggleInterfaceTag(enabled, 'ether9', 'WAN');
 expect(disabled.interface_tags).toMatchObject({ ether9: ['Local/LAN'] });
 expect(disabled.wan_interfaces).toEqual([]);
 });

 it('uses subscriber direction only for WAN interfaces', () => {
 expect(getTrafficDirectionLabels(true)).toEqual({
 received: 'Download (Rx)',
 transmitted: 'Upload (Tx)',
 });
 expect(getTrafficDirectionLabels(false)).toEqual({
 received: 'Received (Rx)',
 transmitted: 'Transmitted (Tx)',
 });
 });
});


// [DATE: 2026-07-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Cover live traffic precedence and write-only credential PATCH behavior.
// REASON  : Connected WebSocket sessions retained stale summary traffic and masked communities must never be persisted.
// IMPACT  : NAS KPI freshness and NAS edit security.
// REF     : NAS-LIVE-TRAFFIC-AND-CREDENTIALS-2026-07-20
describe('NAS live traffic and credential contracts', () => {
 // [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
 // CHANGE  : Encode full-fleet traffic parity and flow-gated client fallback.
 // REASON  : The KPI value used the fleet summary while its sparkline tail summed only loaded rows.
 // IMPACT  : NAS KPI card consistency for fleets larger than one cursor page.
 // REF     : NAS-FRONTEND-STABILITY-AUDIT-2026-08-22
 it('prefers the fleet-wide summary regardless of websocket connectivity', () => {
  const rows = [makeNas({ traffic_in_bps: 2_000_000, traffic_out_bps: 1_000_000 })];
  const summary = { traffic_in_bps: 50_000_000, traffic_out_bps: 50_000_000 };

  expect(deriveLiveTrafficMbps(rows, summary, true)).toBe(100);
  expect(deriveLiveTrafficMbps(rows, summary, false)).toBe(100);
 });

 it('falls back to flow-healthy loaded rows without counting disabled devices', () => {
  const live = makeNas({ id: 1, traffic_in_bps: 2_000_000, traffic_out_bps: 1_000_000 });
  const staleFlow = makeNas({
   id: 2,
   traffic_in_bps: 10_000_000,
   traffic_out_bps: 0,
   telemetry_channels: {
    snmp: { state: 'healthy', last_seen: NOW },
    icmp: { state: 'healthy', last_seen: NOW },
    flow: { state: 'stale', last_seen: NOW },
    radius: { state: 'healthy', last_seen: NOW },
    dns: { state: 'healthy', last_seen: NOW },
   } as NasRow['telemetry_channels'],
  });
  const disabledOnline = makeNas({ id: 3, is_enabled: false, traffic_in_bps: 7_000_000, traffic_out_bps: 0 });

  expect(deriveLiveTrafficMbps([live, staleFlow, disabledOnline], null, true)).toBe(3);
 });

 it('omits unchanged masked or blank credentials from PATCH payloads', () => {
  expect(sanitizeNasUpdateCredentials({
   shortname: 'edge',
   secret: '********',
   community: '********',
   snmp_auth_password: '',
   snmp_priv_password: null,
  })).toEqual({ shortname: 'edge' });
 });
});

// [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Cover the honest accounting trend series builder.
// REASON  : Sparklines fabricated floors from the live value and overwrote history tails.
// IMPACT  : NAS observability graph truthfulness.
// REF     : NAS-FRONTEND-STABILITY-AUDIT-2026-08-22
describe('buildTelemetryTrendSeries', () => {
 it('keeps zero hours as zero and sorts oldest to newest', () => {
  const series = buildTelemetryTrendSeries([
   { download_mbps: 12, upload_mbps: 3, sessions: 4 },
   { download_mbps: 0, upload_mbps: 0, sessions: 0 },
  ]);
  expect(series.traffic).toEqual([15, 0]);
  expect(series.sessions).toEqual([4, 0]);
 });

 it('converts hourly byte volumes when throughput fields are absent', () => {
  const bytesPerHourAtOneMbps = 450_000_000;
  const series = buildTelemetryTrendSeries([
   { download: bytesPerHourAtOneMbps, upload: 0, sessions: 1 },
  ]);
  expect(series.traffic).toEqual([1]);
 });

 it('returns empty series for empty input', () => {
  expect(buildTelemetryTrendSeries([])).toEqual({ traffic: [], sessions: [] });
 });
});

describe('NAS adaptive telemetry capabilities & hierarchy derivation', () => {
  it('extracts default capabilities when not specified in extra_data', () => {
    const nas = makeNas({ extra_data: {} });
    expect(getNasCapabilities(nas)).toEqual(['icmp', 'snmp', 'flow', 'radius', 'dns']);
  });

  it('extracts custom capabilities from extra_data', () => {
    const ap = makeNas({
      extra_data: {
        capabilities: ['icmp', 'snmp'],
        device_role: 'access_point',
        parent_nas_id: 10,
      },
    });
    expect(getNasCapabilities(ap)).toEqual(['icmp', 'snmp']);
    expect(getNasDeviceRole(ap)).toBe('access_point');
    expect(getNasParentId(ap)).toBe(10);
  });

  it('extracts role-based default capabilities when capabilities array is omitted', () => {
    const apWithoutCaps = makeNas({
      extra_data: {
        device_role: 'access_point',
      },
    });
    expect(getNasCapabilities(apWithoutCaps)).toEqual(['icmp']);
    expect(getNasDeviceRole(apWithoutCaps)).toBe('access_point');
    expect(getNasParentId(apWithoutCaps)).toBeNull();

    const switchWithoutCaps = makeNas({
      extra_data: {
        device_role: 'switch',
      },
    });
    expect(getNasCapabilities(switchWithoutCaps)).toEqual(['icmp', 'snmp']);
    expect(getNasDeviceRole(switchWithoutCaps)).toBe('switch');
  });

  it('handles empty or missing extra_data cleanly', () => {
    const legacyNas = makeNas({ extra_data: undefined });
    expect(getNasCapabilities(legacyNas)).toEqual(['icmp', 'snmp', 'flow', 'radius', 'dns']);
    expect(getNasDeviceRole(legacyNas)).toBe('core_nas');
    expect(getNasParentId(legacyNas)).toBeNull();
  });

  it('correctly builds NAS hierarchy with parent-child grouping', () => {
    const parent = makeNas({ id: 1, shortname: 'Core-01', extra_data: { device_role: 'core_nas' } });
    const child1 = makeNas({ id: 2, shortname: 'AP-01', extra_data: { device_role: 'access_point', parent_nas_id: 1 } });
    const child2 = makeNas({ id: 3, shortname: 'SW-01', extra_data: { device_role: 'switch', parent_nas_id: 1 } });
    const standalone = makeNas({ id: 4, shortname: 'Core-02', extra_data: { device_role: 'core_nas' } });

    const tree = buildNasHierarchy([parent, child1, child2, standalone]);
    expect(tree).toHaveLength(4);
    expect(tree[0].id).toBe(1);
    expect(tree[0]._hasChildren).toBe(true);
    expect(tree[0]._childCount).toBe(2);
    expect(tree[1].id).toBe(2);
    expect(tree[1]._isChild).toBe(true);
    expect(tree[1]._isLastChild).toBe(false);
    expect(tree[1]._parentNas?.id).toBe(1);
    expect(tree[2].id).toBe(3);
    expect(tree[2]._isChild).toBe(true);
    expect(tree[2]._isLastChild).toBe(true);
    expect(tree[3].id).toBe(4);
    expect(tree[3]._hasChildren).toBe(false);

    // Hierarchical sorting by shortname descending
    const sortedDescTree = buildNasHierarchy([parent, child1, child2, standalone], new Set(), { key: 'shortname', desc: true });
    expect(sortedDescTree.map(n => n.id)).toEqual([4, 1, 3, 2]); // Core-02, Core-01 (SW-01, AP-01)

    // Collapsing parent 1 should hide children
    const collapsedTree = buildNasHierarchy([parent, child1, child2, standalone], new Set([1]));
    expect(collapsedTree).toHaveLength(2);
    expect(collapsedTree.map((n: { id: number }) => n.id)).toEqual([1, 4]);

    // Rescues nodes in circular parent loop (A points to B, B points to A)
    const nodeA = makeNas({ id: 10, shortname: 'Node-A', extra_data: { parent_nas_id: 20 } });
    const nodeB = makeNas({ id: 20, shortname: 'Node-B', extra_data: { parent_nas_id: 10 } });
    const circularTree = buildNasHierarchy([nodeA, nodeB]);
    expect(circularTree).toHaveLength(2);
  });

  it('derives standard status without false-positive alarms when non-active channels are inactive', () => {
    // AP with only ICMP active
    const ap = makeNas({
      is_online: true,
      is_snmp_active: false,
      is_radius_active: false,
      extra_data: {
        capabilities: ['icmp'],
        device_role: 'access_point',
      },
    });

    const status = deriveStandardStatus(ap);
    expect(status).toBe('operational');
  });

  it('derives warning only if snmp is active in capabilities and failing', () => {
    const snmpNas = makeNas({
      is_online: true,
      is_snmp_active: false,
      telemetry_channels: {
        icmp: { state: 'healthy', last_seen: NOW },
        snmp: { state: 'inactive', last_seen: NOW },
      } as NasRow['telemetry_channels'],
      extra_data: {
        capabilities: ['icmp', 'snmp'],
        device_role: 'switch',
      },
    });

    const status = deriveStandardStatus(snmpNas);
    expect(status).toBe('warning');
  });

  it('derives offline when is_online is false regardless of role', () => {
    const offlineAp = makeNas({
      is_online: false,
      extra_data: {
        capabilities: ['icmp'],
        device_role: 'access_point',
      },
    });
    expect(deriveStandardStatus(offlineAp)).toBe('offline');
  });

  it('derives unmanaged when is_enabled is false', () => {
    const disabledAp = makeNas({
      is_enabled: false,
      is_online: false,
      extra_data: {
        capabilities: ['icmp'],
        device_role: 'access_point',
      },
    });
   expect(deriveStandardStatus(disabledAp)).toBe('unmanaged');
   });
 });

// [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Regression coverage for the telemetry numeric-boundary normalizer.
// REASON  : Redis-backed strings reached UI consumers and produced artifacts like the "00300" KPI.
// IMPACT  : normalizeNasTelemetryNumbers contract used by the NAS inventory fetch paths.
// REF     : NAS-ACTIVE-SESSIONS-NUMERIC-BOUNDARY-2026-08-22
describe('normalizeNasTelemetryNumbers', () => {
 it('coerces Redis-style numeric strings into numbers across live telemetry fields', () => {
  const raw = makeNas({
   active_sessions: '12',
   cpu_percent: '3',
   cpu_temperature: '43',
   memory_percent: '18.5',
   latency_ms: '0.28',
   traffic_in_bps: '137522284',
   traffic_out_bps: '3876647',
   uptime_seconds: '86400',
  } as unknown as Partial<NasRow>);
  const normalized = normalizeNasTelemetryNumbers(raw);
  expect(normalized.active_sessions).toBe(12);
  expect(normalized.cpu_percent).toBe(3);
  expect(normalized.cpu_temperature).toBe(43);
  expect(normalized.memory_percent).toBe(18.5);
  expect(normalized.latency_ms).toBe(0.28);
  expect(normalized.traffic_in_bps).toBe(137522284);
  expect(normalized.traffic_out_bps).toBe(3876647);
  expect(normalized.uptime_seconds).toBe(86400);
 });

 it('maps missing or non-numeric telemetry values to null', () => {
  const raw = makeNas({
   active_sessions: null,
   cpu_percent: undefined,
   cpu_temperature: '',
   latency_ms: 'not-a-number',
  } as unknown as Partial<NasRow>);
  const normalized = normalizeNasTelemetryNumbers(raw);
  expect(normalized.active_sessions).toBeNull();
  expect(normalized.cpu_percent).toBeNull();
  expect(normalized.cpu_temperature).toBeNull();
  expect(normalized.latency_ms).toBeNull();
 });

 it('returns a copy without mutating the source row', () => {
  const raw = makeNas({ active_sessions: '7' } as unknown as Partial<NasRow>);
  const normalized = normalizeNasTelemetryNumbers(raw);
  expect((raw as unknown as { active_sessions: unknown }).active_sessions).toBe('7');
  expect(normalized.shortname).toBe(raw.shortname);
  expect(normalized.telemetry_channels).toEqual(raw.telemetry_channels);
 });
});


// [DATE: 2026-09-02] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for flow freshness presentation and failed-summary resolution.
// REASON  : Cached overlays must not make unavailable flow telemetry appear live.
// IMPACT  : NAS detail flow status semantics and operator-facing telemetry labels.
// REF     : NAS-FLOW-FRESHNESS-PRESENTATION-2026-09-02
describe('NAS flow freshness presentation', () => {
  it('maps stale, inactive, healthy, and unknown states to explicit copy', () => {
    expect(getFlowFreshnessPresentation('stale')).toEqual(expect.objectContaining({
      label: 'Stale flow telemetry',
      tone: 'warning',
    }));
    expect(getFlowFreshnessPresentation('inactive')).toEqual(expect.objectContaining({
      label: 'No recent flow telemetry',
      tone: 'muted',
    }));
    expect(getFlowFreshnessPresentation('healthy').tone).toBe('healthy');
    expect(getFlowFreshnessPresentation(undefined).tone).toBe('danger');
  });

  it('does not inherit a live fallback when the current summary request fails', () => {
    expect(resolveFlowSummaryState(undefined, true, 'healthy')).toBe('unknown');
    expect(resolveFlowSummaryState(undefined, false, 'healthy')).toBe('healthy');
  });
});
