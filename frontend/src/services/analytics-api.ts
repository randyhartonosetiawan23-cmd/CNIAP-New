/**
 * Analytics API Service - CNIAP Enterprise Frontend
 *
 * Connects to:
 * - Backend /api/v1/analytics/* endpoints (FastAPI)
 * - Hierarchy Drill-Down APIs
 */

import { apiFetch } from "@/lib/api-client";
import { formatBytes, formatBandwidth, formatDuration } from "@/utils/format";

// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add optional caller cancellation to executive-summary requests.
// REASON  : Dashboard KPI queries must cancel obsolete analytics requests during unmount or refetch.
// IMPACT  : Frontend analytics-service transport options; response payloads and endpoint contracts are unchanged.
// REF     : UI-AUDIT-ANALYTICS-LIFECYCLE-2026-09-16

// ============================================================================
// Types
// ============================================================================

export interface SiteHierarchy {
    site: {
        id: number;
        name: string;
        code: string;
        category: string;
        total_bytes: number;
        session_count: number;
    };
    floors: FloorSummary[];
    data_source: 'real' | 'empty';
}

export interface FloorSummary {
    floor_number: number;
    room_count: number;
    session_count: number;
    upload_bytes: number;
    download_bytes: number;
    total_bytes: number;
    unique_users: number;
}

export interface HourlyStat {
    period_start: string;
    period_end: string;
    session_count: number;
    unique_users: number;
    total_bandwidth: number;
    top_talkers: TopTalker[];
}


export interface TopTalker {
    rank: number;
    username: string;
    total_bytes: number;
}

export interface DailySummary {
    date: string;
    total_sessions: number;
    unique_users: number;
    total_bandwidth_bytes: number;
    avg_session_time_seconds: number;
    peak_hour: number | null;
    peak_sessions: number;
}

export interface BandwidthByUser {
    username: string;
    input_bytes: number;
    output_bytes: number;
    total_bytes: number;
}

export interface ExecutiveSummary {
    generated_at: string;
    health_score: number;
    health_grade: string;
    infrastructure: {
        total_hosts: number;
        online_hosts: number;
        offline_hosts: number;
        managed_sites: number;
        managed_devices: number;
    };
    security: {
        critical_alerts: number;
        compliance_score: number;
        active_threats: number;
    };
    traffic: {
        avg_throughput: string;
        peak_throughput: string;
        trend: 'up' | 'down' | 'stable';
    };
}

export interface AnalyticsRequestOptions {
    signal?: AbortSignal;
}

// ============================================================================
// API Service
// ============================================================================

export const analyticsApi = {

    /**
     * Get Site Hierarchy (Level 1 Drill-Down)
     */
    getSiteHierarchy: async (siteId: number): Promise<SiteHierarchy> => {
        return apiFetch<SiteHierarchy>(`/analytics/hierarchy/site/${siteId}`);
    },

    /**
     * Get Floor Usage (Level 2 Drill-Down)
     */
    getFloorUsage: async (siteId: number, floorNumber: number): Promise<unknown> => {
        return apiFetch<unknown>(`/analytics/hierarchy/floor/${siteId}/${floorNumber}`);
    },

    /**
     * Get Room Usage (Level 3 Drill-Down)
     */
    getRoomUsage: async (roomId: number): Promise<unknown> => {
        return apiFetch<unknown>(`/analytics/hierarchy/room/${roomId}`);
    },

    // === Analytics Aggregation ===

    /**
     * Get hourly statistics for the last N hours or a specific range.
     */
    getHourlyStats: async (hours: number = 24, start_time?: string, end_time?: string): Promise<HourlyStat[]> => {
        const queryParams = new URLSearchParams();
        if (start_time) queryParams.set('start_time', start_time);
        if (end_time) queryParams.set('end_time', end_time);
        if (!start_time) queryParams.set('hours', String(hours));
        
        const query = queryParams.toString();
        return apiFetch<HourlyStat[]>(`/analytics/aggregation/hourly${query ? `?${query}` : ''}`);
    },

    /**
     * Get daily summary for a specific date or today
     */
    getDailySummary: async (date?: string): Promise<DailySummary> => {
        const query = date ? `?target_date=${date}` : '';
        return apiFetch<DailySummary>(`/analytics/aggregation/daily${query}`);
    },

    /**
     * Get top talkers for a time period
     */
    getTopTalkers: async (params: {
        start_time?: string;
        end_time?: string;
        limit?: number;
    }): Promise<TopTalker[]> => {
        const queryParams = new URLSearchParams();
        if (params.start_time) queryParams.set('start_time', params.start_time);
        if (params.end_time) queryParams.set('end_time', params.end_time);
        if (params.limit) queryParams.set('limit', String(params.limit));
        const query = queryParams.toString();
        return apiFetch<TopTalker[]>(`/analytics/aggregation/top-talkers${query ? `?${query}` : ''}`);
    },

    /**
     * Get bandwidth usage by user
     */
    getBandwidthByUser: async (params: {
        start_time: string;
        end_time: string;
    }): Promise<BandwidthByUser[]> => {
        const queryParams = new URLSearchParams();
        queryParams.set('start_time', params.start_time);
        queryParams.set('end_time', params.end_time);
        return apiFetch<BandwidthByUser[]>(`/analytics/aggregation/bandwidth-by-user?${queryParams.toString()}`);
    },

    /**
     * Get Executive Summary for Dashboard
     */
    getExecutiveSummary: async (options: AnalyticsRequestOptions = {}): Promise<ExecutiveSummary> => {
        return apiFetch<ExecutiveSummary>('/analytics/executive/summary', options);
    },

    // === Utility Export (for backward compatibility if needed) ===
    formatBytes,
    formatBandwidth,
    formatDuration,
};

export default analyticsApi;
