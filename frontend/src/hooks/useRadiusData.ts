// [2026-04-29] antigravity@cniap-project
// PERUBAHAN: Sinkronisasi pemanggilan getNasHealth
// ALASAN   : Memperbaiki referensi ke service layer yang sebelumnya hilang
// DAMPAK   : Dashboard Monitoring Laye
// REF      : UI-FIX-2026-04-29
import { useQuery } from '@tanstack/react-query';
import { 
    getUserDistribution, 
    getRadiusStats, 
    getNetworkUsageTrends, 
    getFailedLogins,
    getNasHealth,
    getCoAMetrics,
    getTopConsumers,
    getNasAnalytics,
    getNasFlowSummary,
    getNasPortAnalytics,
    getNasPortMonthlyStats,
    getNasPortStats,
    getProfileAnalytics
} from '@/services/radius-api';

export function useRadiusStats() {
    return useQuery({
        queryKey: ['radius', 'stats'],
        queryFn: getRadiusStats,
        refetchInterval: 30000, // 30s
    });
}

export function useNetworkUsageTrends(params?: { 
    granularity?: string; 
    limit?: number;
    nas_ip?: string;
    username?: string;
    groupname?: string;
    start_date?: string;
    end_date?: string;
}) {
    return useQuery({
        queryKey: ['radius', 'usage-trends', params],
        queryFn: () => getNetworkUsageTrends(params),
        refetchInterval: 60000, // 1 min (Optimized for real-time observability)
    });
}

export function useFailedLogins(limit: number = 10) {
    return useQuery({
        queryKey: ['radius', 'failed-logins', limit],
        queryFn: () => getFailedLogins(limit),
        refetchInterval: 60000, // 1 min
    });
}

export function useUserDistribution() {
    return useQuery({
        queryKey: ['radius', 'distribution'],
        queryFn: getUserDistribution,
        refetchInterval: 60000,
    });
}

export function useNasHealth() {
    return useQuery({
        queryKey: ['radius', 'nas-health'],
        queryFn: getNasHealth,
        refetchInterval: 30000, // 30s
        retry: 3,
        staleTime: 10000,
    });
}

// ============================================================
// CHANGE  : Allow NAS detail consumers to defer CoA analytics until the Analytics tab is active.
// REASON  : The modal previously refreshed CoA metrics while operators viewed unrelated NAS tabs.
// IMPACT  : CoA metrics query scheduling; existing callers retain the enabled default.
// REF     : NAS-TELEMETRY-QUERY-GATING-2026-09-02
// ============================================================
export function useCoAMetrics(hours: number = 24, enabled: boolean = true) {
    return useQuery({
        queryKey: ['radius', 'coa-metrics', hours],
        queryFn: () => getCoAMetrics(hours),
        enabled,
        refetchInterval: 60000,
    });
}

export function useTopConsumers(params?: {
    category?: "user" | "nas" | "group";
    limit?: number;
    days?: number;
}) {
    return useQuery({
        queryKey: ['radius', 'top-consumers', params],
        queryFn: () => getTopConsumers(params),
        refetchInterval: 300000,
    });
}

// [2026-05-26] Codex
// CHANGE  : Allow NAS detail refresh controls to tune analytics query cadence.
// REASON  : The modal refresh mode must affect real queries instead of only local UI state.
// IMPACT  : NasDetailModal polling behavior and backend analytics load.
// REF     : NAS-RUST-SNMP-STABILITY
// ============================================================
// CHANGE  : Gate NAS detail telemetry queries by the visible tab.
// REASON  : Hidden NAS tabs were issuing expensive analytics, flow, and SNMP-backed requests on modal open.
// IMPACT  : Frontend query scheduling and backend/Rust telemetry load; API contracts remain unchanged.
// REF     : NAS-TELEMETRY-QUERY-GATING-2026-09-02
// ============================================================
export function useNasAnalytics(nasId: number, refetchInterval: number = 60000, enabled: boolean = true) {
    return useQuery({
        queryKey: ['radius', 'nas-analytics', nasId],
        queryFn: () => getNasAnalytics(nasId),
        enabled: enabled && !!nasId,
        refetchInterval,
    });
}

// [2026-05-21] Codex
// CHANGE  : Add cached NAS flow summary hook for analytics drilldown.
// REASON  : NAS detail should fetch aggregate flow intelligence on demand.
// IMPACT  : NAS detail query cadence and backend flow summary load.
// REF     : NAS-RUST-FLOW-SUMMARY
export function useNasFlowSummary(nasId: number, hours: number = 24, refetchInterval: number = 60000, enabled: boolean = true) {
    return useQuery({
        queryKey: ['radius', 'nas-flow-summary', nasId, hours],
        queryFn: () => getNasFlowSummary(nasId, hours),
        enabled: enabled && !!nasId,
        refetchInterval,
    });
}

// [2026-06-01] Codex
// CHANGE  : Add canonical NAS port stats hook for the interface detail tab.
// REASON  : Interface telemetry needs its own backend query path and refresh cadence separate from flow and auth analytics.
// IMPACT  : NAS detail interface tab query behavior.
// REF     : docs/architecture/inter_service_contracts.md
export function useNasPortStats(nasId: number, hours: number = 1, refetchInterval: number = 60000, enabled: boolean = true) {
    return useQuery({
        queryKey: ['radius', 'nas-port-stats', nasId, hours],
        queryFn: () => getNasPortStats(nasId, hours),
        enabled: enabled && !!nasId,
        refetchInterval,
    });
}

// [2026-06-01] Codex
// CHANGE  : Add canonical NAS port history hook for the interface ledger.
// REASON  : Historical interface telemetry should be fetched from backend-owned TimescaleDB analytics with explicit refresh control.
// IMPACT  : NAS detail historical ledger query behavior.
// REF     : docs/architecture/inter_service_contracts.md
export function useNasPortAnalytics(
    nasId: number,
    interfaceIndex: number,
    interval: '5m' | '15m' | '1h' | '6h' | '1d' = '1d',
    window: '24 hours' | '7 days' | '30 days' | '365 days' = '365 days',
    refetchInterval: number = 60000,
    enabled: boolean = true,
) {
    return useQuery({
        queryKey: ['radius', 'nas-port-analytics', nasId, interfaceIndex, interval, window],
        queryFn: () => getNasPortAnalytics(nasId, interfaceIndex, interval, window),
        // [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]: interface index zero is valid SNMP ifIndex. REF: NAS-FRONTEND-STABILITY-AUDIT-2026-08-22
        enabled: enabled && !!nasId && Number.isFinite(interfaceIndex) && interfaceIndex >= 0,
        refetchInterval,
    });
}

// [DATE: 2026-07-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Query persisted monthly NAS interface audit buckets for the ledger.
// REASON  : Monthly usage must survive raw telemetry retention.
// IMPACT  : NAS detail audit history.
// REF     : NAS-INTERFACE-AUDIT-PERSISTENCE-2026-07-16
export function useNasPortMonthlyStats(
    nasId: number,
    interfaceIndex: number,
    year?: number,
    enabled: boolean = true,
) {
    return useQuery({
        queryKey: ['radius', 'nas-port-monthly-stats', nasId, interfaceIndex, year],
        queryFn: () => getNasPortMonthlyStats(nasId, interfaceIndex, year),
        // [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]: interface index zero is valid SNMP ifIndex. REF: NAS-FRONTEND-STABILITY-AUDIT-2026-08-22
        enabled: enabled && !!nasId && Number.isFinite(interfaceIndex) && interfaceIndex >= 0,
        refetchInterval: 300000,
    });
}

export function useProfileAnalytics(name: string) {
    return useQuery({
        queryKey: ['radius', 'profile-analytics', name],
        queryFn: () => getProfileAnalytics(name),
        enabled: !!name,
        refetchInterval: 60000,
    });
}

export function useRadiusUser(username: string) {
    return useQuery({
        queryKey: ['radius', 'user', username],
        queryFn: () => import('@/services/radius-api').then(m => m.getRadiusUser(username)),
        enabled: !!username,
    });
}

export function useActiveSessions(params: { username?: string; nas_ip?: string }) {
    return useQuery({
        queryKey: ['radius', 'active-sessions', params],
        queryFn: () => import('@/services/radius-api').then(m => m.getActiveSessions(params)),
        refetchInterval: 15000,
    });
}

export function useUserUsage(username: string) {
    return useQuery({
        queryKey: ['radius', 'user-usage', username],
        queryFn: () => import('@/services/radius-api').then(m => m.getUserUsage(username)),
        enabled: !!username,
        refetchInterval: 60000,
    });
}

export function useUserQuotaUsage(username: string) {
    return useQuery({
        queryKey: ['radius', 'user-quota-usage', username],
        queryFn: () => import('@/services/radius-api').then(m => m.getUserQuotaUsage(username)),
        enabled: !!username,
        refetchInterval: 15000, // 15s real-time quota telemetry
    });
}

export function useAuthLogs(params: { username?: string; nas_ip?: string; limit?: number; refetchInterval?: number }) {
    return useQuery({
        queryKey: ['radius', 'auth-logs', params],
        queryFn: () => import('@/services/radius-api').then(m => m.getAuthLogs(params)),
        refetchInterval: params.refetchInterval ?? 30000,
    });
}

export function useAccountingRecords(params: { username?: string; nas_ip?: string; limit?: number; refetchInterval?: number }) {
    return useQuery({
        queryKey: ['radius', 'accounting', params],
        queryFn: () => import('@/services/radius-api').then(m => m.getAccountingRecords(params)),
        refetchInterval: params.refetchInterval ?? 30000,
    });
}

export function useUserDevices(username: string) {
    return useQuery({
        queryKey: ['radius', 'user-devices', username],
        queryFn: () => import('@/services/radius-api').then(m => m.getUserDevices(username)),
        enabled: !!username,
        refetchInterval: 300000, // 5 min
    });
}

export function useUserDomains(username: string, granularity = '1d') {
    return useQuery({
        queryKey: ['radius', 'user-domains', username, granularity],
        queryFn: () => import('@/services/radius-api').then(m => m.getUserDomains(username, granularity)),
        enabled: !!username,
        refetchInterval: 300000, // 5 min
    });
}

export function useNasDnsForensics(nasIp: string, granularity = '1d', enabled: boolean = true) {
    return useQuery({
        queryKey: ['radius', 'nas-dns-forensics', nasIp, granularity],
        queryFn: () => import('@/services/radius-api').then(m => m.getNasDnsForensics(nasIp, granularity)),
        enabled: enabled && !!nasIp,
        refetchInterval: 60000,
    });
}

// [2026-05-12] Antigravity
// CHANGE  : Added useAdvancedBandwidthAnalytics hook mapping to getZabbixAdvancedBandwidthAnalytics.
// REASON  : Decouple client-side multiplication logic and ensure historical charts show genuine backend database timeseries.
export function useAdvancedBandwidthAnalytics(hostId: string, period: "1h" | "24h" | "7d" | "30d" | "365d" = "24h", refetchInterval: number = 60000) {
    return useQuery({
        queryKey: ['zabbix', 'advanced-bandwidth', hostId, period],
        queryFn: () => import('@/services/zabbix-api').then(m => m.getZabbixAdvancedBandwidthAnalytics(hostId, period)),
        enabled: !!hostId,
        refetchInterval,
    });
}
