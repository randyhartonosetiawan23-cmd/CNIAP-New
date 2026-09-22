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

import React, { useMemo, useState } from 'react';
import { DataTable, type Column } from '@/components/ui/DataTable';
import {
 Activity,
 Flash,
 Power,
} from '@/lib/icons/carbon';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { formatBytes, formatDuration } from '@/lib/formatters';
import type { ActiveSession } from '@/services/radius-api';

interface SessionMonitorProps {
 title?: string;
 compact?: boolean;
 sessions: ActiveSession[];
 loading: boolean;
 error?: unknown;
 activeSessionCount?: number;
 canWrite: boolean;
 handleDisconnect: (session: ActiveSession) => Promise<boolean>;
 handleDisconnectMany: (sessions: ActiveSession[]) => Promise<void>;
 handleBoost: (session: ActiveSession) => Promise<void>;
}

export function SessionMonitor({
 title = "Active Orchestration",
 compact = false,
 sessions,
 loading,
 error,
 activeSessionCount,
 canWrite,
 handleDisconnect,
 handleDisconnectMany,
 handleBoost,
}: SessionMonitorProps) {
 const { confirmAction } = useConfirmAction();
 const [selectedSessions, setSelectedSessions] = useState<(ActiveSession & { id: string })[]>([]);

 const columns = useMemo((): Column<ActiveSession & { id: string }>[] => [
 {
  header: 'Identity',
  columns: [
  {
   header: 'User Principal',
   sortable: true,
   cell: (s: ActiveSession) => (
   <div className="flex items-center gap-2 py-0.5">
    <div className="h-3 w-1 rounded-none bg-success" />
    <div className="flex flex-col">
    <span className="text-xs font-semibold tracking-tight text-foreground">{s.username}</span>
    <span className="text-[10px] font-medium tabular-nums text-muted-foreground">
    ip: {s.framed_ip_address || 'Unassigned'}
    </span>
    </div>
   </div>
   )
  }
  ]
 },
 {
  header: 'Network Context',
  columns: [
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
   header: 'Temporal stream',
   cell: (s: ActiveSession) => (
   <div className="flex flex-col">
    <span className="text-[11px] font-medium text-foreground-secondary">{formatDuration(s.duration_seconds)}</span>
    <span className="text-[9px] text-muted-foreground">
    since {s.acct_start_time ? new Date(s.acct_start_time).toLocaleTimeString() : 'Unknown'}
    </span>
   </div>
   )
  }] : [])
  ] as Column<ActiveSession & { id: string }>['columns']
 },
 {
  header: 'Traffic telemetry',
  columns: [
  {
   header: 'Traffic (Rx/Tx)',
   align: 'right',
   cell: (s: ActiveSession) => (
   <div className="flex items-center gap-4 tabular-nums text-[11px]">
    <div className="flex flex-col items-end">
    <span className="font-bold leading-none text-success">{formatBytes(s.acct_output_octets)}</span>
    <span className="text-[9px] font-semibold text-muted-foreground">Down</span>
    </div>
    <div className="flex flex-col items-end">
    <span className="font-bold leading-none text-info">{formatBytes(s.acct_input_octets)}</span>
    <span className="text-[9px] font-semibold text-muted-foreground">Up</span>
    </div>
   </div>
   )
  }
  ]
 }
 ], [compact]);

 const mappedSessions = useMemo(() => sessions.map((session, index) => ({
  ...session,
  id: session.acct_session_id || `sess-${index}`,
 })), [sessions]);

 const displayedCount = activeSessionCount ?? sessions.length;
 const hasError = error !== undefined && error !== null;
 const handleSelectionChange = (items: (ActiveSession & { id: string })[]) => {
  setSelectedSessions(items);
 };

 return (
  <div className="overflow-hidden border border-border bg-surface-0 rounded-none">
  <div className="flex flex-col gap-3 border-b border-border bg-surface-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
   <div className="flex items-center gap-2">
   <Activity className="h-4 w-4 text-success" />
   <h2 className="text-[11px] font-semibold tracking-tight text-foreground-secondary">{title}</h2>
   </div>
   <div className="flex flex-wrap items-center gap-3 text-[10px] font-medium text-muted-foreground">
   {canWrite && selectedSessions.length > 0 && (
    <div className="flex items-center gap-3 border-r border-border pr-3">
    <span className="font-semibold text-success">{selectedSessions.length} selected</span>
    <button
    type="button"
    onClick={() => confirmAction({
     title: 'Terminate selected sessions?',
     message: `This will send a packet of disconnect for ${selectedSessions.length} active sessions.`,
     type: 'danger',
     confirmLabel: 'Terminate sessions',
     onConfirm: async () => {
      await handleDisconnectMany(selectedSessions);
      setSelectedSessions([]);
     },
    })}
    className="min-h-8 border border-destructive/30 bg-destructive/10 px-3 py-1 text-[10px] font-semibold text-destructive transition-colors hover:bg-destructive hover:text-destructive-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-none"
    >
    Terminate
    </button>
    </div>
   )}
   <span>{displayedCount > 0 ? `${displayedCount} active sessions` : 'No active sessions'}</span>
   <span className={`h-1.5 w-1.5 rounded-full ${displayedCount > 0 ? 'bg-success' : 'bg-muted-foreground'}`} aria-hidden="true" />
   </div>
  </div>

  {hasError && (
   <div role="alert" className="border-b border-destructive/30 bg-destructive/10 px-4 py-2 text-xs text-destructive">
   Unable to load active sessions. Refresh and try again.
   </div>
  )}

  <DataTable
   data={mappedSessions}
   columns={columns}
   loading={loading}
   enableSearch
   clientSidePagination
   enableRowSelection={canWrite}
   onSelectionChange={canWrite ? handleSelectionChange : undefined}
   searchPlaceholder="Filter identity or context..."
   emptyIcon={<Activity className="h-5 w-5" />}
   emptyTitle="No active sessions"
   emptyDescription="RADIUS has not reported an active session yet."
   density="compact"
   borderless
   rowClassName="group"
   minRows={0}
   actions={canWrite ? (session: ActiveSession) => (
    <div className="flex items-center gap-1">
    <button
    type="button"
    onClick={() => { void handleBoost(session); }}
    className="flex h-8 w-8 items-center justify-center text-muted-foreground transition-colors hover:bg-surface-highlight hover:text-warning focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-none"
    aria-label={`Boost session for ${session.username}`}
    title="Change bandwidth"
    >
    <Flash size={14} />
    </button>
    <button
    type="button"
    onClick={() => { void handleDisconnect(session); }}
    className="flex h-8 w-8 items-center justify-center text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-none"
    aria-label={`Terminate session for ${session.username}`}
    title="Terminate session"
    >
    <Power size={14} />
    </button>
    </div>
   ) : undefined}
  />
  </div>
 );
}
