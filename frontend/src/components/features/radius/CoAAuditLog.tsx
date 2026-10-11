'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useOperationalQuery } from '@/hooks/useOperationalQuery';
import { getCoALogs, type CoAAudit } from '@/services/radius-api';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/Button';
import { OperationalTable as DataTable, type Column } from './operations/OperationalTable';
import { View } from '@/lib/icons/carbon';
import { SessionRecordDialog } from './sessions/SessionRecordDialog';
import { SessionFilterSelect, SessionTableToolbar } from './sessions/SessionTableToolbar';
import { SessionGatewayCell, SessionIdentityCell, SessionStatusBadge } from './sessions/SessionTableCells';
import { sessionTableFooter } from './sessions/SessionTableFooter';
import { SessionWorkspacePanel } from './sessions/SessionViewNavigation';
import { sessionTimestamp, type SessionRecord } from './sessions/session-utils';

const EMPTY_LOGS: CoAAudit[] = [];
export interface CoAAuditSnapshot { records: CoAAudit[]; fetching: boolean; error: unknown; updatedAt: number }
interface CoAAuditLogProps { username?: string; nasIp?: string; limit?: number; managedRefresh?: boolean; onSnapshotChange?: (snapshot: CoAAuditSnapshot) => void; navigation?: React.ReactNode; panelId?: string; panelLabelId?: string }

export function CoAAuditLog({ username, nasIp, limit = 100, managedRefresh = false, onSnapshotChange, navigation, panelId, panelLabelId }: CoAAuditLogProps) {
  const { hasPermission, loading: authLoading } = useAuth();
  const canRead = hasPermission('audit:read');
  const currentYear = String(new Date().getFullYear());
  const currentMonth = String(new Date().getMonth() + 1);
  const [year, setYear] = useState(currentYear);
  const [month, setMonth] = useState(currentMonth);
  const [status, setStatus] = useState('all');
  const [userFilter, setUserFilter] = useState('');
  const [debouncedUser, setDebouncedUser] = useState('');
  const [loadedLimit, setLoadedLimit] = useState(limit);
  const [filterOpen, setFilterOpen] = useState(false);
  const [detail, setDetail] = useState<SessionRecord | null>(null);
  useEffect(() => { const timer = window.setTimeout(() => setDebouncedUser(userFilter.trim()), 300); return () => window.clearTimeout(timer); }, [userFilter]);
  const { data: logs = EMPTY_LOGS, isLoading, isFetching, error, refetch, dataUpdatedAt } = useOperationalQuery(
    ['coa-audit', username || debouncedUser || '', nasIp || '', year, month, String(loadedLimit)], 'audit:read', async signal => {
      const result = await getCoALogs({ username: username || debouncedUser || undefined, year: year === 'all' ? undefined : Number(year), month: month === 'all' ? undefined : Number(month), limit: loadedLimit, signal });
      if (!Array.isArray(result)) throw new Error('The audit service returned an invalid record list.');
      return result;
    }, { enabled: canRead && !authLoading, interval: 30_000 });
  const visibleLogs = useMemo(() => logs.filter((log) => (!nasIp || log.nas_ip === nasIp) && (status === 'all' || log.status === status)), [logs, nasIp, status]);
  const filterPending = !username && userFilter.trim() !== debouncedUser;
  const snapshot = useMemo(() => ({ records: visibleLogs, fetching: isFetching || filterPending, error, updatedAt: dataUpdatedAt }), [visibleLogs, isFetching, filterPending, error, dataUpdatedAt]);
  useEffect(() => { onSnapshotChange?.(snapshot); }, [onSnapshotChange, snapshot]);
  const filterCount = Number(year !== currentYear) + Number(month !== currentMonth) + Number(status !== 'all');
  const hasFilters = filterCount > 0 || !!userFilter.trim();
  const reset = () => { setYear(currentYear); setMonth(currentMonth); setStatus('all'); setUserFilter(''); setLoadedLimit(limit); };
  const period = `${year === 'all' ? 'all years' : year} · ${month === 'all' ? 'all months' : new Date(2026, Number(month) - 1).toLocaleString(undefined, { month: 'long' })}`;
  const columns = useMemo((): Column<CoAAudit>[] => [
    { header: 'Identity', accessorKey: 'username', sortable: true, cell: (row) => <SessionIdentityCell name={row.username} address={row.request_id || `Record #${row.id}`} onInspect={() => setDetail({ kind: 'coa', data: row, observedAt: dataUpdatedAt })} /> },
    { header: 'NAS gateway', accessorKey: 'nas_ip', sortable: true, cell: (row) => <SessionGatewayCell address={row.nas_ip} /> },
    { header: 'Request', accessorKey: 'request_type', sortable: true, cell: (row) => <span className="whitespace-nowrap text-[12px] font-semibold text-foreground-secondary">{row.request_type?.replace(/_/g, ' ') || 'Not recorded'}</span> },
    { header: 'Status', accessorKey: 'status', sortable: true, cell: (row) => <div className="space-y-1">
      <SessionStatusBadge label={row.status || 'Unknown'} tone={row.status === 'success' ? 'success' : row.status === 'failed' || row.status === 'timeout' ? 'danger' : row.status === 'pending' || row.status === 'sent' ? 'warning' : 'neutral'} />
      {row.error_message && <p className="max-w-48 truncate text-[10px] text-muted-foreground" title={row.error_message}>{row.error_message}</p>}
    </div> },
    { header: 'Created', accessorKey: 'created_at', sortable: true, cell: (row) => <span className="whitespace-nowrap font-mono text-[11px] text-foreground-secondary">{sessionTimestamp(row.created_at)}</span> },
    { header: 'Actor', accessorKey: 'created_by', cell: (row) => <span className="whitespace-nowrap text-[12px] text-foreground-secondary">{row.created_by || 'Not recorded'}</span> },
    { header: 'Latency', accessorKey: 'latency_ms', sortable: true, cell: (row) => <span className="whitespace-nowrap font-mono text-[11px] tabular-nums text-muted-foreground">{typeof row.latency_ms === 'number' && Number.isFinite(row.latency_ms) ? `${row.latency_ms.toFixed(0)} ms` : 'Latency not recorded'}</span> },
  ], [dataUpdatedAt]);
  if (!canRead && !authLoading) return <p role="status" className="border border-border bg-surface-1 p-5 text-[11px] text-muted-foreground">CoA audit access requires the audit:read permission.</p>;
  return <div className="session-workspace bg-surface-0">
    <SessionTableToolbar title="CoA actions audit" summary={`${visibleLogs.length} visible · ${logs.length} loaded`}
      search={username || userFilter} searchLabel="Filter CoA audit by exact username" placeholder="Exact username..." onSearch={(value) => { if (!username) { setUserFilter(value); setLoadedLimit(limit); } }}
      searchDisabled={!!username} filterCount={filterCount} hasFilters={hasFilters} onReset={reset} filterOpen={filterOpen} onFilterOpen={setFilterOpen}
      filterDescription="The server filters by exact username and period. NAS and status filters, sorting, and paging apply to the newest loaded window; they do not represent the complete audit archive."
      actions={!managedRefresh ? <Button type="button" size="sm" variant="outline" isLoading={isFetching} onClick={() => void refetch()}>Refresh CoA audit</Button> : undefined}>
      <SessionFilterSelect label="Audit year" value={year} onChange={(value) => { setYear(value); setLoadedLimit(limit); }} options={[{ value: 'all', label: 'All years' }, ...Array.from({ length: Math.max(1, Number(currentYear) - 2023) }, (_, index) => ({ value: String(Number(currentYear) - index), label: String(Number(currentYear) - index) }))]} />
      <SessionFilterSelect label="Audit month" value={month} onChange={(value) => { setMonth(value); setLoadedLimit(limit); }} options={[{ value: 'all', label: 'All months' }, ...Array.from({ length: 12 }, (_, index) => ({ value: String(index + 1), label: new Date(2026, index).toLocaleString(undefined, { month: 'long' }) }))]} />
      <SessionFilterSelect label="Status in loaded window" value={status} onChange={setStatus} options={['all', 'success', 'pending', 'sent', 'failed', 'timeout'].map((value) => ({ value, label: value === 'all' ? 'All recorded statuses' : value }))} />
    </SessionTableToolbar>
    {navigation}
    <SessionWorkspacePanel id={panelId} labelId={panelLabelId}>
    {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-500/30 bg-rose-500/10 px-4 py-3 text-[11px] text-foreground-secondary">
      <span>Unable to load CoA audit records. {visibleLogs.length ? 'Showing the last successful loaded snapshot.' : 'No verified audit snapshot is available.'}</span>
      <Button type="button" size="sm" variant="outline" isLoading={isFetching} onClick={() => void refetch()}>Retry CoA audit</Button>
    </div>}
    {(!error || visibleLogs.length > 0) && <DataTable data={visibleLogs} columns={columns} loading={isLoading || authLoading || filterPending} clientSidePagination minRows={0} density="compact" borderless footerOutside
      emptyTitle="No audit records in the loaded window" emptyDescription="Adjust the period or exact username. No matching records here does not imply there are no requests outside this loaded window."
      emptyAction={hasFilters ? <Button type="button" size="sm" onClick={reset}>Clear filters</Button> : undefined}
      footer={(table) => sessionTableFooter(table, { loaded: logs.length, scope: 'audit requests', busy: isFetching || filterPending })}
      actions={(row) => <button type="button" aria-label="View request detail" title="View request detail" onClick={() => setDetail({ kind: 'coa', data: row, observedAt: dataUpdatedAt })}
        className="flex h-8 w-8 items-center justify-center rounded-none text-muted-foreground transition-colors hover:bg-surface-highlight hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><View size={14} /></button>} />}
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2.5 font-mono text-[10px] text-muted-foreground">
      <span>{period} · fetch limit {loadedLimit} · newest loaded window{nasIp ? ' · NAS filter applies to loaded records' : ''}</span>
      {logs.length >= loadedLimit && loadedLimit < 1000 && <Button type="button" size="sm" variant="outline" disabled={isFetching} onClick={() => setLoadedLimit((value) => Math.min(1000, value + 100))}>Load more records</Button>}
    </div>
    <SessionRecordDialog record={detail} onClose={() => setDetail(null)} />
    </SessionWorkspacePanel>
  </div>;
}
