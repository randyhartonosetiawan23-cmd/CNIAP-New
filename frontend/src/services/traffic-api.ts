/**
 * Traffic Analytics API Service - CNIAP Enterprise Frontend
 * 
 * Connects to:
 * - Backend /api/v1/traffic/* endpoints (FastAPI)
 * - Rust Engine /api/v1/* endpoints (direct for real-time data)
 */

import { apiFetch } from "@/lib/api-client";
import { formatBytes } from "@/utils/format";

// ============================================================
// CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Align frontend traffic types and query parameters with the
//               Rust collector and FastAPI top-talker contracts.
// REASON      : Rust exposes collector state as boolean values under
//               `collectors`, while FastAPI expects `hours` rather than the
//               frontend-only `period` query parameter.
// RISK        : Incorrect typing previously caused undefined UI values and
//               silently ignored top-talker time-window selections.
// MITIGATION  : Preserve additive response fields, normalize totals locally,
//               and cover the public query/response behavior with unit tests.
// TESTING     : Required: traffic-api unit tests, TypeScript, ESLint, and
//               frontend build.
// APPROVAL    : Pending repository review.
// REF         : CNIAP-COLLECTOR-API-CONTRACT-2026-08-29
// ============================================================

// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add optional caller cancellation to traffic service requests.
// REASON  : The traffic page refreshes on an interval and must cancel obsolete requests during route changes or unmount.
// IMPACT  : Frontend traffic-service transport options; request payloads and endpoint contracts are unchanged.
// REF     : UI-AUDIT-TRAFFIC-LIFECYCLE-2026-09-16

// ============================================================================
// Types for Rust Engine API
// ============================================================================

export type CollectorName =
    | "netflow"
    | "sflow"
    | "ipfix"
    | "syslog"
    | "snmp_trap";

export interface CollectorStatus {
    collectors: Record<CollectorName, boolean>;
    total_flows_ingested: number;
    status: string;
}

export interface CacheStats {
    mac_cache: {
        hits: number;
        misses: number;
    };
    session_cache: {
        active_sessions: number;
    };
    collector: {
        running: boolean;
    };
}

export interface FlowData {
    status: string;
    count?: number;
    total_flows_ingested?: number;
    recent_flows: FlowRecord[];
    message?: string;
}

export interface FlowRecord {
    src_ip: string;
    dst_ip: string;
    src_port: number | null;
    dst_port: number | null;
    protocol: number | null;
    bytes: number | null;
    packets: number | null;
    time: string;
}

// ============================================================================
// Types for Backend API
// ============================================================================

export interface TopTalker {
    ip: string;
    username: string | null;
    mac: string | null;
    bytes_total: number;
    primary_app: string | null;
}

export type TrafficPeriod = "1h" | "6h" | "24h" | "7d";

export interface TrafficRequestOptions {
    signal?: AbortSignal;
}

export function collectorIsRunning(
    status: CollectorStatus | null,
    collector: CollectorName,
): boolean {
    return status?.collectors?.[collector] === true;
}

export function getFlowTotal(data: FlowData | null): number {
    return data?.total_flows_ingested ?? data?.count ?? 0;
}

export function periodToHours(period: TrafficPeriod): number {
    return {
        "1h": 1,
        "6h": 6,
        "24h": 24,
        "7d": 168,
    }[period];
}

export interface BandwidthTrend {
    timestamp: string;
    bytes_in: number;
    bytes_out: number;
    flows: number;
}

export interface TrafficSummary {
    total_flows_24h: number;
    total_bytes_24h: number;
    unique_ips_24h: number;
    top_protocol: string;
    anomalies_detected: number;
}

export interface AnomalyAlert {
    id: string;
    type: 'bandwidth_spike' | 'unusual_port' | 'suspicious_ip' | 'ddos_pattern';
    severity: 'low' | 'medium' | 'high' | 'critical';
    src_ip: string;
    details: string;
    detected_at: string;
    resolved: boolean;
}

// Types for Rust Engine Predictions
export interface TrafficPrediction {
    metric: string;
    current_value: number;
    predicted_value: number;
    confidence_interval: {
        lower: number;
        upper: number;
    };
    trend: 'increasing' | 'decreasing' | 'stable';
    forecast_horizon: string;
}

export interface RustAnomaly {
    id: string;
    anomaly_type: string;
    severity: number;
    src_ip: string;
    dst_ip?: string;
    detected_at: string;
    description: string;
    is_active: boolean;
}

// ============================================================================
// API Service
// ============================================================================

export const trafficApi = {
    // === Backend Proxy APIs (Replacing Direct Rust Calls) ===
    // [SECURITY] All traffic now routed via Backend for RBAC/Audit

    /**
     * Get collector status from Rust engine (via Proxy)
     */
    getCollectorStatus: async (options: TrafficRequestOptions = {}): Promise<CollectorStatus> => {
        return apiFetch<CollectorStatus>('/rust-proxy/collectors/status', options);
    },

    /**
     * Get cache statistics from Rust engine (via Proxy)
     */
    getCacheStats: async (options: TrafficRequestOptions = {}): Promise<CacheStats> => {
        return apiFetch<CacheStats>('/rust-proxy/cache/stats', options);
    },

    /**
     * Get flow data from Rust engine (via Proxy)
     */
    getFlows: async (options: TrafficRequestOptions = {}): Promise<FlowData> => {
        return apiFetch<FlowData>('/rust-proxy/flows', options);
    },

    /**
     * Get traffic predictions from Rust engine (Holt-Winters forecasting) (via Proxy)
     */
    getPredictions: async (): Promise<TrafficPrediction[]> => {
        try {
            const data = await apiFetch<{ predictions: TrafficPrediction[] }>('/rust-proxy/predictions');
            return data.predictions || [];
        } catch (error) {
            console.warn('Rust Engine predictions unavailable via Proxy:', error);
            return [];
        }
    },

    /**
     * Get recent anomalies detected by Rust engine (via Proxy)
     */
    getRecentAnomalies: async (): Promise<RustAnomaly[]> => {
        try {
            const data = await apiFetch<{ anomalies: RustAnomaly[] }>('/rust-proxy/anomalies/recent');
            return data.anomalies || [];
        } catch (error) {
            console.warn('Rust Engine anomalies unavailable via Proxy:', error);
            return [];
        }
    },

    // === Backend APIs (via FastAPI) ===

    /**
     * Get traffic summary for dashboard
     */
    getSummary: async (): Promise<TrafficSummary> => {
        return apiFetch<TrafficSummary>('/traffic/summary');
    },

    /**
     * Get top talkers (highest bandwidth users)
     */
    getTopTalkers: async (params?: {
        limit?: number;
        period?: TrafficPeriod;
        hours?: number;
    }, options: TrafficRequestOptions = {}): Promise<TopTalker[]> => {
        const queryParams = new URLSearchParams();
        if (params?.limit) queryParams.set('limit', String(params.limit));
        if (params?.hours) queryParams.set('hours', String(params.hours));
        else if (params?.period) queryParams.set('hours', String(periodToHours(params.period)));
        const query = queryParams.toString();
        return apiFetch<TopTalker[]>(`/traffic/top-talkers${query ? `?${query}` : ''}`, options);
    },

    /**
     * Get top visited domains
     */
    getTopDomains: async (params?: {
        limit?: number;
        hours?: number;
    }): Promise<{ domain: string; hits: number; category: string; reputation: number; bytes: number }[]> => {
        const queryParams = new URLSearchParams();
        if (params?.limit) queryParams.set('limit', String(params.limit));
        if (params?.hours) queryParams.set('hours', String(params.hours));
        const query = queryParams.toString();
        // [NOTE] Using generic any[] return for now, strict type added inline
        return apiFetch<{ domain: string; hits: number; category: string; reputation: number; bytes: number }[]>(`/traffic/top-domains${query ? `?${query}` : ''}`);
    },

    /**
     * Get bandwidth trends over time
     */
    getBandwidthTrends: async (params?: {
        period?: '1h' | '6h' | '24h' | '7d';
        interval?: '1m' | '5m' | '15m' | '1h';
    }): Promise<BandwidthTrend[]> => {
        const queryParams = new URLSearchParams();
        if (params?.period) queryParams.set('period', params.period);
        if (params?.interval) queryParams.set('interval', params.interval);
        const query = queryParams.toString();
        return apiFetch<BandwidthTrend[]>(`/traffic/bandwidth${query ? `?${query}` : ''}`);
    },

    /**
     * Get anomaly alerts
     */
    getAnomalies: async (params?: {
        severity?: string;
        resolved?: boolean;
    }): Promise<AnomalyAlert[]> => {
        const queryParams = new URLSearchParams();
        if (params?.severity) queryParams.set('severity', params.severity);
        if (params?.resolved !== undefined) queryParams.set('resolved', String(params.resolved));
        const query = queryParams.toString();
        return apiFetch<AnomalyAlert[]>(`/traffic/anomalies${query ? `?${query}` : ''}`);
    },

    // === Helpers ===
    formatBytes,

    /**
     * Get protocol name from number
     */
    getProtocolName: (proto: number): string => {
        const protocols: Record<number, string> = {
            1: 'ICMP',
            6: 'TCP',
            17: 'UDP',
            47: 'GRE',
            50: 'ESP',
            51: 'AH',
            89: 'OSPF',
        };
        return protocols[proto] || `Proto ${proto}`;
    },
};

export default trafficApi;
