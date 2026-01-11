/**
 * Grafana API Service - CNIAP Frontend
 * Purpose: TypeScript client for Grafana dashboard integration
 * 
 * Endpoints:
 * - GET /grafana/health - Check Grafana status
 * - GET /grafana/dashboards - List available dashboards
 * - GET /grafana/embed - Get embeddable dashboard URL
 * - POST /grafana/annotations - Create dashboard annotations
 */

import { apiFetch } from '@/utils/api';

// =============================================================================
// TYPES
// =============================================================================

export interface GrafanaHealth {
    status: 'healthy' | 'unhealthy' | 'unreachable';
    version?: string;
    database?: string;
    error?: string;
}

export interface GrafanaDashboard {
    uid: string;
    title: string;
    url?: string;
    folder_title?: string;
    tags: string[];
}

export interface GrafanaEmbedUrl {
    url: string;
    dashboard_uid: string;
    kiosk_mode: boolean;
}

export interface AnnotationCreate {
    text: string;
    tags?: string[];
    dashboard_uid?: string;
    panel_id?: number;
}

export interface AnnotationResponse {
    id?: number;
    message: string;
    success: boolean;
}

export interface GrafanaDataSource {
    uid: string;
    name: string;
    type: string;
    database?: string;
}

// =============================================================================
// API FUNCTIONS
// =============================================================================

/**
 * Check Grafana API health and connectivity
 */
export async function checkGrafanaHealth(): Promise<GrafanaHealth> {
    return apiFetch<GrafanaHealth>('/grafana/health');
}

/**
 * List available Grafana dashboards
 * @param folderId - Optional folder ID to filter by
 */
export async function getDashboards(folderId?: number): Promise<GrafanaDashboard[]> {
    const params = folderId ? `?folder_id=${folderId}` : '';
    return apiFetch<GrafanaDashboard[]>(`/grafana/dashboards${params}`);
}

/**
 * Get dashboard details by UID
 * @param uid - Dashboard UID
 */
export async function getDashboard(uid: string): Promise<Record<string, unknown>> {
    return apiFetch<Record<string, unknown>>(`/grafana/dashboards/${uid}`);
}

/**
 * Get embeddable dashboard URL for iframe
 * @param options - Embed options
 */
export async function getEmbedUrl(options?: {
    dashboard_uid?: string;
    panel_id?: number;
    from_ts?: number;
    to_ts?: number;
}): Promise<GrafanaEmbedUrl> {
    const params = new URLSearchParams();
    if (options?.dashboard_uid) params.append('dashboard_uid', options.dashboard_uid);
    if (options?.panel_id) params.append('panel_id', options.panel_id.toString());
    if (options?.from_ts) params.append('from_ts', options.from_ts.toString());
    if (options?.to_ts) params.append('to_ts', options.to_ts.toString());

    const query = params.toString() ? `?${params.toString()}` : '';
    return apiFetch<GrafanaEmbedUrl>(`/grafana/embed${query}`);
}

/**
 * Create annotation on Grafana dashboard
 * @param data - Annotation data
 */
export async function createAnnotation(data: AnnotationCreate): Promise<AnnotationResponse> {
    return apiFetch<AnnotationResponse>('/grafana/annotations', {
        method: 'POST',
        body: JSON.stringify(data),
    });
}

/**
 * List configured data sources
 */
export async function getDataSources(): Promise<GrafanaDataSource[]> {
    return apiFetch<GrafanaDataSource[]>('/grafana/datasources');
}

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

/**
 * Generate time range parameters for queries
 * @param hours - Number of hours to look back
 */
export function getTimeRange(hours: number = 24): { from_ts: number; to_ts: number } {
    const now = Date.now();
    return {
        from_ts: now - hours * 60 * 60 * 1000,
        to_ts: now,
    };
}

/**
 * Check if Grafana integration is available
 */
export async function isGrafanaAvailable(): Promise<boolean> {
    try {
        const health = await checkGrafanaHealth();
        return health.status === 'healthy';
    } catch {
        return false;
    }
}
