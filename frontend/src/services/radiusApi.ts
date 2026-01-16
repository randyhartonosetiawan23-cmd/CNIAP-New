/**
 * [ENTERPRISE] RADIUS API Service - CNIAP
 * 
 * Client for RADIUS user/group/profile management.
 */

import { apiFetch } from "@/utils/api";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface RadiusUser {
    id: number;
    username: string;
    group_name?: string;
    is_active: boolean;
    created_at: string;
}

export interface RadiusGroup {
    id: number;
    name: string;
    description?: string;
    reply_attributes: Record<string, string>;
    check_attributes: Record<string, string>;
}

export interface RadiusSession {
    id: number;
    username: string;
    nas_ip_address: string;
    framed_ip_address?: string;
    session_time: number;
    input_octets: number;
    output_octets: number;
    start_time: string;
    stop_time?: string;
}

// ─── API Functions ───────────────────────────────────────────────────────────

export async function getRadiusUsers(params?: { search?: string; limit?: number }) {
    const searchParams = new URLSearchParams();
    if (params?.search) searchParams.set("search", params.search);
    if (params?.limit) searchParams.set("limit", params.limit.toString());

    return apiFetch<RadiusUser[]>(`/radius/users?${searchParams}`);
}

export async function getRadiusUser(id: number) {
    return apiFetch<RadiusUser>(`/radius/users/${id}`);
}

export async function createRadiusUser(data: Partial<RadiusUser> & { password: string }) {
    return apiFetch<RadiusUser>("/radius/users", {
        method: "POST",
        body: JSON.stringify(data),
    });
}

export async function updateRadiusUser(id: number, data: Partial<RadiusUser>) {
    return apiFetch<RadiusUser>(`/radius/users/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
    });
}

export async function deleteRadiusUser(id: number) {
    return apiFetch(`/radius/users/${id}`, { method: "DELETE" });
}

// Groups
export async function getRadiusGroups() {
    return apiFetch<RadiusGroup[]>("/radius/groups");
}

export async function getRadiusGroup(id: number) {
    return apiFetch<RadiusGroup>(`/radius/groups/${id}`);
}

// Sessions
export async function getActiveSessions(params?: { limit?: number }) {
    const searchParams = new URLSearchParams();
    if (params?.limit) searchParams.set("limit", params.limit.toString());

    return apiFetch<RadiusSession[]>(`/radius/sessions/active?${searchParams}`);
}

export async function disconnectSession(sessionId: string) {
    return apiFetch(`/radius/coa/disconnect`, {
        method: "POST",
        body: JSON.stringify({ session_id: sessionId }),
    });
}

// Usage Stats
export async function getRadiusStats() {
    return apiFetch<{
        total_users: number;
        active_sessions: number;
        total_bandwidth_today: number;
    }>("/radius/stats");
}

// ─── CoA (Change of Authorization) ───────────────────────────────────────────

export interface CoABandwidthRequest {
    username: string;
    nas_ip?: string;
    max_down_kbps: number;
    max_up_kbps: number;
}

export interface CoAVlanRequest {
    username: string;
    nas_ip?: string;
    vlan_id: number;
}

export interface CoAResponse {
    success: boolean;
    message: string;
    nas_ip?: string;
    request_id?: string;
}

/**
 * Send CoA to change user bandwidth limit in real-time
 * @param request - Bandwidth change parameters
 */
export async function changeBandwidth(request: CoABandwidthRequest): Promise<CoAResponse> {
    return apiFetch<CoAResponse>("/radius/coa/bandwidth", {
        method: "POST",
        body: JSON.stringify(request),
    });
}

/**
 * Send CoA to change user VLAN in real-time
 * @param request - VLAN change parameters
 */
export async function changeVlan(request: CoAVlanRequest): Promise<CoAResponse> {
    return apiFetch<CoAResponse>("/radius/coa/vlan", {
        method: "POST",
        body: JSON.stringify(request),
    });
}

/**
 * Send disconnect request for a user (PoD - Packet of Disconnect)
 * @param username - Target username
 * @param nasIp - Optional NAS IP (auto-detected if not provided)
 */
export async function disconnectUser(username: string, nasIp?: string): Promise<CoAResponse> {
    return apiFetch<CoAResponse>("/radius/coa/disconnect", {
        method: "POST",
        body: JSON.stringify({ username, nas_ip: nasIp }),
    });
}
