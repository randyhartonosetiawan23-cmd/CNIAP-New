// ============================================================
// CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Align session count typing with the backend response used by the Session Center.
// REASON      : The UI discarded the backend today-session count and could not present scope-correct metrics.
// RISK        : Session KPI typing changes for all consumers of getSessionCounts.
// MITIGATION  : Revert this file; TypeScript validation covers the API contract.
// TESTING     : Focused Vitest and frontend type-check still required.
// APPROVAL    : Pending repository review.
// REF         : RADIUS-SESSION-RBAC-DATA-2026-09-19
// ============================================================

/**
 * [ENTERPRISE] RADIUS API Service - CNIAP
 *
 * Client for RADIUS user/group/profile management.
 * Types aligned with backend: app/domains/radius/schemas/radius_user.py
 * Endpoints aligned with backend: app/domains/radius/router.py
 */

// [2026-04-29] antigravity@cniap-project
// PERUBAHAN: Menambahkan endpoint getNasHealth dan sinkronisasi tipe NasHealthSummary
// ALASAN   : Memperbaiki error build di frontend akibat missing API export di monitoring widget
// DAMPAK   : radiusApi, useRadiusData, NasHealthWidget
// REF      : UI-FIX-2026-04-29
import { apiFetch } from "@/lib/api-client";
import type { 
    RadiusAttribute, 
    RadiusUser, 
    RadiusSession as ActiveSession,
    AccountingRecord,
    PostAuthLog,
    NasHealthResult,
    RadiusProfile,
    RadiusProfileCreate,
    RadiusProfileUpdate,
    BandwidthProfile,
    BandwidthProfileCreate,
    BandwidthProfileUpdate,
    NasFlowSummary,
    NasInterfaceDiscoveryResult,
    NasPortAnalyticsResponse,
    NasPortStatsResponse,
    Nas
} from "@/types";
import type { NasTelemetrySummary } from "@/components/features/radius/nas-inventory.types";


// ─── Re-exports ─────────────────────────────────────────────────────────────
export type { 
    RadiusAttribute, 
    RadiusUser, 
    ActiveSession, 
    AccountingRecord, 
    PostAuthLog,
    RadiusProfile,
    RadiusProfileCreate,
    RadiusProfileUpdate
};

export interface RadiusGroup {
    id: number;
    name: string;
    description?: string;
    reply_attributes: Record<string, string>;
    check_attributes: Record<string, string>;
}

export interface UsageSummary {
    username: string;
    full_name?: string;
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
    latency_ms?: number | null;
}

export interface UserDevice {
    mac: string;
    vendor: string;
    hostname?: string | null;
    os?: {
        family: string | null;
        flavor: string | null;
    };
    last_seen: string | null;
    session_count: number;
    device_type?: 'access_point' | 'iot' | 'phone' | 'tablet' | 'laptop' | 'pc' | 'printer' | 'camera' | 'unknown';
    is_randomized?: boolean;
    icon?: string;
}

export interface UserDomain {
    domain: string;
    hits: number;
    last_access: string | null;
}

export interface NasDnsForensics {
    top_domains: UserDomain[];
    recent_logs: {
        timestamp: string;
        client_ip: string;
        username?: string;
        domain: string;
        query_type: string;
    }[];
}

// ─── API Functions ───────────────────────────────────────────────────────────

/**
 * List Radius Users (backend accepts `q` for search, not `search`)
 */
export async function getRadiusUsers(params?: { q?: string; skip?: number; limit?: number; signal?: AbortSignal }) {
    const searchParams = new URLSearchParams();
    if (params?.q) searchParams.set("q", params.q);
    if (params?.skip) searchParams.set("skip", params.skip.toString());
    if (params?.limit) searchParams.set("limit", params.limit.toString());

    return apiFetch<RadiusUser[]>(`/radius/users?${searchParams}`, { signal: params?.signal });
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
    // [2026-05-19] engineer@sistem.id
    // CHANGE  : Added department field to payload interfaces
    // REASON  : Aligns frontend API contracts with backend RadiusUserMetadata table
    // IMPACT  : RADIUS provisioning and updates
    // REF     : none
    department?: string;
    comment?: string;
    groups?: string[];
    custom_attributes?: RadiusAttribute[];
    // [2026-05-18] engineer@sistem.id
    // CHANGE  : Aligned QoS and Quota overrides in Create payload
    // REASON  : User reported validation error and edit bugs. Complete API contract parity.
    // IMPACT  : RADIUS creation schema type definitions
    // REF     : none
    is_active?: boolean;
    bandwidth_limit_kbps?: number;
    upload_limit_kbps?: number;
    data_quota_mb?: number;
    time_quota_hours?: number;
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
    department?: string;
    comment?: string;
    groups?: string[];
    is_active?: boolean;
    custom_attributes?: RadiusAttribute[];
    // [2026-05-18] engineer@sistem.id
    // CHANGE  : Aligned QoS and Quota overrides in Update payload
    // REASON  : User reported validation error and edit bugs. Complete API contract parity.
    // IMPACT  : RADIUS update schema type definitions
    // REF     : none
    bandwidth_limit_kbps?: number;
    upload_limit_kbps?: number;
    data_quota_mb?: number;
    time_quota_hours?: number;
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

export async function getRadiusProfiles(params?: { skip?: number; limit?: number; signal?: AbortSignal }) {
    const searchParams = new URLSearchParams();
    if (params?.skip) searchParams.set("skip", params.skip.toString());
    if (params?.limit) searchParams.set("limit", params.limit.toString());
    return apiFetch<RadiusProfile[]>(`/radius/profiles?${searchParams}`, { signal: params?.signal });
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

// Sessions
/**
 * Shared session fetcher - Centralized in 2026 consolidation audit.
 */
export async function getActiveSessions(params?: {
    limit?: number;
    nas_ip?: string;
    username?: string;
    signal?: AbortSignal;
}) {
    const searchParams = new URLSearchParams();
    if (params?.limit) searchParams.set("limit", params.limit.toString());
    if (params?.nas_ip) searchParams.set("nas_ip", params.nas_ip);
    if (params?.username) searchParams.set("username", params.username);

    return apiFetch<ActiveSession[]>(`/radius/sessions/active?${searchParams}`, { signal: params?.signal });
}

/**
 * Unified count endpoint - Provides active session and user totals.
 */
export async function getSessionCounts(options?: { signal?: AbortSignal }) {
    return apiFetch<{
        active_sessions: number;
        today_sessions: number;
        unique_users_today: number;
    }>("/radius/sessions/count", { signal: options?.signal });
}

// Stats
/**
 * Dashboard stats - Fully optimized via AnalyticsService in Backend.
 */
export async function getRadiusStats() {
    return apiFetch<{
        total_users: number;
        active_sessions: number;
        today_bandwidth_bytes: number;
        today_bandwidth_mib: number;
    }>("/radius/stats");
}

export interface NetworkUsageTrend {
    time: string;
    upload: number;
    download: number;
    total: number;
    sessions: number;
    upload_mbps?: number;
    download_mbps?: number;
}

export interface FailedLogin {
    username: string;
    date: string;
    reason: string;
}

export async function getNetworkUsageTrends(params?: {
    granularity?: string;
    limit?: number;
    nas_ip?: string;
    username?: string;
    groupname?: string;
    start_date?: string;
    end_date?: string;
}) {
    const searchParams = new URLSearchParams();
    if (params?.granularity) searchParams.set("granularity", params.granularity);
    if (params?.limit) searchParams.set("limit", params.limit.toString());
    if (params?.nas_ip) searchParams.set("nas_ip", params.nas_ip);
    if (params?.username) searchParams.set("username", params.username);
    if (params?.groupname) searchParams.set("groupname", params.groupname);
    if (params?.start_date) searchParams.set("start_date", params.start_date);
    if (params?.end_date) searchParams.set("end_date", params.end_date);

    return apiFetch<NetworkUsageTrend[]>(`/radius/stats/network/trends?${searchParams}`);
}


/**
 * Get aggregated live NAS telemetry summary
 * Backend path: /radius/nas/telemetry/summary
 * 
 * [2026-05-18] engineer@sistem.id
 * CHANGE  : Added getNasTelemetrySummary API fetcher.
 * REASON  : Support high-performance centralized live telemetry aggregation.
 * IMPACT  : radius-api.ts, page.tsx
 * REF     : none
 */
export async function getNasTelemetrySummary() {
    return apiFetch<NasTelemetrySummary>("/radius/nas/telemetry/summary");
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

// [2026-05-21] Codex
// CHANGE  : Add NAS flow summary and Rust interface discovery API clients.
// REASON  : Frontend drilldowns call typed backend contracts, not Rust directly.
// IMPACT  : NAS detail analytics and interface discovery actions.
// REF     : NAS-RUST-FRONTEND-API
export async function getNasFlowSummary(nasId: number, hours: number = 24) {
    return apiFetch<NasFlowSummary>(`/radius/nas/${nasId}/flow-summary?hours=${hours}`);
}

export async function discoverNasInterfaces(nasId: number) {
    return apiFetch<NasInterfaceDiscoveryResult>(`/radius/nas/${nasId}/interfaces/discover`, {
        method: 'POST',
    });
}

// [2026-06-01] Codex
// CHANGE  : Add typed canonical NAS port stats client for the interface detail tab.
// REASON  : Frontend NAS interface tables should consume backend-owned port telemetry instead of relying only on live overlay fragments.
// IMPACT  : NAS detail interface tab and canonical backend/frontend contract usage.
// REF     : docs/architecture/inter_service_contracts.md
export async function getNasPortStats(nasId: number, hours: number = 1) {
    return apiFetch<NasPortStatsResponse>(`/radius/nas/${nasId}/ports/stats?hours=${hours}`);
}

// [2026-06-01] Codex
// CHANGE  : Add typed canonical NAS port analytics client for historical interface telemetry.
// REASON  : The NAS detail ledger must query backend-owned TimescaleDB interface history rather than legacy Zabbix reports.
// IMPACT  : NAS detail interface history and backend/frontend contract usage.
// REF     : docs/architecture/inter_service_contracts.md
export interface NasPortMonthlyStat {
    nas_id: number;
    interface_index: number;
    interface_name: string | null;
    year: number;
    month: number;
    total_bytes_in: number;
    total_bytes_out: number;
    avg_throughput_in_mbps: number;
    avg_throughput_out_mbps: number;
    peak_throughput_in_mbps: number;
    peak_throughput_out_mbps: number;
    avg_utilization_pct: number;
    peak_utilization_pct: number;
    sample_count: number;
    first_sample_at: string | null;
    last_sample_at: string | null;
    source: string;
    computed_at: string;
}

// [DATE: 2026-07-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add durable monthly NAS interface audit client.
// REASON  : Historical ledger must survive raw telemetry retention.
// IMPACT  : NAS detail audit ledger.
// REF     : NAS-INTERFACE-AUDIT-PERSISTENCE-2026-07-16
export async function getNasPortMonthlyStats(
    nasId: number,
    interfaceIndex: number,
    year?: number,
) {
    const params = year ? `?year=${encodeURIComponent(year)}` : '';
    return apiFetch<NasPortMonthlyStat[]>(
        `/radius/nas/${nasId}/ports/${interfaceIndex}/monthly-stats${params}`,
    );
}

export async function getNasPortAnalytics(
    nasId: number,
    interfaceIndex: number,
    interval: '5m' | '15m' | '1h' | '6h' | '1d' = '1d',
    window: '24 hours' | '7 days' | '30 days' | '365 days' = '365 days',
) {
    const params = new URLSearchParams({ interval, window });
    return apiFetch<NasPortAnalyticsResponse>(`/radius/nas/${nasId}/ports/${interfaceIndex}/analytics?${params.toString()}`);
}

/**
 * Get DNS Forensics for a specific NAS (Aggregated + Raw Logs)
 */
export async function getNasDnsForensics(nasIp: string, granularity = '1d') {
    return apiFetch<NasDnsForensics>(`/radius/nas/${encodeURIComponent(nasIp)}/dns-forensics?granularity=${granularity}`);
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
export async function getCoALogs(params?: { 
    username?: string; 
    year?: number; 
    month?: number; 
    limit?: number;
    signal?: AbortSignal;
}) {
    const searchParams = new URLSearchParams();
    if (params?.username) searchParams.set("username", params.username);
    if (params?.year) searchParams.set("year", params.year.toString());
    if (params?.month) searchParams.set("month", params.month.toString());
    if (params?.limit) searchParams.set("limit", params.limit.toString());

    return apiFetch<CoAAudit[]>(`/radius/sessions/coa-logs?${searchParams}`, { signal: params?.signal });
}

/**
 * Trigger manual stale session cleanup
 */
export async function reconcileStaleSessions(thresholdMinutes: number = 60) {
    return apiFetch<{ count: number }>(`/radius/quotas/reconcile-stale?threshold_minutes=${thresholdMinutes}`, {
        method: "POST",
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

/**
 * Get user device history (Smart Discovery)
 */
export async function getUserDevices(username: string) {
    return apiFetch<UserDevice[]>(`/radius/diagnostic/devices/${encodeURIComponent(username)}`);
}

/**
 * Get user domain access patterns (Forensics)
 */
export async function getUserDomains(username: string, granularity = '1d') {
    return apiFetch<UserDomain[]>(`/radius/diagnostic/domains/${encodeURIComponent(username)}?granularity=${granularity}`);
}

// ─── NAS Health ─────────────────────────────────────────────────────────────
export type { NasHealthResult };

export interface NasHealthSummary {
    total: number;
    online: number;
    offline: number;
    unknown: number;
    results: NasHealthResult[];
    checked_at: string;
}

/**
 * Get deep health status of all infrastructure dependencies
 * Backend: /health/deep
 */
export async function getDeepHealth() {
    return apiFetch<{
        overall: string;
        timestamp: string;
        dependencies: Record<string, {
            status: string;
            latency_ms?: number;
            error?: string;
            mode?: string;
        }>;
    }>("/health/deep");
}

/**
 * Get health status of all NAS devices
 * Backend: /radius/nas/health
 */
export async function getNasHealth() {
    return apiFetch<NasHealthSummary>("/radius/nas/health");
}

// ─── Accounting Records (radacct) ────────────────────────────────────────────

/**
 * List radacct accounting records with optional filters
 * Backend: /radius/accounting
 */
export async function getAccountingRecords(params?: {
    username?: string;
    nas_ip?: string;
    limit?: number;
    offset?: number;
    start_date?: string;
    end_date?: string;
    signal?: AbortSignal;
}) {
    const sp = new URLSearchParams();
    if (params?.username) sp.set("username", params.username);
    if (params?.nas_ip) sp.set("nas_ip", params.nas_ip);
    if (params?.limit) sp.set("limit", params.limit.toString());
    if (params?.offset) sp.set("offset", params.offset.toString());
    if (params?.start_date) sp.set("start_date", params.start_date);
    if (params?.end_date) sp.set("end_date", params.end_date);
    const response = await apiFetch<{ items: (AccountingRecord & { radacctid?: number })[]; total: number }>(`/radius/accounting?${sp}`, { signal: params?.signal });
    if (!Array.isArray(response?.items)) return response;
    // The backend radacct schema names its primary key radacctid; table consumers use id.
    return { ...response, items: response.items.map((record) => ({ ...record, id: record.radacctid ?? record.id })) };
}

// ─── Auth Logs (radpostauth) ─────────────────────────────────────────────────

/**
 * List radpostauth authentication logs
 * Backend: /radius/auth-logs
 */
export async function getAuthLogs(params?: {
    username?: string;
    nas_ip?: string;
    reply?: "accept" | "reject" | "challenge";
    limit?: number;
    offset?: number;
    start_date?: string;
    end_date?: string;
    signal?: AbortSignal;
}) {
    const sp = new URLSearchParams();
    if (params?.username) sp.set("username", params.username);
    if (params?.nas_ip) sp.set("nas_ip", params.nas_ip);
    if (params?.reply) sp.set("reply", { accept: 'Access-Accept', reject: 'Access-Reject', challenge: 'Access-Challenge' }[params.reply]);
    if (params?.limit) sp.set("limit", params.limit.toString());
    if (params?.offset) sp.set("offset", params.offset.toString());
    if (params?.start_date) sp.set("start_date", params.start_date);
    if (params?.end_date) sp.set("end_date", params.end_date);
    return apiFetch<{ items: PostAuthLog[]; total: number }>(`/radius/auth-logs?${sp}`, { signal: params?.signal });
}

// ─── Quota Management ────────────────────────────────────────────────────────

export interface UserQuotaUsage {
    daily_time_seconds: number;
    monthly_data_bytes: number;
    daily_data_bytes: number;
    monthly_time_seconds: number;
}

/**
 * Get quota usage for a specific user
 * Backend: /radius/quotas/{username}
 */
export async function getUserQuotaUsage(username: string): Promise<UserQuotaUsage> {
    return apiFetch<UserQuotaUsage>(`/radius/quotas/${encodeURIComponent(username)}`);
}

/**
 * Trigger manual quota enforcement for all users
 * Backend: POST /radius/quotas/enforce
 */
export async function enforceQuotas(): Promise<{ enforced: number; disconnected: number }> {
    return apiFetch<{ enforced: number; disconnected: number }>("/radius/quotas/enforce", {
        method: "POST",
    });
}

/**
 * Disconnect ALL active sessions for a user
 * Backend: POST /radius/sessions/disconnect-user/{username}
 */
export async function disconnectUserSessions(username: string): Promise<{
    disconnected: number;
    total_sessions: number;
    message: string;
}> {
    return apiFetch(`/radius/sessions/disconnect-user/${encodeURIComponent(username)}`, {
        method: "POST",
    });
}

/**
 * Get session history (closed sessions) for a user
 * Backend: /radius/accounting?username= (reuse accounting endpoint with filter)
 */
export async function getUserSessionHistory(username: string, limit = 20) {
    const sp = new URLSearchParams({ username, limit: limit.toString() });
    return apiFetch<{ items: AccountingRecord[]; total: number }>(`/radius/accounting?${sp}`);
}

// [2026-05-18] engineer@sistem.id
// CHANGE  : Rewrote getNasImportTemplate to use raw fetch with explicit Blob reconstruction.
// REASON  : apiFetch responseType='blob' path can lose MIME type through proxy/response-wrapper,
//           causing corrupt XLSX files that cannot be opened. Using ArrayBuffer + explicit
//           new Blob([buffer], { type: XLSX_MIME }) ensures binary integrity.
// IMPACT  : NAS import template download in NasImportModal.tsx
// REF     : none
export async function getNasImportTemplate(format: 'csv' | 'xlsx' = 'xlsx') {
    const { apiFetch } = await import('@/lib/api-client');
    
    // [2026-05-19] engineer@sistem.id
    // CHANGE  : Removed trailing slash from `/radius/nas/import/template?format=${format}`.
    // REASON  : Prevents 307 redirects (to internal http://backend:8000) when Next.js proxy matches and forwards unslashed path.
    // IMPACT  : NAS template download binary integrity.
    // REF     : none
    const rawBlob = await apiFetch<Blob>(`/radius/nas/import/template?format=${format}`, {
        responseType: 'blob'
    });

    // Use ArrayBuffer for maximum binary fidelity — avoids MIME stripping
    const buffer = await rawBlob.arrayBuffer();
    const mimeType = format === 'xlsx'
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'text/csv;charset=utf-8';
    const blob = new Blob([buffer], { type: mimeType });

    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nas_import_template.${format}`;
    document.body.appendChild(a);
    a.click();

    // [FIX] Delay revocation to prevent corruption in some browsers
    setTimeout(() => {
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
    }, 150);
}

/**
 * Bulk import NAS from file (CSV or XLSX)
 */
export async function importNasBulk(file: File, skipDuplicates = true) {
    const formData = new FormData();
    formData.append('file', file);
    
    // [2026-05-19] engineer@sistem.id
    // CHANGE  : Increased apiFetch timeout to 300,000ms (5 minutes) for bulk NAS imports.
    // REASON  : Prevent client-side gateway timeouts during large-scale imports.
    // IMPACT  : NAS Bulk Import action
    // REF     : none
    return apiFetch<{
        total_rows: number;
        created: number;
        skipped: number;
        failed: number;
        errors: Array<{ row: number; nasname: string; error: string }>;
    }>(`/radius/nas/import?skip_duplicates=${skipDuplicates}`, {
        method: 'POST',
        body: formData,
        // apiFetch handles FormData correctly if we don't set Content-Type
    }, 300000);
}

/**
 * Export all NAS to XLSX
 */
export async function exportNasXlsx() {
    const response = await apiFetch<Blob>('/radius/nas/export/xlsx', {
        responseType: 'blob'
    });
    const url = window.URL.createObjectURL(response);
    const a = document.createElement('a');
    a.href = url;
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 16);
    a.download = `nas_registry_export_${timestamp}.xlsx`;
    document.body.appendChild(a);
    a.click();

    // [FIX] Delay revocation to prevent corruption in some browsers
    setTimeout(() => {
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
    }, 100);
}
// ─── Bandwidth Profiles (QoS Templates) ──────────────────────────────────────
export type { BandwidthProfile, BandwidthProfileCreate, BandwidthProfileUpdate };

export async function getBandwidthProfiles(params?: { skip?: number; limit?: number; signal?: AbortSignal }) {
    const sp = new URLSearchParams();
    if (params?.skip) sp.set("skip", params.skip.toString());
    if (params?.limit) sp.set("limit", params.limit.toString());
    return apiFetch<BandwidthProfile[]>(`/radius/bandwidth-profiles?${sp}`, { signal: params?.signal });
}

export async function getBandwidthProfile(id: number) {
    return apiFetch<BandwidthProfile>(`/radius/bandwidth-profiles/${id}`);
}

export async function createBandwidthProfile(data: BandwidthProfileCreate) {
    return apiFetch<BandwidthProfile>("/radius/bandwidth-profiles", {
        method: "POST",
        body: JSON.stringify(data),
    });
}

export async function updateBandwidthProfile(id: number, data: BandwidthProfileUpdate) {
    return apiFetch<BandwidthProfile>(`/radius/bandwidth-profiles/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
    });
}


export async function deleteBandwidthProfile(id: number) {
    return apiFetch<{ status: string; message: string }>(`/radius/bandwidth-profiles/${id}`, {
        method: "DELETE",
    });
}


// [2026-05-18] engineer@sistem.id
// CHANGE  : Rewrote getUserImportTemplate to use raw fetch with explicit Blob reconstruction.
// REASON  : Same binary integrity issue as getNasImportTemplate — apiFetch Blob path loses MIME type,
//           resulting in XLSX files that cannot be opened by Excel/LibreOffice.
//           ArrayBuffer + explicit Blob construction preserves all bytes with correct MIME.
// IMPACT  : User import template download in UserImportModal.tsx
// REF     : none
export async function getUserImportTemplate(format: 'csv' | 'xlsx' = 'xlsx') {
    const { apiFetch } = await import('@/lib/api-client');

    // [2026-05-19] engineer@sistem.id
    // CHANGE  : Removed trailing slash from `/radius/users/import/template?format=${format}`.
    // REASON  : Prevents 307 redirects (to internal http://backend:8000) when Next.js proxy matches and forwards unslashed path.
    // IMPACT  : User template download binary integrity.
    // REF     : none
    const rawBlob = await apiFetch<Blob>(`/radius/users/import/template?format=${format}`, {
        responseType: 'blob'
    });

    // Use ArrayBuffer for maximum binary fidelity — avoids MIME stripping
    const buffer = await rawBlob.arrayBuffer();
    const mimeType = format === 'xlsx'
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'text/csv;charset=utf-8';
    const blob = new Blob([buffer], { type: mimeType });

    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `user_import_template.${format}`;
    document.body.appendChild(a);
    a.click();

    // [FIX] Delay revocation to prevent corruption in some browsers
    setTimeout(() => {
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
    }, 150);
}

export async function importUsersBulk(file: File, skipDuplicates = true) {
    const formData = new FormData();
    formData.append('file', file);
    
    // [2026-05-19] engineer@sistem.id
    // CHANGE  : Increased apiFetch timeout to 300,000ms (5 minutes) for bulk user imports.
    // REASON  : Prevent client-side gateway timeouts during large-scale imports of 1000+ users.
    // IMPACT  : User Bulk Import action
    // REF     : none
    return apiFetch<{
        total_rows: number;
        created: number;
        skipped: number;
        failed: number;
        errors: Array<{ row: number; username: string; error: string }>;
    }>(`/radius/users/import?skip_duplicates=${skipDuplicates}`, {
        method: 'POST',
        body: formData,
    }, 300000);
}

// [2026-07-05] engineer@sistem.id
// CHANGE  : Added exportRadiusUsersXlsx function to download the user list in Excel format from the backend.
// REASON  : User request to implement robust user export functionality connecting to backend export endpoint.
// IMPACT  : RADIUS Users export action.
// REF     : NOC-OPERATIONAL-REDSIGN
export async function exportRadiusUsersXlsx() {
    const response = await apiFetch<Blob>('/export/users?format=xlsx', {
        responseType: 'blob'
    });
    const url = window.URL.createObjectURL(response);
    const a = document.createElement('a');
    a.href = url;
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 16);
    a.download = `radius_users_export_${timestamp}.xlsx`;
    document.body.appendChild(a);
    a.click();

    setTimeout(() => {
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
    }, 150);
}


// [2026-07-07] randyhartonosetiawan23@mhs.politala.ac.id
// CHANGE  : Add CSV/JSON export function for monthly NAS interface analytics.
// REASON  : Operators need to download monthly usage data for billing and offline analysis.
// IMPACT  : Frontend radius-api client, NAS detail export button.
// REF     : NAS-INTERFACE-MONTHLY-EXPORT-2026-07-07
export async function exportNasPortAnalytics(
  nasId: number,
  interfaceIndex: number,
  format: 'csv' | 'json' = 'csv',
  window: string = '365 days',
): Promise<Blob> {
  const params = new URLSearchParams({ format, window });
  return apiFetch<Blob>(
    `/radius/nas/${nasId}/ports/${interfaceIndex}/analytics/export?${params.toString()}`,
    { responseType: 'blob' },
  );
}

// ─── Cursor-based NAS Inventory ────────────────────────────────────────────

/**
 * [2026-07-27] Cursor-based NAS inventory endpoint.
 * Replaces the legacy /radius/nas?limit=1000 fetch with keyset pagination.
 * Backend: GET /radius/nas/page?cursor=<id>&limit=20&query=<search>
 */

// [2026-08-21] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Widen next_cursor to number | string for composite keyset cursors.
// REASON  : Backend emits an opaque token for non-ID sorts while keeping the
//           legacy integer cursor for the default id sort.
// IMPACT  : NAS inventory pagination clients; cursors stay opaque pass-through values.
// REF     : NAS-PAGE-COMPOSITE-CURSOR-2026-08-21
export interface NasInventoryMeta {
    next_cursor: number | string | null;
    has_more: boolean;
    total: number;
    page_size: number;
    snapshot_at: string;
}

// [2026-08-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Align the cursor inventory item type with the canonical NAS response contract.
// REASON  : The backend /radius/nas/page endpoint returns the full NasRead projection, not the former reduced item shape.
// IMPACT  : NAS inventory client, page state, detail modal, and telemetry fields.
// REF     : NAS-CURSOR-INVENTORY-2026-08-20
export type NasInventoryItem = Nas;

export interface NasInventoryPage {
    items: NasInventoryItem[];
    meta: NasInventoryMeta;
}

export async function fetchNasInventory(params?: {
    // [2026-08-21] Opaque keyset cursor: legacy int for id-sort, composite token otherwise.
    cursor?: number | string | null;
    limit?: number;
    query?: string;
    sort?: 'id' | 'nasname' | 'shortname' | 'vendor';
    direction?: 'asc' | 'desc';
    // [2026-08-21] Server-side inventory filters (NAS-PAGE-SERVER-FILTERS).
    site_id?: number;
    rack_id?: number;
    is_enabled?: boolean;
    is_monitored?: boolean;
    capability?: 'icmp' | 'snmp' | 'flow' | 'dns' | 'radius';
    device_role?: 'core_nas' | 'access_point' | 'switch';
}, options?: { signal?: AbortSignal }): Promise<NasInventoryPage> {
    const searchParams = new URLSearchParams();
    if (params?.cursor) searchParams.set('cursor', String(params.cursor));
    if (params?.limit) searchParams.set('limit', String(params.limit));
    if (params?.query) searchParams.set('query', params.query);
    if (params?.sort) searchParams.set('sort', params.sort);
    if (params?.direction) searchParams.set('direction', params.direction);
    if (params?.site_id !== undefined) searchParams.set('site_id', String(params.site_id));
    if (params?.rack_id !== undefined) searchParams.set('rack_id', String(params.rack_id));
    if (params?.is_enabled !== undefined) searchParams.set('is_enabled', String(params.is_enabled));
    if (params?.is_monitored !== undefined) searchParams.set('is_monitored', String(params.is_monitored));
    if (params?.capability) searchParams.set('capability', params.capability);
    if (params?.device_role) searchParams.set('device_role', params.device_role);
    const qs = searchParams.toString();
    const endpoint = `/radius/nas/page${qs ? '?' + qs : ''}`;
    return options?.signal
        ? apiFetch<NasInventoryPage>(endpoint, { signal: options.signal })
        : apiFetch<NasInventoryPage>(endpoint);
}
