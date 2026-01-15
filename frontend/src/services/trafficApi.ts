/**
 * Traffic Analytics API Service - Campus NMS Frontend
 * 
 * Connects to:
 * - Backend /api/v1/traffic/* endpoints (FastAPI)
 * - Rust Engine /api/v1/* endpoints (direct for real-time data)
 */

import { apiFetch } from "@/utils/api";

// ============================================================================
// Types for Rust Engine API
// ============================================================================

export interface CollectorStatus {
    netflow: {
        enabled: boolean;
        port: number;
        packets_received: number;
    };
    sflow: {
        enabled: boolean;
        port: number;
        packets_received: number;
    };
    ipfix: {
        enabled: boolean;
        port: number;
        packets_received: number;
    };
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
    total_flows_ingested: number;
    recent_flows: FlowRecord[];
    message: string;
}

export interface FlowRecord {
    src_ip: string;
    dst_ip: string;
    src_port: number;
    dst_port: number;
    protocol: number;
    bytes: number;
    packets: number;
    timestamp: string;
}

// ============================================================================
// Types for Backend API
// ============================================================================

export interface TopTalker {
    ip: string;
    hostname?: string;
    bytes_in: number;
    bytes_out: number;
    total_bytes: number;
    flows: number;
    last_seen: string;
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

// === Backend Proxy APIs (Replacing Direct Rust Calls) ===
// [SECURITY] All traffic now routed via Backend for RBAC/Audit

/**
 * Get collector status from Rust engine (via Proxy)
 */
getCollectorStatus: async (): Promise<CollectorStatus> => {
    return apiFetch<CollectorStatus>('/rust-proxy/collectors/status');
},

    /**
     * Get cache statistics from Rust engine (via Proxy)
     */
    getCacheStats: async (): Promise<CacheStats> => {
        return apiFetch<CacheStats>('/rust-proxy/cache/stats');
    },

        /**
         * Get flow data from Rust engine (via Proxy)
         */
        getFlows: async (): Promise<FlowData> => {
            return apiFetch<FlowData>('/rust-proxy/flows');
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
                            period?: '1h' | '6h' | '24h' | '7d';
                        }): Promise<TopTalker[]> => {
                            const queryParams = new URLSearchParams();
                            if (params?.limit) queryParams.set('limit', String(params.limit));
                            if (params?.period) queryParams.set('period', params.period);
                            const query = queryParams.toString();
                            return apiFetch<TopTalker[]>(`/traffic/top-talkers${query ? `?${query}` : ''}`);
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

                                    /**
                                     * Format bytes to human readable
                                     */
                                    formatBytes: (bytes: number): string => {
                                        if (bytes === 0) return '0 B';
                                        const k = 1024;
                                        const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
                                        const i = Math.floor(Math.log(bytes) / Math.log(k));
                                        return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
                                    },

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

export default trafficService;
