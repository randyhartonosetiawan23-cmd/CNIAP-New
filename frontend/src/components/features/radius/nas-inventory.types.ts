import type { Nas, NasHealthResult as BaseHealthResult } from '@/types';

export type NasRow = Nas & { is_enabled?: boolean };
export type NasHealthResult = BaseHealthResult;

export type NasInventoryStatus = 'operational' | 'warning' | 'critical' | 'offline' | 'unmanaged' | 'maintenance';
export type NasHealthBucket = 'healthy' | 'warning' | 'critical' | 'offline' | 'unknown';
export type NasPollingBucket = 'live' | 'lagging' | 'stale' | 'idle';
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
};

export const NAS_STATUS_META: Record<NasInventoryStatus, { label: string; tone: string }> = {
    operational: { label: 'Operational', tone: 'emerald' },
    warning: { label: 'Warning', tone: 'amber' },
    critical: { label: 'Critical', tone: 'rose' },
    offline: { label: 'Offline', tone: 'slate' },
    unmanaged: { label: 'Unmanaged', tone: 'indigo' },
    maintenance: { label: 'Maintenance', tone: 'blue' },
};