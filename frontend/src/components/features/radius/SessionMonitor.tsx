// ============================================================
// CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Consume the shared session stream, gate mutations, and remove custom fake pagination controls.
// REASON      : The monitor issued an independent query, exposed write actions without permission context, and rendered inert controls.
// RISK        : Session monitor rendering and mutation affordances change for authenticated operators.
// MITIGATION  : Revert this file; route contract tests and backend RBAC remain available.
// TESTING     : Focused Vitest, frontend type-check, lint, and authenticated E2E still required.
// APPROVAL    : Pending repository review.
// REF         : RADIUS-SESSION-RBAC-DATA-2026-09-19
// ============================================================

// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Make the operational stream explicit and compact when no sessions are reported.
// REASON  : The stream presented a live status beside ten blank rows, obscuring the actual zero-session state.
// IMPACT  : Session monitor presentation only; session queries, selection, and mutation handlers remain unchanged.
// REF     : RADIUS-SESSIONS-UI-CONSISTENCY-2026-09-18

// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Remove the table-local refresh action from the operational stream.
// REASON  : SessionControlHeader already owns the route refresh action, matching the NAS page control hierarchy.
// IMPACT  : Session monitor action presentation only; refresh behavior remains available through the page header.
// REF     : RADIUS-SESSIONS-UI-DE-DUPLICATION-2026-09-19

"use client";

import React, { useMemo, useRef, useState } from 'react';
import { DataTable, type Column } from '@/components/ui/DataTable';
import {
 Activity,
 Flash,
 Power,
 Search,
} from '@/lib/icons/carbon';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import type { ActiveSession } from '@/services/radius-api';
import { Button } from '@/components/ui/Button';
import { sessionIdentity, sessionDuration, sessionBytes, sessionTimestamp } from './sessions/session-utils';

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
}

export function SessionMonitor({
 title = 'Active sessions',
 compact = false,
 sessions,
 loading,
 error,
 activeSessionCount,
 canWrite,
 handleDisconnect,
 handleDisconnectMany,
 handleBoost,
 onInspect,
 onRetry,
}: SessionMonitorProps) {
 const { confirmAction } = useConfirmAction();
 const [selectedIds, setSelectedIds] = useState<string[]>([]);
 const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
 const pending = useRef(new Set<string>());
 const [bulkPending, setBulkPending] = useState(false);
 const [search, setSearch] = useState('');
 const hasError = error !== undefined && error !== null;
 const runAction = async (session: ActiveSession, action: () => Promise<unknown>) => {
  const key = sessionIdentity(session);
  if (!canWrite || hasError || bulkPending || pending.current.has(key)) return;
  pending.current.add(key); setPendingIds(new Set(pending.current));
  try { await action(); } finally { pending.current.delete(key); setPendingIds(new Set(pending.current)); }
 };

  const columns = useMemo((): Column<ActiveSession & { id: string }>[] => [
  {
   header: 'Username',
   accessorKey: 'username',
   sortable: true,
   cell: (s: ActiveSession) => (
   <div className="flex items-center gap-2 py-0.5">
    <div className="flex flex-col">
    {onInspect ? <button type="button" onClick={() => onInspect(s)} className="text-left text-xs font-semibold tracking-tight text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{s.username}</button> : <span className="text-xs font-semibold text-foreground">{s.username}</span>}
    <span className="text-[10px] font-medium tabular-nums text-muted-foreground">
    {s.framed_ip_address || 'IP not recorded'}
    </span>
    </div>
   </div>
   )
   },
  {
   header: 'NAS gateway',
   cell: (s: ActiveSession) => (
   <div className="flex flex-col">
    <span className="text-[11px] font-semibold tabular-nums text-foreground-secondary">{s.nas_ip_address}</span>
    <span className="max-w-[100px] truncate font-mono text-[9px] text-muted-foreground">{s.acct_session_id}</span>
   </div>
   )
  },
  ...(!compact ? [{
   header: 'Session time',
   cell: (s: ActiveSession) => (
   <div className="flex flex-col">
    <span className="text-[11px] font-medium text-foreground-secondary">{sessionDuration(s.duration_seconds)}</span>
    <span className="text-[9px] text-muted-foreground">
    {sessionTimestamp(s.acct_start_time)}
    </span>
   </div>
   )
   }] : []),
  {
   header: 'Traffic (Rx/Tx)',
   align: 'right',
   cell: (s: ActiveSession) => (
   <div className="flex items-center gap-4 tabular-nums text-[11px]">
    <div className="flex flex-col items-end">
    <span className="font-semibold leading-none text-emerald-400">{sessionBytes(s.acct_output_octets)}</span>
    <span className="text-[9px] font-semibold text-muted-foreground">Down</span>
    </div>
    <div className="flex flex-col items-end">
    <span className="font-semibold leading-none text-sky-400">{sessionBytes(s.acct_input_octets)}</span>
    <span className="text-[9px] font-semibold text-muted-foreground">Up</span>
    </div>
   </div>
   )
   },
 ], [compact, onInspect]);

 const mappedSessions = useMemo(() => sessions.map((session) => ({
  ...session,
  id: sessionIdentity(session),
  })), [sessions]);
  const filteredSessions = useMemo(() => {
   const query = search.trim().toLowerCase();
   return query ? mappedSessions.filter((session) => [session.username, session.nas_ip_address, session.framed_ip_address, session.acct_session_id, session.mac_address, session.hostname]
    .some((value) => value?.toLowerCase().includes(query))) : mappedSessions;
  }, [mappedSessions, search]);

 const selectedSessions = mappedSessions.filter((session) => selectedIds.includes(session.id));
 const handleSelectionChange = (items: (ActiveSession & { id: string })[]) => {
  setSelectedIds(items.map((item) => item.id));
 };

 return (
  <div className="overflow-hidden border border-border bg-surface-0 rounded-none">
  <div className="flex flex-col gap-3 border-b border-border bg-surface-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
   <div className="flex items-center gap-2">
   <Activity className="h-4 w-4 text-muted-foreground" />
   <h2 className="text-sm font-semibold tracking-tight text-foreground">{title}</h2>
   </div>
   <div className="flex flex-wrap items-center gap-3 text-[10px] font-medium text-muted-foreground">
   {canWrite && selectedSessions.length > 0 && (
    <div className="flex items-center gap-3 border-r border-border pr-3">
    <span className="font-semibold text-success">{selectedSessions.length} selected</span>
    <button
    type="button"
    onClick={() => confirmAction({
     title: 'Terminate selected sessions?',
     message: `Send disconnect requests for ${selectedSessions.length} loaded sessions. Final NAS outcomes remain visible in CoA actions audit.`,
     type: 'danger',
     confirmLabel: 'Terminate sessions',
     onConfirm: async () => {
      if (!canWrite || hasError || bulkPending) return;
      setBulkPending(true);
      try {
       const result = await handleDisconnectMany(selectedSessions);
       setSelectedIds(result?.failed.map(sessionIdentity) ?? []);
      } finally { setBulkPending(false); }
     },
    })}
    disabled={hasError || bulkPending || pendingIds.size > 0}
    className="min-h-8 border border-destructive/30 bg-destructive/10 px-3 py-1 text-[10px] font-semibold text-destructive transition-colors hover:bg-destructive hover:text-destructive-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-none"
    >
    {bulkPending ? 'Submitting...' : 'Terminate'}
    </button>
    </div>
   )}
    <span title={activeSessionCount == null ? 'Global total unavailable' : `${activeSessionCount.toLocaleString()} global active sessions`}>{search.trim() ? `${filteredSessions.length} of ${sessions.length} loaded` : `${sessions.length} loaded`}</span>
    <span className="text-muted-foreground">Accounting snapshot · local search and selection</span>
   </div>
  </div>

  {hasError && (
   <div role="alert" className="border-b border-destructive/30 bg-destructive/10 px-4 py-2 text-xs text-destructive">
   <span>Unable to load active sessions. {sessions.length > 0 ? 'Showing the last successful snapshot.' : 'No current snapshot is available.'}</span>
   {onRetry && <Button type="button" variant="outline" size="sm" className="ml-2" onClick={() => void onRetry()}>Retry active sessions</Button>}
   </div>
  )}

   {(!hasError || mappedSessions.length > 0) && <div className="px-3 py-3"><div className="relative w-full sm:max-w-lg">
    <Search size={14} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
    <input type="search" aria-label="Search loaded sessions" placeholder="Search username, NAS, IP, or session ID" value={search} onChange={(event) => setSearch(event.target.value)} className="h-9 w-full min-w-0 border border-border bg-surface-1 pl-9 pr-3 text-[11px] text-foreground placeholder:text-muted-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
   </div></div>}
   {(!hasError || mappedSessions.length > 0) && <DataTable
    data={filteredSessions}
   columns={columns}
   loading={loading}
   clientSidePagination
    enableRowSelection={canWrite && !hasError && !bulkPending}
    selectionSize="sm"
    selectionBoxClassName="h-3.5 w-3.5 border-border-strong bg-surface-1 shadow-none"
   _selectedRows={selectedSessions}
   onSelectionChange={canWrite ? handleSelectionChange : undefined}
   searchPlaceholder="Filter identity or context..."
   emptyIcon={<Activity className="h-5 w-5" />}
    emptyTitle={search.trim() ? 'No sessions match this search' : 'No active sessions'}
    emptyDescription={search.trim() ? 'Search checks the loaded snapshot only. Clear it to show all loaded sessions.' : 'RADIUS has not reported an active session yet.'}
   density="compact"
   borderless
   rowClassName="group"
   minRows={0}
   actions={canWrite ? (session: ActiveSession) => (
    <div className="flex items-center gap-1">
    <button
    type="button"
    onClick={() => { void runAction(session, () => handleBoost(session)); }}
    disabled={hasError || bulkPending || pendingIds.has(sessionIdentity(session)) || !session.nas_ip_address || !session.username}
    className="flex h-8 w-8 items-center justify-center text-muted-foreground transition-colors hover:bg-surface-highlight hover:text-warning focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-none"
    aria-label={`Request bandwidth preset for ${session.username}`}
    title="Request 51,200 kbps down/up for this user at the NAS"
    >
    <Flash size={14} />
    </button>
    <button
    type="button"
    onClick={() => { void runAction(session, () => handleDisconnect(session)); }}
    disabled={hasError || bulkPending || pendingIds.has(sessionIdentity(session)) || !session.nas_ip_address || !session.acct_session_id}
    className="flex h-8 w-8 items-center justify-center text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-none"
    aria-label={`Terminate session for ${session.username}`}
    title="Terminate session"
    >
    <Power size={14} />
    </button>
    </div>
   ) : undefined}
  />}
  </div>
 );
}
