/**
 * [ENTERPRISE] RADIUS API Service - CNIAP
 *
 * Client for RADIUS user/group/profile management.
 * Types aligned with backend: app/domains/radius/schemas/radius_user.py
 * Endpoints aligned with backend: app/domains/radius/router.py
 */

import { apiFetch } from "@/lib/api-client";
import type { RadiusAttribute } from "@/types";

// ─── Types (aligned with backend RadiusUserRead) ─────────────────────────────

export type { RadiusAttribute };

export interface RadiusUser {
    id: number;
    username: string;
    full_name?: string;
    comment?: string;
    is_active: boolean;
    groups: string[];
    custom_attributes: RadiusAttribute[];
    created_at: string | null;
    created_by: string | null;
}

export interface RadiusGroup {
    id: number;
    name: string;
    description?: string;
    reply_attributes: Record<string, string>;
    check_attributes: Record<string, string>;
}

/** Backend: ActiveSession schema */
export interface ActiveSession {
    username: string;
    nas_ip_address: string | null;
    framed_ip_address: string | null;
    acct_session_id: string | null;
    acct_start_time: string | null;
    acct_input_octets: number;
    acct_output_octets: number;
    duration_seconds: number | null;
}

export interface UsageSummary {
    username: string;
    total_bytes_in: number;
    total_bytes_out: number;
    total_sessions: number;
    total_duration_seconds: number;
}

export interface CoAAudit {
    id: number;
    username: string;
    nas_ip: string;
    request_type: string;
    attributes: Record<string, unknown>;
    status: 'pending' | 'sent' | 'success' | 'failed' | 'timeout';
    error_message: string | null;
    request_id: string;
    created_at: string;
    updated_at: string | null;
    created_by: string | null;
    latency_ms?: number; // Note: Backend model might be missing this
}

// ─── API Functions ───────────────────────────────────────────────────────────

/**
 * List Radius Users (backend accepts `q` for search, not `search`)
 */
export async function getRadiusUsers(params?: { q?: string; skip?: number; limit?: number }) {
    const searchParams = new URLSearchParams();
    if (params?.q) searchParams.set("q", params.q);
    if (params?.skip) searchParams.set("skip", params.skip.toString());
    if (params?.limit) searchParams.set("limit", params.limit.toString());

    return apiFetch<RadiusUser[]>(`/radius/users?${searchParams}`);
}

/**
 * Get single Radius user by username (NOT id)
 * Backend path: /users/{username}
 */
export async function getRadiusUser(username: string) {
    return apiFetch<RadiusUser>(`/radius/users/${encodeURIComponent(username)}`);
}

export interface RadiusUserCreatePayload {
    username: string;
    password: string;
    full_name?: string;
    comment?: string;
    groups?: string[];
    custom_attributes?: RadiusAttribute[];
}

/**
 * Create Radius user
 * Backend returns { status: string; username: string }, NOT RadiusUser
 */
export async function createRadiusUser(data: RadiusUserCreatePayload) {
    return apiFetch<{ status: string; username: string }>("/radius/users", {
        method: "POST",
        body: JSON.stringify(data),
    });
}

export interface RadiusUserUpdatePayload {
    password?: string;
    full_name?: string;
    comment?: string;
    groups?: string[];
    is_active?: boolean;
    custom_attributes?: RadiusAttribute[];
}

/**
 * Update Radius user by username
 * Backend returns { status: string; username: string }
 */
export async function updateRadiusUser(username: string, data: RadiusUserUpdatePayload) {
    return apiFetch<{ status: string; username: string }>(
        `/radius/users/${encodeURIComponent(username)}`,
        {
            method: "PATCH",
            body: JSON.stringify(data),
        },
    );
}

/**
 * Delete Radius user by username
 * Backend returns { status: string; message: string }
 */
export async function deleteRadiusUser(username: string) {
    return apiFetch<{ status: string; message: string }>(
        `/radius/users/${encodeURIComponent(username)}`,
        { method: "DELETE" },
    );
}

// Profiles (FreeRADIUS Groups Management)
import type { RadiusProfile, RadiusProfileCreate, RadiusProfileUpdate } from "@/types";
export type { RadiusProfile, RadiusProfileCreate, RadiusProfileUpdate };

export async function getRadiusProfiles(params?: { skip?: number; limit?: number }) {
    const searchParams = new URLSearchParams();
    if (params?.skip) searchParams.set("skip", params.skip.toString());
    if (params?.limit) searchParams.set("limit", params.limit.toString());
    return apiFetch<RadiusProfile[]>(`/radius/profiles?${searchParams}`);
}

export async function getRadiusProfile(id: number) {
    return apiFetch<RadiusProfile>(`/radius/profiles/${id}`);
}

export async function createRadiusProfile(data: RadiusProfileCreate) {
    return apiFetch<RadiusProfile>("/radius/profiles", {
        method: "POST",
        body: JSON.stringify(data),
    });
}

export async function updateRadiusProfile(id: number, data: RadiusProfileUpdate) {
    return apiFetch<RadiusProfile>(`/radius/profiles/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
    });
}

export async function deleteRadiusProfile(id: number) {
    return apiFetch<{ status: string; message: string }>(`/radius/profiles/${id}`, {
        method: "DELETE",
    });
}

// Sessions (backend path: /sessions/active NOT /coa)
export async function getActiveSessions(params?: {
    limit?: number;
    nas_ip?: string;
    username?: string;
}) {
    const searchParams = new URLSearchParams();
    if (params?.limit) searchParams.set("limit", params.limit.toString());
    if (params?.nas_ip) searchParams.set("nas_ip", params.nas_ip);
    if (params?.username) searchParams.set("username", params.username);

    return apiFetch<ActiveSession[]>(`/radius/sessions/active?${searchParams}`);
}

export async function getSessionCounts() {
    return apiFetch<Record<string, number>>("/radius/sessions/count");
}

// Usage Stats
export interface NetworkUsageTrend {
    time: string;
    upload: number;
    download: number;
    total: number;
    sessions: number;
}

export interface FailedLogin {
    username: string;
    date: string;
    reason: string;
}

export async function getRadiusStats() {
    return apiFetch<{
        total_users: number;
        active_sessions: number;
        today_bandwidth_bytes: number;
        today_bandwidth_mib: number;
    }>("/radius/stats");
}

export async function getNetworkUsageTrends(params?: { 
    granularity?: string; 
    limit?: number;
    nas_ip?: string;
    groupname?: string;
}) {
    const sp = new URLSearchParams();
    if (params?.granularity) sp.set("granularity", params.granularity);
    if (params?.limit) sp.set("limit", params.limit.toString());
    if (params?.nas_ip) sp.set("nas_ip", params.nas_ip);
    if (params?.groupname) sp.set("groupname", params.groupname);
    
    return apiFetch<NetworkUsageTrend[]>(`/radius/stats/usage?${sp}`);
}

export interface TopConsumer {
    identity: string;
    total_bytes: number;
    total_mib: number;
    sessions: number;
}

export async function getTopConsumers(params?: {
    category?: "user" | "nas" | "group";
    limit?: number;
    days?: number;
}) {
    const sp = new URLSearchParams();
    if (params?.category) sp.set("category", params.category);
    if (params?.limit) sp.set("limit", params.limit.toString());
    if (params?.days) sp.set("days", params.days.toString());
    
    return apiFetch<TopConsumer[]>(`/radius/stats/top-consumers?${sp}`);
}

export interface DetailedNasAnalytics {
    nas_id: number;
    nasname: string;
    shortname: string | null;
    unique_users: number;
    total_sessions: number;
    total_bytes: number;
    health: NasHealthResult;
}

export async function getNasAnalytics(nasId: number) {
    return apiFetch<DetailedNasAnalytics>(`/radius/nas/${nasId}/analytics`);
}

export interface DetailedProfileAnalytics {
    profile_name: string;
    active_users: number;
    total_sessions: number;
    total_bytes: number;
}

export async function getProfileAnalytics(name: string) {
    return apiFetch<DetailedProfileAnalytics>(`/radius/profiles/${encodeURIComponent(name)}/analytics`);
}

export async function getFailedLogins(limit: number = 50) {
    return apiFetch<FailedLogin[]>(`/radius/stats/failed-logins?limit=${limit}`);
}

export async function getUserDistribution() {
    return apiFetch<{ name: string; users: number }[]>("/radius/users/stats/distribution");
}

/**
 * Bulk create Radius users
 */
export async function bulkCreateRadiusUsers(data: { users: RadiusUserCreatePayload[]; common_groups?: string[] }) {
    return apiFetch<{ created: string[]; failed: Array<{ username: string; reason: string }>; total_processed: number }>(
        "/radius/users/bulk",
        {
            method: "POST",
            body: JSON.stringify(data),
        }
    );
}

// ─── CoA (Change of Authorization) – via /sessions/* endpoints ───────────────

export interface SessionDisconnectRequest {
    nas_ip: string;
    nas_secret?: string;
    username?: string;
    session_id?: string;
}

export interface ChangeBandwidthRequest {
    username: string;
    nas_ip: string;
    max_down_kbps: number;
    max_up_kbps: number;
    vendor?: string;
}

/**
 * Send CoA to change user bandwidth limit in real-time
 * Backend path: /sessions/bandwidth (NOT /coa/bandwidth)
 */
export async function changeBandwidth(
    request: ChangeBandwidthRequest,
): Promise<{ status: string; message: string }> {
    return apiFetch<{ status: string; message: string }>("/radius/sessions/bandwidth", {
        method: "POST",
        body: JSON.stringify(request),
    });
}

/**
 * Send disconnect request for a session (PoD - Packet of Disconnect)
 * Backend path: /sessions/disconnect (NOT /coa/disconnect)
 */
export async function disconnectSession(
    request: SessionDisconnectRequest,
): Promise<{ status: string; message: string }> {
    return apiFetch<{ status: string; message: string }>("/radius/sessions/disconnect", {
        method: "POST",
        body: JSON.stringify(request),
    });
}

/**
 * Get CoA Audit Logs for monitoring and troubleshooting
 */
export async function getCoALogs(params?: { username?: string; limit?: number }) {
    const searchParams = new URLSearchParams();
    if (params?.username) searchParams.set("username", params.username);
    if (params?.limit) searchParams.set("limit", params.limit.toString());
    
    return apiFetch<CoAAudit[]>(`/radius/sessions/coa-logs?${searchParams}`);
}

/**
 * Trigger manual stale session cleanup
 */
export async function reconcileStaleSessions(thresholdMinutes: number = 60) {
    return apiFetch<{ message: string; data: { count: number } }>("/radius/quotas/reconcile-stale", {
        method: "POST",
        body: JSON.stringify({ threshold_minutes: thresholdMinutes }),
    });
}

/**
 * Get CoA Performance Metrics (Success Rate, Latency)
 */
export async function getCoAMetrics(hours: number = 24) {
    return apiFetch<{
        total: number;
        success_rate: number;
        avg_latency_ms: number;
        failure_count: number;
        period_hours: number;
    }>(`/radius/sessions/coa-metrics?hours=${hours}`);
}

/**
 * Get user usage summary
 * Backend: /users/{username}/usage
 */
export async function getUserUsage(username: string): Promise<UsageSummary> {
    return apiFetch<UsageSummary>(`/radius/users/${encodeURIComponent(username)}/usage`);
}

// ─── NAS Health ─────────────────────────────────────────────────────────────

export interface NasHealthResult {
    nas_id: number;
    nasname: string;
    shortname: string | null;
    status: 'online' | 'offline' | 'unknown';
    latency_ms: number | null;
    last_check: string;
    error: string | null;
}

export interface NasHealthSummary {
    total: number;
    online: number;
    offline: number;
    unknown: number;
    results: NasHealthResult[];
    checked_at: string;
}

/**
 * Get health status of all NAS devices
 * Backend: /nas/health
 */
export async function getNasHealth() {
    return apiFetch<NasHealthSummary>("/radius/nas/health");
}
