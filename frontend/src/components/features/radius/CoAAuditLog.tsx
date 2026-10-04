'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getCoALogs, type CoAAudit } from '@/services/radius-api';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import { SessionRecordDialog } from './sessions/SessionRecordDialog';
import { sessionTimestamp, type SessionRecord } from './sessions/session-utils';

const EMPTY_LOGS: CoAAudit[] = [];
export interface CoAAuditSnapshot {
  records: CoAAudit[];
  fetching: boolean;
  error: unknown;
  updatedAt: number;
}
interface CoAAuditLogProps {
  username?: string;
  nasIp?: string;
  limit?: number;
  managedRefresh?: boolean;
  onSnapshotChange?: (snapshot: CoAAuditSnapshot) => void;
}

export function CoAAuditLog({ username, nasIp, limit = 100, managedRefresh = false, onSnapshotChange }: CoAAuditLogProps) {
  const { hasPermission, loading: authLoading } = useAuth();
  const canRead = hasPermission('audit:read');
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(String(currentYear));
  const [month, setMonth] = useState(String(new Date().getMonth() + 1));
  const [userFilter, setUserFilter] = useState('');
  const [debouncedUser, setDebouncedUser] = useState('');
  const [loadedLimit, setLoadedLimit] = useState(limit);
  const [detail, setDetail] = useState<SessionRecord | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedUser(userFilter.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [userFilter]);

  const { data: logs = EMPTY_LOGS, isLoading, isFetching, error, refetch, dataUpdatedAt } = useQuery({
    queryKey: ['radius', 'coa-logs', { username: username || debouncedUser, nasIp, year, month, limit: loadedLimit }],
    queryFn: async () => {
      const result = await getCoALogs({ username: username || debouncedUser || undefined,
        year: year === 'all' ? undefined : Number(year), month: month === 'all' ? undefined : Number(month), limit: loadedLimit });
      if (!Array.isArray(result)) throw new Error('The audit service returned an invalid record list.');
      return result;
    },
    enabled: canRead && !authLoading,
    refetchInterval: 30_000,
  });
  const visibleLogs = useMemo(() => nasIp ? logs.filter((log) => log.nas_ip === nasIp) : logs, [logs, nasIp]);
  const filterPending = !username && userFilter.trim() !== debouncedUser;
  const snapshot = useMemo(() => ({ records: visibleLogs, fetching: isFetching || filterPending, error, updatedAt: dataUpdatedAt }),
    [visibleLogs, isFetching, filterPending, error, dataUpdatedAt]);
  useEffect(() => { onSnapshotChange?.(snapshot); }, [onSnapshotChange, snapshot]);

  if (!canRead && !authLoading) return <div role="status" className="border border-border bg-surface-1 p-5 text-[11px] text-muted-foreground">CoA audit access requires the audit:read permission.</div>;
  const controlClass = 'h-9 min-w-0 border border-border bg-surface-1 px-3 text-[11px] text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring';
  const period = `${year === 'all' ? 'all years' : year} · ${month === 'all' ? 'all months' : new Date(2026, Number(month) - 1).toLocaleString(undefined, { month: 'long' })}`;
  return <div className="session-workspace flex flex-col bg-surface-0">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
      <div><h2 className="text-sm font-semibold text-foreground">CoA audit trail</h2><p className="mt-1 text-[10px] text-muted-foreground">Newest loaded requests · {period} · request delivery and NAS outcome are separate states</p></div>
      {!managedRefresh && <Button type="button" size="sm" variant="outline" isLoading={isFetching} onClick={() => void refetch()}>Refresh CoA audit</Button>}
    </div>
    <div className="flex flex-wrap gap-2 border-b border-border px-4 py-3">
      {!username && <input type="search" aria-label="Filter CoA audit by exact username" placeholder="Exact username" className={`${controlClass} w-full sm:w-56`} value={userFilter} onChange={(event) => { setUserFilter(event.target.value); setLoadedLimit(limit); }} />}
      <select aria-label="Filter audit logs by year" className={controlClass} value={year} onChange={(event) => { setYear(event.target.value); setLoadedLimit(limit); }}>
        <option value="all">All years</option>{Array.from({ length: Math.max(1, currentYear - 2023) }, (_, index) => currentYear - index).map((value) => <option key={value} value={value}>{value}</option>)}
      </select>
      <select aria-label="Filter audit logs by month" className={controlClass} value={month} onChange={(event) => { setMonth(event.target.value); setLoadedLimit(limit); }}>
        <option value="all">All months</option>{Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>{new Date(2026, index).toLocaleString(undefined, { month: 'long' })}</option>)}
      </select>
      <Button type="button" variant="outline" size="sm" onClick={() => { setYear(String(currentYear)); setMonth(String(new Date().getMonth() + 1)); setUserFilter(''); setLoadedLimit(limit); }}>Reset filters</Button>
    </div>
    {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-500/30 bg-rose-500/10 px-4 py-3 text-[11px] text-foreground-secondary">
      <span>Unable to load CoA audit records. {visibleLogs.length > 0 ? 'Showing the last successful loaded snapshot.' : 'No verified audit snapshot is available.'}</span>
      <Button type="button" size="sm" variant="outline" isLoading={isFetching} onClick={() => void refetch()}>Retry CoA audit</Button>
    </div>}
    {isLoading || authLoading ? <p role="status" className="p-8 text-center text-[11px] text-muted-foreground">Loading audit records...</p> : !error && visibleLogs.length === 0 ?
      <div className="space-y-1 p-8 text-center"><h3 className="text-xs font-semibold text-foreground-secondary">No audit records in the loaded window</h3><p className="text-[11px] text-muted-foreground">Adjust the period or exact username filter. This result does not imply that no CoA actions exist outside this window.</p></div> : null}
    {visibleLogs.length > 0 && <div className="space-y-2 p-3 sm:p-4">
      {visibleLogs.map((log) => {
        const failed = log.status === 'failed' || log.status === 'timeout';
        const tone = log.status === 'success' ? 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10' : failed ? 'text-rose-400 border-rose-500/30 bg-rose-500/10' : 'text-amber-400 border-amber-500/30 bg-amber-500/10';
        return <article key={log.request_id || log.id} className="space-y-2 border border-border bg-surface-1 p-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2"><button type="button" onClick={() => setDetail({ kind: 'coa', data: log, observedAt: dataUpdatedAt })} className="text-left text-[11px] font-semibold text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{log.request_type?.replace(/_/g, ' ') || 'CoA request'}</button><span className={cn('border px-2 py-0.5 text-[10px] font-semibold', tone)}>{log.status || 'Unknown'}</span></div>
            <time dateTime={log.created_at} className="font-mono text-[10px] tabular-nums text-muted-foreground">{sessionTimestamp(log.created_at)}</time>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-foreground-secondary"><span>{log.username}</span><span className="font-mono">NAS: {log.nas_ip || 'Not recorded'}</span><span>Actor: {log.created_by || 'Not recorded'}</span></div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-muted-foreground"><span className="min-w-0 font-mono [overflow-wrap:anywhere]">{log.request_id || `Record #${log.id}`}</span><span>{typeof log.latency_ms === 'number' && Number.isFinite(log.latency_ms) ? `${log.latency_ms.toFixed(0)} ms latency` : 'Latency not recorded'}</span></div>
          {log.error_message && <p className="whitespace-pre-wrap text-[11px] leading-relaxed text-rose-400 [overflow-wrap:anywhere]">{log.error_message}</p>}
          <Button type="button" size="sm" variant="outline" onClick={() => setDetail({ kind: 'coa', data: log, observedAt: dataUpdatedAt })}>View request detail</Button>
        </article>;
      })}
    </div>}
    <div role="status" className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 text-[10px] text-muted-foreground">
      <span>{visibleLogs.length} loaded records · fetch limit {loadedLimit}{nasIp ? ' · NAS filter applies to loaded results' : ''}</span>
      {logs.length >= loadedLimit && loadedLimit < 1000 && <Button type="button" size="sm" variant="outline" disabled={isFetching} onClick={() => setLoadedLimit((value) => Math.min(1000, value + 100))}>Load more records</Button>}
    </div>
    <SessionRecordDialog record={detail} onClose={() => setDetail(null)} />
  </div>;
}
