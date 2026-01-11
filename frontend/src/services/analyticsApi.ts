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
    }
};

export default analyticsApi;
