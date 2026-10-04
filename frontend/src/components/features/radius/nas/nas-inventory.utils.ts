import type {
 NasRow,
 NasInventoryFilters,
 NasTelemetrySummary,
 NasInventoryStatus,
 NasPollingBucket,
 NasAuthBucket,
 NasSeenBucket,
 NasHealthBucket,
 NasLatencyBucket,
 NasTrafficBucket,
 NasRegistryFilters,
 NasTriState,
 NasRegistryCapability,
 NasDeviceRole
} from '../nas-inventory.types';
import type { NasTelemetryChannelState } from '@/types';

// [2026-06-01] Codex
// CHANGE : Added canonical NAS inventory filter normalization for persisted UI state.
// REASON : Older localStorage payloads can miss newly added filter groups and would otherwise break the NAS page at runtime.
// IMPACT : NAS inventory filter hydration, matcher stability, and regression coverage.
// REF : docs/architecture/inter_service_contracts.md
function normalizeStringArray<T extends string>(value: unknown): T[] {
 if (!Array.isArray(value)) return [];
 return value.filter((entry): entry is T => typeof entry === 'string');
}

export function normalizeNasInventoryFilters(raw: unknown): NasInventoryFilters {
 const source = raw && typeof raw === 'object' ? raw as Partial<Record<keyof NasInventoryFilters, unknown>> : {};

 return {
 query: typeof source.query === 'string' ? source.query : '',
 vendors: normalizeStringArray(source.vendors),
 statuses: normalizeStringArray<NasInventoryStatus>(source.statuses),
 zones: normalizeStringArray(source.zones),
 healthStates: normalizeStringArray<NasHealthBucket>(source.healthStates),
 pollingStates: normalizeStringArray<NasPollingBucket>(source.pollingStates),
 authStates: normalizeStringArray<NasAuthBucket>(source.authStates),
 latencyBuckets: normalizeStringArray<NasLatencyBucket>(source.latencyBuckets),
 trafficBuckets: normalizeStringArray<NasTrafficBucket>(source.trafficBuckets),
 lastSeenBuckets: normalizeStringArray<NasSeenBucket>(source.lastSeenBuckets),
 registry: normalizeRegistryFilters(source.registry),
 };
 }

 // [2026-08-21] Sanitize the persisted registry group (NAS-PAGE-SERVER-FILTERS).
 function normalizeRegistryFilters(raw: unknown): NasRegistryFilters {
  const src = raw && typeof raw === 'object' ? raw as Partial<NasRegistryFilters> : {};
  const tri = (v: unknown): NasTriState => (v === 'yes' || v === 'no' ? v : 'any');
  const caps: NasRegistryCapability[] = ['icmp', 'snmp', 'flow', 'dns', 'radius'];
  const roles: NasDeviceRole[] = ['core_nas', 'access_point', 'switch'];
  return {
  siteId: typeof src.siteId === 'number' ? src.siteId : null,
  enabled: tri(src.enabled),
  monitored: tri(src.monitored),
  capability: caps.includes(src.capability as NasRegistryCapability) ? (src.capability as NasRegistryCapability) : null,
  deviceRole: roles.includes(src.deviceRole as NasDeviceRole) ? (src.deviceRole as NasDeviceRole) : null,
  };
 }

export function readNumber(data: Record<string, unknown> | null | undefined, keys: string[]): number | null {
 if (!data) return null;
 for (const key of keys) {
 if (typeof data[key] === 'number') return data[key];
 if (typeof data[key] === 'string') {
 const parsed = parseFloat(data[key]);
 if (!isNaN(parsed)) return parsed;
 }
 }
 return null;
}

// [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add a single numeric-boundary normalizer for NAS inventory telemetry rows.
// REASON  : Redis-backed values cross /radius/nas/page as strings and were dropped by UI typeof guards,
//           producing artifacts such as the "00300" Active Sessions KPI.
// IMPACT  : Inventory fetch paths in app/radius/nas/page.tsx; consumers receive number or null only.
// REF     : NAS-ACTIVE-SESSIONS-NUMERIC-BOUNDARY-2026-08-22
const NUMERIC_TELEMETRY_FIELDS = [
 'latency_ms', 'packet_loss', 'availability_pct', 'cpu_percent', 'cpu_temperature',
 'memory_percent', 'storage_percent', 'storage_size_bytes', 'uptime_seconds',
 'active_sessions', 'traffic_in_bps', 'traffic_out_bps',
] as const satisfies readonly (keyof NasRow)[];

export function normalizeNasTelemetryNumbers(row: NasRow): NasRow {
 const next = { ...row };
 for (const key of NUMERIC_TELEMETRY_FIELDS) {
  if (typeof next[key] === 'number') continue;
  next[key] = readNumber(next as unknown as Record<string, unknown>, [key]);
 }
 return next;
}

export function extractExtraData(nas: NasRow): Record<string, unknown> {
 if (typeof nas.extra_data === 'string') {
 try {
 return JSON.parse(nas.extra_data);
 } catch {
 return {};
 }
 }
 return (nas.extra_data as Record<string, unknown>) || {};
}

// [DATE: 2026-09-02] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add canonical flow freshness presentation and failure resolution helpers.
// REASON  : NAS detail must distinguish healthy, stale, inactive, and failed flow telemetry.
// IMPACT  : Flow status semantics shared by the NAS detail modal and its operator banner.
// REF     : NAS-FLOW-FRESHNESS-PRESENTATION-2026-09-02
export type FlowFreshnessPresentation = {
 label: string;
 detail: string;
 tone: 'healthy' | 'warning' | 'muted' | 'danger';
 icon: 'healthy' | 'warning' | 'muted' | 'unknown';
};

export function getFlowFreshnessPresentation(
 state: NasTelemetryChannelState | null | undefined,
): FlowFreshnessPresentation {
 switch (state) {
 case 'healthy':
  return {
  label: 'Live flow telemetry',
  detail: 'Flow samples are arriving within the live freshness window.',
  tone: 'healthy',
  icon: 'healthy',
  };
 case 'degraded':
  return {
  label: 'Degraded flow telemetry',
  detail: 'Flow samples are arriving, but the telemetry path is not fully healthy.',
  tone: 'warning',
  icon: 'warning',
  };
 case 'stale':
  return {
  label: 'Stale flow telemetry',
  detail: 'The latest flow sample is outside the live freshness window.',
  tone: 'warning',
  icon: 'warning',
  };
 case 'inactive':
  return {
  label: 'No recent flow telemetry',
  detail: 'No flow sample is available for this NAS in the live window.',
  tone: 'muted',
  icon: 'muted',
  };
 case 'unknown':
 default:
  return {
  label: 'Flow telemetry unavailable',
  detail: 'The current flow telemetry state could not be confirmed.',
  tone: 'danger',
  icon: 'unknown',
  };
 }
}

// ============================================================
// CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-02] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Prevent a failed flow-summary request from inheriting a live overlay state.
// REASON      : Cached telemetry cannot prove that the current summary request succeeded.
// RISK        : An inaccurate live label can mislead operators during an aggregation outage.
// MITIGATION  : Resolve request failure to an explicit unknown state.
// TESTING     : NAS utility freshness regression coverage.
// APPROVAL    : Pending repository review.
// REF         : NAS-FLOW-FRESHNESS-PRESENTATION-2026-09-02
// ============================================================
export function resolveFlowSummaryState(
 summaryState: NasTelemetryChannelState | null | undefined,
 summaryQueryFailed: boolean,
 fallbackState: NasTelemetryChannelState | null | undefined,
): NasTelemetryChannelState {
 if (summaryQueryFailed) return 'unknown';
 return summaryState ?? fallbackState ?? 'unknown';
}

/**
 * [2026-05-04] antigravity: Extract categorized SNMP metric
 */
export function extractSnmpMetric(nas: NasRow, key: string, fallback: number = 0): number {
 const extra = extractExtraData(nas);
 const snmp = extra.snmp as Record<string, unknown> | undefined;
 if (snmp && (typeof snmp[key] === 'number' || typeof snmp[key] === 'string')) {
 return Number(snmp[key]);
 }
 // Fallback to top-level if legacy keys exist
 if (typeof extra[key] === 'number' || typeof extra[key] === 'string') {
 return Number(extra[key]);
 }
 return fallback;
}

/**
 * [2026-05-04] antigravity: Extract categorized RADIUS metric
 */
export function extractRadiusMetric(nas: NasRow, key: string, fallback: number = 0): number {
 const extra = extractExtraData(nas);
 const radius = extra.radius as Record<string, unknown> | undefined;
 if (radius && (typeof radius[key] === 'number' || typeof radius[key] === 'string')) {
 return Number(radius[key]);
 }
 // Fallback to top-level if legacy keys exist
 if (typeof extra[key] === 'number' || typeof extra[key] === 'string') {
 return Number(extra[key]);
 }
 return fallback;
}

// [2026-05-31] Codex
// CHANGE : Normalize NAS inventory health helpers to prefer telemetry channel freshness and preserve nullable metrics.
// REASON : The backend NAS contract now distinguishes live channel state from missing samples, so frontend inventory logic must stop treating null telemetry as zero.
// IMPACT : NAS inventory status, health, latency, traffic, and freshness buckets become consistent with backend canonical semantics.
// REF : docs/architecture/inter_service_contracts.md, backend/app/domains/radius/services/nas_service.py

function getChannelState(nas: NasRow, channel: keyof NonNullable<NasRow['telemetry_channels']>): string | null {
 return nas.telemetry_channels?.[channel]?.state ?? null;
}

function getFreshnessTimestamp(nas: NasRow): string | null {
 return (
 nas.telemetry_channels?.snmp?.last_seen ??
 nas.telemetry_channels?.icmp?.last_seen ??
 nas.telemetry_channels?.flow?.last_seen ??
 nas.telemetry_channels?.radius?.last_seen ??
 nas.telemetry_channels?.dns?.last_seen ??
 nas.last_seen ??
 null
 );
}

// [2026-08-20] Antigravity
// CHANGE : Added 'dns' capability and buildNasHierarchy helper for hierarchical tree view in NasTable.
// REASON : Support L7 DNS telemetry capability and parent-child NAS infrastructure tree hierarchy.
// IMPACT : NAS capability detection and table hierarchy organization.
// REF : NAS-HIERARCHY-2026-08-20
export function getNasCapabilities(nas: NasRow): ('icmp' | 'snmp' | 'flow' | 'radius' | 'dns')[] {
  const extra = extractExtraData(nas);
  if (Array.isArray(extra.capabilities) && extra.capabilities.length > 0) {
    return extra.capabilities as ('icmp' | 'snmp' | 'flow' | 'radius' | 'dns')[];
  }
  const role = getNasDeviceRole(nas);
  if (role === 'access_point') {
    return ['icmp'];
  }
  if (role === 'switch') {
    return ['icmp', 'snmp'];
  }
  return ['icmp', 'snmp', 'flow', 'radius', 'dns'];
}

export function getNasDeviceRole(nas: NasRow): 'core_nas' | 'access_point' | 'switch' {
  const extra = extractExtraData(nas);
  if (typeof extra.device_role === 'string' && ['core_nas', 'access_point', 'switch'].includes(extra.device_role)) {
    return extra.device_role as 'core_nas' | 'access_point' | 'switch';
  }
  return 'core_nas';
}

export function getNasParentId(nas: NasRow): number | null {
  const extra = extractExtraData(nas);
  if (typeof extra.parent_nas_id === 'number') return extra.parent_nas_id;
  if (typeof extra.parent_nas_id === 'string') {
    const parsed = parseInt(extra.parent_nas_id, 10);
    if (!isNaN(parsed)) return parsed;
  }
  return null;
}

// [2026-08-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Added hierarchical sorting support and branch connection metadata (_isLastChild) to buildNasHierarchy.
// REASON  : Prevent flat sorting from detaching child APs from their parent routers in Tree View mode.
// IMPACT  : NAS table tree view stability, parent-child topological retention, branch connector aesthetics.
// REF     : NAS-HIERARCHICAL-SORTING-2026-08-20

export interface NasTreeNode extends NasRow {
  _treeDepth?: number;
  _isChild?: boolean;
  _hasChildren?: boolean;
  _childCount?: number;
  _parentNas?: NasRow | null;
  _children?: NasRow[];
  _isLastChild?: boolean;
}

export interface HierarchySortConfig {
  key?: string;
  desc?: boolean;
}

export function buildNasHierarchy(
  devices: NasRow[],
  collapsedParentIds: Set<number> = new Set(),
  sortConfig?: HierarchySortConfig
): NasTreeNode[] {
  if (!devices || devices.length === 0) return [];

  const deviceMap = new Map<number, NasRow>();
  devices.forEach(d => deviceMap.set(d.id, d));

  const parentToChildren = new Map<number, NasRow[]>();
  const rootDevices: NasRow[] = [];

  devices.forEach(d => {
    const parentId = getNasParentId(d);
    if (parentId && deviceMap.has(parentId) && parentId !== d.id) {
      if (!parentToChildren.has(parentId)) {
        parentToChildren.set(parentId, []);
      }
      parentToChildren.get(parentId)!.push(d);
    } else {
      rootDevices.push(d);
    }
  });

  const compareNodes = (a: NasRow, b: NasRow): number => {
    if (!sortConfig?.key) {
      const nameA = (a.shortname || a.nasname || '').toLowerCase();
      const nameB = (b.shortname || b.nasname || '').toLowerCase();
      return nameA.localeCompare(nameB);
    }

    const key = sortConfig.key as keyof NasRow;
    const valA = a[key];
    const valB = b[key];

    let result = 0;
    if (typeof valA === 'number' && typeof valB === 'number') {
      result = valA - valB;
    } else if (typeof valA === 'string' && typeof valB === 'string') {
      result = valA.localeCompare(valB);
    } else if (typeof valA === 'boolean' && typeof valB === 'boolean') {
      result = valA === valB ? 0 : valA ? 1 : -1;
    } else if (valA != null && valB == null) {
      result = 1;
    } else if (valA == null && valB != null) {
      result = -1;
    }

    return sortConfig.desc ? -result : result;
  };

  rootDevices.sort(compareNodes);

  const flatResult: NasTreeNode[] = [];

  rootDevices.forEach(root => {
    const children = parentToChildren.get(root.id) || [];
    const hasChildren = children.length > 0;
    const isCollapsed = collapsedParentIds.has(root.id);

    if (hasChildren) {
      children.sort(compareNodes);
    }

    flatResult.push({
      ...root,
      _treeDepth: 0,
      _isChild: false,
      _hasChildren: hasChildren,
      _childCount: children.length,
      _children: children,
    });

    if (hasChildren && !isCollapsed) {
      children.forEach((child, idx) => {
        flatResult.push({
          ...child,
          _treeDepth: 1,
          _isChild: true,
          _isLastChild: idx === children.length - 1,
          _parentNas: root,
        });
      });
    }
  });

  // Track all IDs that are either roots or valid children of existing parents
  const knownHierarchyIds = new Set<number>();
  rootDevices.forEach(r => {
    knownHierarchyIds.add(r.id);
    (parentToChildren.get(r.id) || []).forEach(c => knownHierarchyIds.add(c.id));
  });

  // Rescue only genuine orphan / circular loop nodes that were not reachable from any root
  devices.forEach(d => {
    if (!knownHierarchyIds.has(d.id)) {
      flatResult.push({
        ...d,
        _treeDepth: 0,
        _isChild: false,
        _hasChildren: false,
        _childCount: 0,
      });
      knownHierarchyIds.add(d.id);
    }
  });

  return flatResult;
}

export function deriveStandardStatus(nas: NasRow): NasInventoryStatus {
  if (!nas.is_enabled) return 'unmanaged';

  const capabilities = getNasCapabilities(nas);
  const icmpState = getChannelState(nas, 'icmp');
  const snmpState = getChannelState(nas, 'snmp');

  // If ICMP is monitored and offline, the device is offline
  if (capabilities.includes('icmp')) {
    if (icmpState === 'inactive' || (!nas.is_online && icmpState !== 'stale')) return 'offline';
  }

  const latency = typeof nas.latency_ms === 'number' ? nas.latency_ms : null;
  const cpu = typeof nas.cpu_percent === 'number' ? nas.cpu_percent : null;
  const mem = typeof nas.memory_percent === 'number' ? nas.memory_percent : null;
  const temp = typeof nas.cpu_temperature === 'number' ? nas.cpu_temperature : null;

  if (
    (latency !== null && latency > 250) ||
    (capabilities.includes('snmp') && cpu !== null && cpu > 95) ||
    (capabilities.includes('snmp') && mem !== null && mem > 98) ||
    (temp !== null && temp > 85)
  ) {
    return 'critical';
  }

  const isSnmpFailing = snmpState ? (snmpState === 'stale' || snmpState === 'inactive' || snmpState === 'unknown') : !nas.is_snmp_active;

  if (
    (capabilities.includes('icmp') && icmpState === 'stale') ||
    (capabilities.includes('snmp') && isSnmpFailing) ||
    (latency !== null && latency > 100) ||
    (capabilities.includes('snmp') && cpu !== null && cpu > 85) ||
    (capabilities.includes('snmp') && mem !== null && mem > 90) ||
    (temp !== null && temp > 70)
  ) {
    return 'warning';
  }

  return 'operational';
}

// Keep the compact detail header and footer on the same enabled/reachability vocabulary.
export function getNasDetailStatus(nas: Pick<NasRow, 'is_enabled' | 'is_online'>): 'Unmanaged' | 'Online' | 'Unreachable' {
  if (!nas.is_enabled) return 'Unmanaged';
  return nas.is_online ? 'Online' : 'Unreachable';
}

export function formatLatency(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return '---';
  return `${ms.toFixed(2)} ms`;
}

/**
 * [2026-05-10] Antigravity
 * Format raw bps to professional operational throughput string
 */
export function formatThroughput(bps: number | null | undefined): string {
 if (bps === null || bps === undefined || bps === 0) return '0.0 Mbps';
 if (bps >= 1000000000) return `${(bps / 1000000000).toFixed(2)} Gbps`;
 if (bps >= 1000000) return `${(bps / 1000000).toFixed(1)} Mbps`;
 if (bps >= 1000) return `${(bps / 1000).toFixed(1)} kbps`;
 return `${Math.round(bps)} bps`;
}

export function formatActiveSessions(count: number | null | undefined): string {
 if (count === null || count === undefined) return '0';
 return count.toLocaleString();
}

export function formatPackets(pps: number | null | undefined): string {
 if (pps === null || pps === undefined || pps === 0) return '0 pps';
 if (pps >= 1000000) return `${(pps / 1000000).toFixed(2)} Mpps`;
 if (pps >= 1000) return `${(pps / 1000).toFixed(1)} kpps`;
 return `${pps} pps`;
}

export function deriveSeenBucket(nas: NasRow): NasSeenBucket {
 const timestamp = getFreshnessTimestamp(nas);
 if (!timestamp) return 'unknown';
 const ageMinutes = Math.max(0, (Date.now() - new Date(timestamp).getTime()) / 60000);
 if (ageMinutes <= 5) return 'fresh';
 if (ageMinutes <= 15) return 'recent';
 if (ageMinutes <= 60) return 'stale';
 return 'expired';
}

// [2026-05-31] Codex
// CHANGE : Added polling and auth posture bucket derivation plus a unified NAS filter matcher.
// REASON : The NAS inventory filter contract already exposes these groups, so the UI should derive and apply them from the same canonical telemetry fields as the rest of the module.
// IMPACT : NAS filter panel, inventory list filtering, and future regression tests.
// REF : frontend/src/components/features/radius/nas-inventory.types.ts, docs/architecture/inter_service_contracts.md
export function derivePollingBucket(nas: NasRow): NasPollingBucket {
 const snmpState = getChannelState(nas, 'snmp');
 if (snmpState === 'healthy') return 'fresh';
 if (snmpState === 'degraded') return 'recent';
 if (snmpState === 'stale') return 'stale';
 if (snmpState === 'inactive') return 'expired';

 const timestamp = nas.telemetry_channels?.snmp?.last_seen ?? getFreshnessTimestamp(nas);
 if (!timestamp) return 'unknown';

 const ageMinutes = Math.max(0, (Date.now() - new Date(timestamp).getTime()) / 60000);
 if (ageMinutes <= 5) return 'fresh';
 if (ageMinutes <= 15) return 'recent';
 if (ageMinutes <= 60) return 'stale';
 return 'expired';
}

export function deriveAuthBucket(nas: NasRow): NasAuthBucket {
 if (!nas.is_monitored) return 'unknown';

 const snmpVersion = (nas.snmp_version || '').toLowerCase();
 const hasSecureSnmpv3 =
 snmpVersion === 'v3' &&
 !!nas.snmp_security_name &&
 !!nas.snmp_auth_protocol &&
 !!nas.snmp_priv_protocol;
 const hasRadiusSecret = !!nas.has_secret;
 const hasAnyRadiusActivity = !!nas.is_radius_active || !!nas.last_radius_seen;

 if (hasSecureSnmpv3 && hasRadiusSecret && hasAnyRadiusActivity) return 'secure';
 // SNMPv1/v2c remains legacy even when the NAS also has active radius metadata.
 if (snmpVersion === 'v1' || snmpVersion === 'v2c' || !!nas.community) return 'legacy';
 if (snmpVersion === 'v3' || (hasRadiusSecret && hasAnyRadiusActivity)) return 'mixed';
 return 'unknown';
}

export function deriveHealthBucket(nas: NasRow): NasHealthBucket {
 if (!nas.is_monitored) return 'unknown';

 const icmpState = getChannelState(nas, 'icmp');
 const snmpState = getChannelState(nas, 'snmp');
 if (icmpState === 'inactive' || (!nas.is_online && icmpState !== 'stale')) return 'offline';
 if (icmpState === 'stale' || snmpState === 'stale') return 'warning';
 if (typeof nas.latency_ms !== 'number') return 'unknown';
 if (nas.latency_ms > 180) return 'critical';
 if (nas.latency_ms > 100) return 'warning';
 return 'healthy';
}

export function deriveLatencyBucket(nas: NasRow): NasLatencyBucket {
 const icmpState = getChannelState(nas, 'icmp');
 if (icmpState === 'inactive' || !nas.is_online) return 'unknown';
 if (typeof nas.latency_ms !== 'number') return 'unknown';
 const ms = nas.latency_ms;
 if (ms <= 30) return 'low';
 if (ms <= 100) return 'moderate';
 if (ms <= 200) return 'high';
 return 'critical';
}

export function matchesNasInventoryFilters(
 nas: NasRow,
 siteName: string | null,
 filters: NasInventoryFilters,
): boolean {
 const matchesStatus = filters.statuses.length === 0 || filters.statuses.includes(deriveStandardStatus(nas));
 const matchesHealth = filters.healthStates.length === 0 || filters.healthStates.includes(deriveHealthBucket(nas));
 const matchesPolling = filters.pollingStates.length === 0 || filters.pollingStates.includes(derivePollingBucket(nas));
 const matchesAuth = filters.authStates.length === 0 || filters.authStates.includes(deriveAuthBucket(nas));
 const matchesLatency = filters.latencyBuckets.length === 0 || filters.latencyBuckets.includes(deriveLatencyBucket(nas));
 const matchesTraffic = filters.trafficBuckets.length === 0 || filters.trafficBuckets.includes(deriveTrafficBucket(nas));
 const matchesSeen = filters.lastSeenBuckets.length === 0 || filters.lastSeenBuckets.includes(deriveSeenBucket(nas));
 const matchesVendor = filters.vendors.length === 0 || filters.vendors.includes((nas.vendor || 'other').toLowerCase());
 const matchesZone = filters.zones.length === 0 || (nas.site_id !== null && nas.site_id !== undefined && filters.zones.includes(nas.site_id.toString()));

 // [2026-08-21] Registry group mirrors the server-side /nas/page filters so
 // saved-filter semantics hold even when rows arrive unfiltered.
 // REF: NAS-PAGE-SERVER-FILTERS-2026-08-21
 const reg = filters.registry;
 const extra = extractExtraData(nas);
 const caps = Array.isArray(extra.capabilities) ? (extra.capabilities as string[]) : [];
 const matchesRegistry =
  (reg.siteId === null || nas.site_id === reg.siteId) &&
  (reg.enabled === 'any' || nas.is_enabled === (reg.enabled === 'yes')) &&
  (reg.monitored === 'any' || nas.is_monitored === (reg.monitored === 'yes')) &&
  (reg.capability === null || caps.includes(reg.capability)) &&
  (reg.deviceRole === null || extra.device_role === reg.deviceRole);

 return matchQuery(nas, siteName, filters.query) &&
 matchesStatus &&
 matchesHealth &&
 matchesPolling &&
 matchesAuth &&
 matchesLatency &&
 matchesTraffic &&
 matchesSeen &&
 matchesVendor &&
 matchesZone &&
 matchesRegistry;
}

export function deriveTrafficBucket(nas: NasRow): NasTrafficBucket {
 const ingress = typeof nas.traffic_in_bps === 'number' ? nas.traffic_in_bps : null;
 const egress = typeof nas.traffic_out_bps === 'number' ? nas.traffic_out_bps : null;
 if (ingress === null && egress === null) return 'unknown';
 const bps = (ingress ?? 0) + (egress ?? 0);
 // [2026-07-07] CNIAP-FRONTEND-FLOW-STABILITY-2026-07-07
 // CHANGE  : Only show 'light' traffic when flow channel is healthy.
 // REASON  : Stale flow data should not be classified as active traffic.
 // IMPACT  : NAS inventory traffic bucket accuracy.
 // REF     : CNIAP-FRONTEND-FLOW-STABILITY-2026-07-07
 if (bps === 0) return getChannelState(nas, 'flow') === 'healthy' ? 'light' : 'unknown';
 const mbps = bps / 1000000;
 if (mbps < 10) return 'light';
 if (mbps < 500) return 'moderate';
 return 'heavy';
}

// matchQuery... (kept)

export function matchQuery(nas: NasRow, siteName: string | null, query: string) {
 if (!query.trim()) return true;
 const haystack = [
 nas.nasname,
 nas.shortname,
 nas.type,
 nas.server,
 nas.community,
 siteName,
 nas.snmp_version,
 nas.zabbix_host_id,
 nas.description,
 nas.comment,
 ...(nas.tags || []),
 ]
 .filter(Boolean)
 .join(' ')
 .toLowerCase();
 return haystack.includes(query.toLowerCase());
}

// [DATE: 2026-07-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Unify legacy WAN interface names with editable interface role tags and define perspective-safe direction labels.
// REASON  : WAN tag edits did not affect traffic scoping, while ingress/egress labels were ambiguous on LAN-facing interfaces.
// IMPACT  : NAS inventory and detail traffic aggregation semantics.
// REF     : NAS-TRAFFIC-DIRECTION-AUDIT-2026-07-16
function isRecord(value: unknown): value is Record<string, unknown> {
 return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function getWanInterfaceNames(interfaceInfo: unknown): string[] {
 if (!isRecord(interfaceInfo)) return [];

 const wanNames = new Set<string>();
 if (Array.isArray(interfaceInfo.wan_interfaces)) {
 interfaceInfo.wan_interfaces.forEach((name) => {
 if (typeof name === 'string' && name.length > 0) wanNames.add(name);
 });
 }

 if (isRecord(interfaceInfo.interface_tags)) {
 Object.entries(interfaceInfo.interface_tags).forEach(([name, tags]) => {
 if (Array.isArray(tags) && tags.some((tag) => tag === 'WAN')) {
 wanNames.add(name);
 }
 });
 }

 return Array.from(wanNames);
}

export function toggleInterfaceTag(
 interfaceInfo: Record<string, unknown>,
 interfaceName: string,
 tag: string,
): Record<string, unknown> {
 const rawTagRegistry = isRecord(interfaceInfo.interface_tags)
 ? interfaceInfo.interface_tags
 : {};
 const configuredWanNames = getWanInterfaceNames(interfaceInfo);
 const rawCurrentTags = rawTagRegistry[interfaceName];
 const currentTags = Array.isArray(rawCurrentTags)
 ? rawCurrentTags.filter((value): value is string => typeof value === 'string')
 : deriveInterfaceTags(interfaceName, configuredWanNames.includes(interfaceName));
 const nextTags = currentTags.includes(tag)
 ? currentTags.filter((value) => value !== tag)
 : [...currentTags, tag];
 const nextWanNames = new Set(configuredWanNames);

 if (tag === 'WAN') {
 if (nextTags.includes('WAN')) nextWanNames.add(interfaceName);
 else nextWanNames.delete(interfaceName);
 }

 return {
 ...interfaceInfo,
 interface_tags: {
 ...rawTagRegistry,
 [interfaceName]: nextTags,
 },
 wan_interfaces: Array.from(nextWanNames),
 };
}

export function getTrafficDirectionLabels(isWan: boolean): {
 received: string;
 transmitted: string;
} {
 return isWan
 ? { received: 'Download (Rx)', transmitted: 'Upload (Tx)' }
 : { received: 'Received (Rx)', transmitted: 'Transmitted (Tx)' };
}

/**
 * [2026-05-16] Antigravity
 * Detect interface roles based on naming conventions and metadata (Intelligent Tagging)
 */
export function deriveInterfaceTags(name: string, isWanManual: boolean = false): string[] {
 const tags: string[] = [];
 const lowerName = name.toLowerCase();

 // 1. WAN Detection - ONLY if explicitly marked as WAN manual override
 if (isWanManual) {
 tags.push('WAN');
 }

 // 2. VLAN Detection - Automatic based on naming convention
 if (lowerName.includes('vlan') || lowerName.includes('.')) {
 const vlanId = name.match(/\d+/)?.[0];
 tags.push(vlanId ? `VLAN ${vlanId}` : 'VLAN');
 }

 // 3. SFP Detection - Automatic based on hardware naming
 if (
 lowerName.includes('sfp') || 
 lowerName.includes('optic') || 
 lowerName.includes('fiber') || 
 lowerName.includes('xfp') || 
 lowerName.includes('qsfp')
 ) {
 tags.push('SFP');
 }

 // 4. Trunk/Bridge/Aggregation Detection - Automatic
 if (
 lowerName.includes('bridge') || 
 lowerName.includes('bond') || 
 lowerName.includes('po') || 
 lowerName.includes('trunk') || 
 lowerName.includes('agg') || 
 lowerName.includes('ae')
 ) {
 tags.push('Trunk');
 }

 // 5. Local/LAN - Default for all interfaces that are not explicitly WAN
 if (!isWanManual || lowerName.includes('lan') || lowerName.includes('local') || lowerName.includes('inside') || lowerName.includes('trusted')) {
 tags.push('Local/LAN');
 }

 return tags;
}

export function formatUptime(secs: number | null | undefined): string {
 if (secs === null || secs === undefined || secs === 0) return '---';
 const days = Math.floor(secs / 86400);
 const hours = Math.floor((secs % 86400) / 3600);
 const mins = Math.floor((secs % 3600) / 60);
 const remainderSecs = secs % 60;
 if (days > 0) {
 return `${days}d ${hours}h`;
 } else if (hours > 0) {
 return `${hours}h ${mins}m`;
 } else if (mins > 0) {
 return `${mins}m ${remainderSecs}s`;
 } else {
 return `${secs}s`;
 }
}

// [2026-05-17] engineer@sistem.id
// CHANGE : Exported readStoredJson and writeStoredJson
// REASON : Keep legacy imports working
// IMPACT : nas-inventory.utils.ts
// REF : none
import { readStoredJson, writeStoredJson } from '@/lib/storage';

export { readStoredJson, writeStoredJson };



// [2026-07-03] Phase 1: NAS Outage Audit & SLA utility functions
// CHANGE : Added outage/SLA formatting helpers for frontend badge/info rendering.
// REASON : Consistent duration formatting and semantic badge derivation across all NAS outage/SLA components.
// IMPACT : nas-inventory.utils.ts, NasTable, NasObservabilityGrid, NasAuditTimeline
// REF : docs/architecture/inter_service_contracts.md

/**
 * Format a duration in seconds to human-readable string.
 * Examples: "2h 30m", "1d 5h", "45m 20s", "< 1m"
 */
export function formatDuration(seconds: number | null | undefined): string {
 if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0) return '---';
 if (seconds === 0) return '0s';
 const d = Math.floor(seconds / 86400);
 const h = Math.floor((seconds % 86400) / 3600);
 const m = Math.floor((seconds % 3600) / 60);
 const s = Math.floor(seconds % 60);
 const parts: string[] = [];
 if (d > 0) parts.push(`${d}d`);
 if (h > 0) parts.push(`${h}h`);
 if (m > 0) parts.push(`${m}m`);
 if (s > 0 && d === 0 && h === 0) parts.push(`${s}s`);
 return parts.join(' ') || '< 1s';
}

/**
 * Derive color/style class for an outage status badge.
 */
export function deriveOutageBadge(status: string | null | undefined): { label: string; bg: string; text: string; dot: string } {
 switch (status) {
 case 'active':
 return { label: 'Outage', bg: 'bg-rose-500/10', text: 'text-rose-400', dot: 'bg-rose-500 animate-pulse' };
 case 'acknowledged':
 return { label: 'Acknowledged', bg: 'bg-amber-500/10', text: 'text-amber-400', dot: 'bg-amber-500' };
 case 'resolved':
 return { label: 'Resolved', bg: 'bg-emerald-500/10', text: 'text-emerald-400', dot: 'bg-emerald-500' };
 case 'closed':
 return { label: 'Closed', bg: 'bg-zinc-500/10', text: 'text-zinc-400', dot: 'bg-zinc-500' };
 default:
 return { label: 'No Outage', bg: 'bg-zinc-800/40', text: 'text-zinc-500', dot: 'bg-zinc-600' };
 }
}

/**
 * Derive color/style for an SLA percentage value.
 */
export function deriveSlaBadge(pct: number | null | undefined, slaTarget: number = 99.9): { label: string; color: 'success' | 'warning' | 'danger' | 'neutral' } {
 if (pct === null || pct === undefined || !Number.isFinite(pct)) return { label: 'N/A', color: 'neutral' };
 if (pct >= slaTarget) return { label: 'Met', color: 'success' };
 return { label: 'Breached', color: 'danger' };
}

export function getNasAuditHref(nasIp: string): string {
 const basePath = (import.meta.env.VITE_BASE_PATH || '/cniap').replace(/\/$/, '');
 return `${basePath}/audit?search=${encodeURIComponent(nasIp)}`;
}

export function formatSlaTarget(target: number): string {
 return Number(target.toFixed(3)).toString();
}

/**
 * Format cause estimation confidence as a percentage string.
 */
export function formatCauseConfidence(confidence: number | null | undefined): string {
 if (confidence === null || confidence === undefined) return '--';
 return `${(confidence * 100).toFixed(0)}%`;
}


// ============================================================
// 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-07-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Reconcile canonical NAS detail with live telemetry and omit write-only credentials from unchanged PATCH payloads.
// REASON      : One-time detail data overrode WebSocket updates, and masked SNMP communities must never be persisted.
// RISK        : Incorrect field ownership can show stale configuration or telemetry.
// MITIGATION  : Only the explicit operational field allowlist is sourced from the live row; canonical configuration remains authoritative.
// TESTING     : Vitest regression coverage for merge, traffic precedence, and credential sanitization.
// APPROVAL    : Pending frontend/security review.
// REF         : NAS-DETAIL-LIVE-RECONCILIATION-2026-07-20
// ============================================================
const LIVE_OPERATIONAL_FIELDS = [
 'is_online', 'is_snmp_active', 'is_radius_active', 'last_seen', 'last_radius_seen',
 'latency_ms', 'packet_loss', 'availability_pct', 'cpu_percent', 'cpu_temperature',
 'memory_percent', 'storage_percent', 'storage_size_bytes', 'uptime_seconds',
 'uptime_human', 'active_sessions', 'traffic_in_bps', 'traffic_out_bps', 'interfaces',
 'telemetry_channels', 'overall_freshness_state', 'freshness_policy_version',
] as const satisfies readonly (keyof NasRow)[];

export function mergeNasDetailState(
 liveNas: NasRow,
 canonicalNas: NasRow | null,
 localInterfaceInfo: Record<string, unknown>,
): NasRow {
 const merged = LIVE_OPERATIONAL_FIELDS.reduce<NasRow>((current, field) => {
  const value = liveNas[field];
  return value === undefined
   ? current
   : { ...current, [field]: value };
 }, { ...liveNas, ...(canonicalNas ?? {}) });

 return {
  ...merged,
  interface_info: localInterfaceInfo,
 };
}

// [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Prefer the fleet-wide summary unconditionally and gate the client fallback by flow freshness plus enablement.
// REASON  : The KPI value used the whole-fleet summary while its sparkline summed only loaded rows, so one card mixed sources.
// IMPACT  : NAS KPI card consistency for fleets larger than one cursor page.
// REF     : NAS-FRONTEND-STABILITY-AUDIT-2026-08-22
export function deriveLiveTrafficMbps(
  nasList: NasRow[],
  summary: Pick<NasTelemetrySummary, 'traffic_in_bps' | 'traffic_out_bps'> | null,
  _websocketConnected: boolean,
): number {
  if (summary) {
    return ((summary.traffic_in_bps ?? 0) + (summary.traffic_out_bps ?? 0)) / 1_000_000;
  }
  return (Array.isArray(nasList) ? nasList : []).reduce((total, nas) => {
    if (!nas.is_enabled || nas.telemetry_channels?.flow?.state !== 'healthy') return total;
    return total + (nas.traffic_in_bps || 0) + (nas.traffic_out_bps || 0);
  }, 0) / 1_000_000;
}

// [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Build honest hourly trend series straight from backend accounting samples.
// REASON  : Sparklines previously floored zeros against the live value and overwrote the newest history point.
// IMPACT  : NAS observability graph truthfulness and zero-hour representation.
// REF     : NAS-FRONTEND-STABILITY-AUDIT-2026-08-22
export interface TelemetryUsageSample {
  download?: number | null;
  upload?: number | null;
  download_mbps?: number | null;
  upload_mbps?: number | null;
  sessions?: number | null;
}

export function buildTelemetryTrendSeries(samples: TelemetryUsageSample[]): {
  traffic: number[];
  sessions: number[];
} {
  const safeSamples = Array.isArray(samples) ? samples : [];
  const readableTime = (sample: TelemetryUsageSample): number | null => {
    const raw = (sample as { time?: unknown }).time;
    if (typeof raw !== 'string' || raw.length === 0) return null;
    const parsed = new Date(raw).getTime();
    return Number.isNaN(parsed) ? null : parsed;
  };
  const times = safeSamples.map(readableTime);
  const ordered = times.every((value) => value !== null)
    ? [...safeSamples].sort(
        (a, b) => (readableTime(a) as number) - (readableTime(b) as number),
      )
    : [...safeSamples];
  const traffic = ordered.map((sample) => {
    if (typeof sample.download_mbps === 'number' || typeof sample.upload_mbps === 'number') {
      return (sample.download_mbps || 0) + (sample.upload_mbps || 0);
    }
    const volumeBytes = (sample.download || 0) + (sample.upload || 0);
    return (volumeBytes * 8) / 3_600_000_000;
  });
  const sessions = ordered.map((sample) => sample.sessions || 0);
  return { traffic, sessions };
}

export function sanitizeNasUpdateCredentials(payload: Record<string, unknown>): Record<string, unknown> {
 const sanitized = { ...payload };
 for (const key of ['secret', 'community', 'snmp_auth_password', 'snmp_priv_password']) {
  const value = sanitized[key];
  if (value === undefined || value === null || value === '' || value === '********') {
   delete sanitized[key];
  }
 }
 return sanitized;
}
