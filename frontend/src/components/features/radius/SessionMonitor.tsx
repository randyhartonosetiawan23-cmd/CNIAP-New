'use client';

import React, { useMemo, useRef, useState } from 'react';
import { OperationalTable as DataTable, type Column } from './operations/OperationalTable';
import { Activity, Flash, Power } from '@/lib/icons/carbon';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import type { ActiveSession } from '@/services/radius-api';
import { Button } from '@/components/ui/Button';
import { sessionIdentity } from './sessions/session-utils';
import { SessionFilterSelect, SessionTableToolbar } from './sessions/SessionTableToolbar';
import { SessionGatewayCell, SessionIdentityCell, SessionTimeCell, SessionTransferCell } from './sessions/SessionTableCells';
import { sessionTableFooter } from './sessions/SessionTableFooter';
import { SessionWorkspacePanel } from './sessions/SessionViewNavigation';

interface SessionMonitorProps {
  title?: string;
  compact?: boolean;
  sessions: ActiveSession[];
  loading: boolean;
  error?: unknown;
  activeSessionCount?: number;
  canWrite: boolean;
  handleDisconnect: (session: ActiveSession) => Promise<boolean>;
  handleDisconnectMany: (sessions: ActiveSession[]) => Promise<{ failed: ActiveSession[] } | void>;
  handleBoost: (session: ActiveSession) => Promise<void>;
  onInspect?: (session: ActiveSession) => void;
  onRetry?: () => Promise<void>;
  navigation?: React.ReactNode;
  panelId?: string;
  panelLabelId?: string;
}

export function SessionMonitor({ title = 'Active sessions', compact = false, sessions, loading, error, canWrite,
  handleDisconnect, handleDisconnectMany, handleBoost, onInspect, onRetry, navigation, panelId, panelLabelId }: SessionMonitorProps) {
  const { confirmAction } = useConfirmAction();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const pending = useRef(new Set<string>());
  const [bulkPending, setBulkPending] = useState(false);
  const [search, setSearch] = useState('');
  const [gateway, setGateway] = useState('all');
  const [age, setAge] = useState('all');
  const [filterOpen, setFilterOpen] = useState(false);
  const hasError = error != null;
  const filterCount = Number(gateway !== 'all') + Number(age !== 'all');
  const hasFilters = filterCount > 0 || !!search.trim();
  const reset = () => { setSearch(''); setGateway('all'); setAge('all'); };
  const gateways = useMemo(() => [...new Set(sessions.map((session) => session.nas_ip_address).filter((value): value is string => typeof value === 'string' && !!value))].sort(), [sessions]);
  const runAction = async (session: ActiveSession, action: () => Promise<unknown>) => {
    const key = sessionIdentity(session);
    if (!canWrite || hasError || bulkPending || pending.current.has(key)) return;
    pending.current.add(key); setPendingIds(new Set(pending.current));
    try { await action(); } finally { pending.current.delete(key); setPendingIds(new Set(pending.current)); }
  };
  const columns = useMemo((): Column<ActiveSession & { id: string }>[] => [
    { header: 'Identity', accessorKey: 'username', sortable: true, cell: (row) => <SessionIdentityCell name={row.username} address={row.framed_ip_address} onInspect={onInspect ? () => onInspect(row) : undefined} /> },
    { header: 'NAS gateway', accessorKey: 'nas_ip_address', sortable: true, cell: (row) => <SessionGatewayCell address={row.nas_ip_address} sessionId={row.acct_session_id} /> },
    ...(!compact ? [{ header: 'Session time', accessorKey: 'duration_seconds' as const, sortable: true, cell: (row: ActiveSession) => <SessionTimeCell duration={row.duration_seconds} start={row.acct_start_time} /> }] : []),
    { header: 'Transfer totals', align: 'right', cell: (row) => <SessionTransferCell download={row.acct_output_octets} upload={row.acct_input_octets} /> },
  ], [compact, onInspect]);
  const mappedSessions = useMemo(() => sessions.map((session) => ({ ...session, id: sessionIdentity(session) })), [sessions]);
  const filteredSessions = useMemo(() => {
    const query = search.trim().toLowerCase();
    return mappedSessions.filter((session) => {
      if (gateway !== 'all' && session.nas_ip_address !== gateway) return false;
      const duration = session.duration_seconds;
      const known = typeof duration === 'number' && Number.isFinite(duration) && duration >= 0;
      if (age === 'under-hour' && (!known || duration >= 3600)) return false;
      if (age === 'one-six-hours' && (!known || duration < 3600 || duration >= 21600)) return false;
      if (age === 'over-six-hours' && (!known || duration < 21600)) return false;
      if (age === 'unknown' && known) return false;
      return !query || [session.username, session.nas_ip_address, session.framed_ip_address, session.acct_session_id, session.mac_address, session.hostname].some((value) => value?.toLowerCase().includes(query));
    });
  }, [mappedSessions, search, gateway, age]);
  const selectedSessions = mappedSessions.filter((session) => selectedIds.includes(session.id));

  return <div className="bg-surface-0">
    <SessionTableToolbar title={title} summary={hasError && !sessions.length ? 'Snapshot unavailable' : `${filteredSessions.length} visible · ${sessions.length} loaded`}
      search={search} searchLabel="Search loaded sessions" placeholder="Search username, NAS, IP, or session ID" onSearch={setSearch}
      filterCount={filterCount} hasFilters={hasFilters} onReset={reset} filterOpen={filterOpen} onFilterOpen={setFilterOpen}
      filterDescription="Search, filters, and sorting apply to the loaded accounting snapshot. The summary card reports the global active count.">
      <SessionFilterSelect label="NAS gateway" value={gateway} onChange={setGateway} options={[{ value: 'all', label: 'All loaded gateways' }, ...gateways.map((value) => ({ value, label: value }))]} />
      <SessionFilterSelect label="Recorded session age" value={age} onChange={setAge} options={[
        { value: 'all', label: 'All recorded ages' }, { value: 'under-hour', label: 'Under 1 hour' }, { value: 'one-six-hours', label: '1 to 6 hours' }, { value: 'over-six-hours', label: '6 hours or more' }, { value: 'unknown', label: 'Duration not recorded' },
      ]} />
    </SessionTableToolbar>
    {navigation}
    <SessionWorkspacePanel id={panelId} labelId={panelLabelId}>
    {canWrite && selectedSessions.length > 0 && <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface-1 px-4 py-2.5">
      <span className="font-mono text-[11px] font-semibold text-foreground-secondary">{selectedSessions.length} selected</span>
      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" size="sm" disabled={hasError || bulkPending || pendingIds.size > 0} onClick={() => confirmAction({
          title: 'Terminate selected sessions?', message: `Send disconnect requests for ${selectedSessions.length} loaded sessions. Final NAS outcomes remain visible in CoA actions audit.`, type: 'danger', confirmLabel: 'Terminate sessions',
          onConfirm: async () => { if (!canWrite || hasError || bulkPending) return; setBulkPending(true); try { const result = await handleDisconnectMany(selectedSessions); setSelectedIds(result?.failed.map(sessionIdentity) ?? []); } finally { setBulkPending(false); } },
        })}>{bulkPending ? 'Submitting...' : 'Terminate'}</Button>
        <Button type="button" variant="ghost" size="sm" disabled={bulkPending} onClick={() => setSelectedIds([])}>Clear selection</Button>
      </div>
    </div>}
    {hasError && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 border-b border-destructive/30 bg-destructive/10 px-4 py-3 text-[11px] text-foreground-secondary">
      <span>Unable to load active sessions. {sessions.length ? 'Showing the last successful snapshot.' : 'No current snapshot is available.'}</span>
      {onRetry && <Button type="button" variant="outline" size="sm" onClick={() => void onRetry()}>Retry active sessions</Button>}
    </div>}
    {(!hasError || mappedSessions.length > 0) && <DataTable data={filteredSessions} columns={columns} loading={loading} clientSidePagination
      enableRowSelection={canWrite && !hasError && !bulkPending} selectionSize="sm" selectionBoxClassName="h-3.5 w-3.5 border"
      _selectedRows={selectedSessions} onSelectionChange={canWrite ? (items) => setSelectedIds(items.map((item) => item.id)) : undefined}
      emptyIcon={<Activity size={28} className="text-border-strong" />} emptyTitle={hasFilters ? 'No sessions match these filters' : 'No active sessions'}
      emptyDescription={hasFilters ? 'Search and filters check the loaded snapshot only. Reset them to show all loaded sessions.' : 'RADIUS has not reported an active session yet.'}
      emptyAction={hasFilters ? <Button type="button" size="sm" onClick={reset}>Clear filters</Button> : undefined}
      density="compact" borderless rowClassName="group" minRows={0} footerOutside
      footer={(table) => sessionTableFooter(table, { loaded: sessions.length, scope: 'sessions', busy: bulkPending })}
      actions={canWrite ? (session) => <div className="flex items-center justify-center gap-1">
        <button type="button" onClick={() => void runAction(session, () => handleBoost(session))} disabled={hasError || bulkPending || pendingIds.has(sessionIdentity(session)) || !session.nas_ip_address || !session.username}
          className="flex h-8 w-8 items-center justify-center rounded-none text-muted-foreground transition-colors hover:bg-surface-highlight hover:text-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          aria-label={`Request bandwidth preset for ${session.username}`} title="Request 51,200 kbps down/up for this user at the NAS"><Flash size={14} /></button>
        <button type="button" onClick={() => void runAction(session, () => handleDisconnect(session))} disabled={hasError || bulkPending || pendingIds.has(sessionIdentity(session)) || !session.nas_ip_address || !session.acct_session_id}
          className="flex h-8 w-8 items-center justify-center rounded-none text-muted-foreground transition-colors hover:bg-surface-highlight hover:text-rose-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          aria-label={`Terminate session for ${session.username}`} title="Terminate session"><Power size={14} /></button>
      </div> : undefined} />}
    </SessionWorkspacePanel>
  </div>;
}
