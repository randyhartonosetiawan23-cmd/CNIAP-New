// [2026-08-18] Antigravity
// CHANGE : Exported Rack and Room topology interfaces.
// REASON : Provide strict type safety for topology data across NasPage and NasRegistrationModal, eliminating loose casting.
// IMPACT : nas-inventory.types.ts, page.tsx, NasRegistrationModal.tsx.
// REF : NAS-TOPOLOGY-TYPE-SAFETY-2026-08-18

// [2026-05-16] Antigravity
// CHANGE : Simplified NasRow to eliminate field duplication with Nas base type
// REASON : After syncing Nas base interface with NasRead backend schema (GAP-4),
// all telemetry, interface, and zabbix fields are now canonically declared
// in types/index.ts. NasRow remains only for inventory-view optional overrides.
// IMPACT : nas-inventory.types.ts consumers (NasTable, NasDetailModal, nas-inventory.utils.ts)
// REF : GAP-1, GAP-4, backend/app/domains/radius/schemas/nas.py:NasRead

import type { Nas, NasHealthResult } from '@/types';
export type { NasHealthResult };

export type DeviceRole = 'core_nas' | 'access_point' | 'switch';
export type TelemetryChannelKey = 'icmp' | 'snmp' | 'flow' | 'radius';

export interface Rack {
  id: number;
  name: string;
  site_id?: number | null;
}

export interface Room {
  id: number;
  name: string;
  floor?: string;
}

// NasRow extends Nas with optional overrides for optional telemetry fields
// in the inventory table context. All canonical fields are in Nas base type.
export type NasRow = Nas & {
  // These are canonical in Nas but declared as optional here because
  // inventory list responses may omit them for performance reasons.
  cpu_temperature?: number | null;
  storage_size_bytes?: number | null;
  serial_number?: string | null;
  zabbix_status?: string | null;
  device_role?: DeviceRole;
  capabilities?: TelemetryChannelKey[];
  parent_nas_id?: number | null;
};

export type NasInventoryStatus = 'operational' | 'warning' | 'critical' | 'offline' | 'maintenance' | 'unmanaged';
export type NasHealthBucket = 'healthy' | 'warning' | 'critical' | 'offline' | 'unknown';
export type NasPollingBucket = 'fresh' | 'recent' | 'stale' | 'expired' | 'unknown';
export type NasAuthBucket = 'secure' | 'mixed' | 'legacy' | 'unknown';
export type NasLatencyBucket = 'low' | 'moderate' | 'high' | 'critical' | 'unknown';
export type NasTrafficBucket = 'light' | 'moderate' | 'heavy' | 'unknown';
export type NasSeenBucket = 'fresh' | 'recent' | 'stale' | 'expired' | 'unknown';

export interface NasInventoryFilters {
  query: string;
  vendors: string[];
  statuses: NasInventoryStatus[];
  zones: string[];
  healthStates: NasHealthBucket[];
  pollingStates: NasPollingBucket[];
  authStates: NasAuthBucket[];
  latencyBuckets: NasLatencyBucket[];
  trafficBuckets: NasTrafficBucket[];
  lastSeenBuckets: NasSeenBucket[];
  // [2026-08-21] Registry group is applied SERVER-SIDE via /nas/page params
  // (NAS-PAGE-SERVER-FILTERS-2026-08-21); the client matcher re-checks it so
  // saved filters stay consistent even when rows arrive unfiltered.
  registry: NasRegistryFilters;
}

export type NasRegistryCapability = 'icmp' | 'snmp' | 'flow' | 'dns' | 'radius';
export type NasDeviceRole = 'core_nas' | 'access_point' | 'switch';
export type NasTriState = 'any' | 'yes' | 'no';

export interface NasRegistryFilters {
  siteId: number | null;
  enabled: NasTriState;
  monitored: NasTriState;
  capability: NasRegistryCapability | null;
  deviceRole: NasDeviceRole | null;
}

export interface SavedNasFilter {
 id: string;
 name: string;
 filters: NasInventoryFilters;
}

export const DEFAULT_NAS_INVENTORY_FILTERS: NasInventoryFilters = {
 query: '',
 vendors: [],
 statuses: [],
 zones: [],
 healthStates: [],
 pollingStates: [],
 authStates: [],
 latencyBuckets: [],
 trafficBuckets: [],
 lastSeenBuckets: [],
 registry: { siteId: null, enabled: 'any', monitored: 'any', capability: null, deviceRole: null },
};


// [2026-05-18] engineer@sistem.id
// CHANGE : Added NasTelemetrySummary interface.
// REASON : Support high-performance centralized live telemetry aggregation.
// IMPACT : nas-inventory.types.ts, page.tsx
// REF : none
export interface NasTelemetrySummary {
 total: number;
 monitored: number;
 online: number;
 offline: number;
 reachable: number;
 unreachable: number;
 unknown: number;
 degraded: number;
 sessions: number;
 traffic_in_bps: number;
 traffic_out_bps: number;
 average_latency_ms: number;
 current_reachability_pct: number;
 availability_pct: number;
 failed_auth: number;
}