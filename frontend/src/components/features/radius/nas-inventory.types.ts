import type { Nas, NasHealthResult } from '@/types';
export type { NasHealthResult };

export type NasRow = Nas & { 
    is_enabled?: boolean;
    has_secret?: boolean;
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