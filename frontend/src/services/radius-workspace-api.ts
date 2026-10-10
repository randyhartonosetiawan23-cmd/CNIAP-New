import { apiFetch } from '@/lib/api-client';
import type { RadiusUser, RadiusProfile, RadiusSession, AccountingRecord, NasSlaSummaryResponse } from '@/types';
import type { UsageSummary, UserDevice, UserDomain, NasHealthSummary, FailedLogin, NetworkUsageTrend } from './radius-api';
import type { AdvancedBandwidthReport, ZabbixHost } from './zabbix-api';

export const radiusWorkspaceApi = {
  user: (username: string, signal: AbortSignal) => apiFetch<RadiusUser>(`/radius/users/${encodeURIComponent(username)}`, { signal }),
  users: (signal: AbortSignal) => apiFetch<RadiusUser[]>('/radius/users?limit=10000', { signal }),
  profiles: (signal: AbortSignal) => apiFetch<(RadiusProfile & { version:number })[]>('/radius/profiles?limit=10000', { signal }),
  sessions: (username: string, signal: AbortSignal) => apiFetch<RadiusSession[]>(`/radius/sessions/active?username=${encodeURIComponent(username)}&limit=200`, { signal }),
  usage: (username: string, signal: AbortSignal) => apiFetch<UsageSummary>(`/radius/users/${encodeURIComponent(username)}/usage?days=30`, { signal }),
  quotas: (username: string, signal: AbortSignal) => apiFetch<Record<string, unknown>>(`/radius/quotas/${encodeURIComponent(username)}`, { signal }),
  devices: (username: string, signal: AbortSignal) => apiFetch<UserDevice[]>(`/radius/diagnostic/devices/${encodeURIComponent(username)}`, { signal }),
  domains: (username: string, granularity: string, signal: AbortSignal) => apiFetch<UserDomain[]>(`/radius/diagnostic/domains/${encodeURIComponent(username)}?granularity=${granularity}`, { signal }),
  accounting: async (username: string, signal: AbortSignal) => {
    const params = new URLSearchParams({ username, limit: '200', offset: '0' });
    const result = await apiFetch<{ items: (AccountingRecord & { radacctid?: number })[]; total: number }>(`/radius/accounting?${params}`, { signal });
    if (!Array.isArray(result.items) || typeof result.total !== 'number') throw new Error('The accounting service returned an invalid paginated snapshot.');
    return { ...result, items: result.items.map(record => ({ ...record, id: record.radacctid ?? record.id })) };
  },
  profileAnalytics: (name: string, signal: AbortSignal) => apiFetch<{ profile_name: string; active_users: number; total_sessions: number; total_bytes: number }>(`/radius/profiles/${encodeURIComponent(name)}/analytics`, { signal }),
  stats: (signal: AbortSignal) => apiFetch<{ total_users: number; active_sessions: number; today_bandwidth_bytes: number; today_bandwidth_mib: number }>('/radius/stats', { signal }),
  nasHealth: (signal: AbortSignal) => apiFetch<NasHealthSummary>('/radius/nas/health', { signal }),
  sla: (signal: AbortSignal) => apiFetch<NasSlaSummaryResponse>('/radius/nas/outages/summary', { signal }),
  failedLogins: (signal: AbortSignal) => apiFetch<FailedLogin[]>('/radius/stats/failed-logins?limit=50', { signal }),
  distribution: (signal: AbortSignal) => apiFetch<{ name: string; users: number }[]>('/radius/users/stats/distribution', { signal }),
  coa: (signal: AbortSignal) => apiFetch<{ total: number; success_rate: number; avg_latency_ms: number | null; failure_count: number; period_hours: number }>('/radius/sessions/coa-metrics?hours=24', { signal }),
  trends: (nas: string, days: number, signal: AbortSignal) => {
    const params = new URLSearchParams({ granularity: 'day', limit: String(days), start_date: new Date(Date.now() - days * 86400000).toISOString(), end_date: new Date().toISOString() });
    if (nas) params.set('nas_ip', nas);
    return apiFetch<NetworkUsageTrend[]>(`/radius/stats/network/trends?${params}`, { signal });
  },
  hosts: (signal: AbortSignal) => apiFetch<ZabbixHost[]>('/zabbix/hosts?limit=1000', { signal }),
  bandwidth: (host: string, period: string, signal: AbortSignal) => apiFetch<AdvancedBandwidthReport>(`/zabbix/hosts/${encodeURIComponent(host)}/advanced-bandwidth-analytics?period=${period}`, { signal }),
  items: (host: string, signal: AbortSignal) => apiFetch<{ name: string; key_: string; units?: string }[]>(`/zabbix/hosts/${encodeURIComponent(host)}/items`, { signal }),
};
