import type { Nas, NasHealthResult } from '@/types';
export type { NasHealthResult };

export type NasRow = Nas & { 
    is_enabled?: boolean;
    has_secret?: boolean;
    // [REAL-TIME TELEMETRY]
    is_online?: boolean;
    cpu_percent?: number;
    memory_percent?: number;
    storage_percent?: number;
    latency_ms?: number;
    packet_loss?: number;
    uptime_seconds?: number;
    uptime_human?: string;
    traffic_in_bps?: number;
    traffic_out_bps?: number;
    packets_in?: number;
    packets_out?: number;
    last_seen?: string;
    vendor?: string;
    model?: string;
    firmware_version?: string;
    serial_number?: string;
    mac_address?: string;
    active_sessions?: number;
    interfaces?: Array<{
        name: string;
        index: number;
        status: string;
        speed_bps: number;
        traffic_in_bps: number;
        traffic_out_bps: number;
        packets_in?: number;
        packets_out?: number;
    }>;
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