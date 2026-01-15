/**
 * Analytics API Service - Campus NMS Frontend
 *
 * Connects to:
 * - Backend /api/v1/analytics/* endpoints (FastAPI)
 * - Hierarchy Drill-Down APIs
 */

import { apiFetch } from "@/utils/api";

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
     * Get hourly statistics for the last N hours
     */
    getHourlyStats: async (hours: number = 24): Promise<HourlyStat[]> => {
        return apiFetch<HourlyStat[]>(`/analytics/aggregation/hourly?hours=${hours}`);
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

    // === Utility Functions ===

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
     * Format bandwidth (bytes/sec) to human readable
     */
    formatBandwidth: (bytesPerSec: number): string => {
        if (bytesPerSec === 0) return '0 bps';
        const k = 1024;
        const sizes = ['bps', 'Kbps', 'Mbps', 'Gbps'];
        const i = Math.floor(Math.log(bytesPerSec * 8) / Math.log(k));
        return `${parseFloat(((bytesPerSec * 8) / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
    },

    /**
     * Format session duration
     */
    formatDuration: (seconds: number): string => {
        if (seconds < 60) return `${seconds}s`;
        if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
        const hours = Math.floor(seconds / 3600);
        const mins = Math.floor((seconds % 3600) / 60);
        return `${hours}h ${mins}m`;
    },
};

export default analyticsApi;
