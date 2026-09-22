// ============================================================
// CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Reuse the route session stream, gate disconnect actions, and remove fake explorer pagination.
// REASON      : The explorer issued a second active-session query and exposed an unbound emergency action.
// RISK        : Explorer refresh and mutation behavior change for authenticated operators.
// MITIGATION  : Revert this file; route contract tests and backend RBAC remain available.
// TESTING     : Focused Vitest, frontend type-check, lint, and authenticated E2E still required.
// APPROVAL    : Pending repository review.
// REF         : RADIUS-SESSION-RBAC-DATA-2026-09-19
// ============================================================

// [2026-05-18] engineer@sistem.id
// CHANGE : Standardized SessionExplorerPanel to use the shared Carbon icon and table system.
// REASON : Keep the session lookup panel aligned with the operational stream.
// IMPACT : RADIUS Sessions explorer lookup panel.
// REF : BORDER-RADIUS-HARMONIZATION-2

"use client";

import React, { useMemo } from 'react';
import { DataTable, type Column } from '@/components/ui/DataTable';
import {
 WifiOff,
 Time,
 Network_2,
 User,
 Activity,
} from '@/lib/icons/carbon';
import { formatBytes, formatDuration } from '@/lib/formatters';
import type { ActiveSession } from '@/services/radius-api';

interface SessionExplorerPanelProps {
 sessions: ActiveSession[];
 loading: boolean;
 error?: unknown;
 canWrite: boolean;
 onRefresh: () => Promise<void>;
 onDisconnect: (session: ActiveSession) => Promise<boolean>;
}

export function SessionExplorerPanel({
 sessions,
 loading,
 error,
 canWrite,
 onRefresh,
 onDisconnect,
}: SessionExplorerPanelProps) {
 const columns = useMemo((): Column<ActiveSession & { id: string }>[] => [
 {
  header: 'Identification',
  columns: [
  {
   header: 'User principal',
   sortable: true,
   cell: (session) => (
   <div className="flex items-center gap-2 py-0.5">
    <User size={12} className="text-muted-foreground" />
    <span className="font-semibold text-foreground text-[12px] tabular-nums">{session.username}</span>
   </div>
   )
  }
  ]
 },
 {
  header: 'Network topology',
  columns: [
  {
   header: 'Gateway IP',
   cell: (session) => (
   <div className="flex items-center gap-2">
    <Network_2 size={12} className="text-muted-foreground" />
    <span className="font-mono text-[11px] text-foreground-secondary">{session.nas_ip_address}</span>
   </div>
   )
  },
  {
   header: 'Station IP',
   cell: (session) => <span className="font-mono text-[11px] font-semibold text-info">{session.framed_ip_address || 'Unassigned'}</span>
  }
  ]
 },
 {
  header: 'Telemetry',
  columns: [
  {
   header: 'Uptime',
   cell: (session) => (
   <div className="flex items-center gap-2">
    <Time size={12} className="text-muted-foreground" />
    <span className="text-[11px] font-medium tabular-nums text-foreground-secondary">{formatDuration(session.duration_seconds || 0)}</span>
   </div>
   )
  },
  {
   header: 'Traffic (In/Out)',
   align: 'right',
   cell: (session) => (
   <div className="flex items-center gap-3 tabular-nums text-[10px] font-bold">
    <span className="text-success">Rx: {formatBytes(session.acct_output_octets)}</span>
    <span className="text-info">Tx: {formatBytes(session.acct_input_octets)}</span>
   </div>
   )
  }
  ]
 }
 ], []);

 const mappedData = useMemo(() => sessions.map((session, index) => ({
  ...session,
  id: session.acct_session_id || `exp-${index}`,
 })), [sessions]);
 const hasError = error !== undefined && error !== null;

 return (
  <div className="overflow-hidden border border-border bg-surface-0">
  <div className="flex flex-col gap-2 border-b border-border bg-surface-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
   <div className="flex items-center gap-2">
   <Activity className="h-4 w-4 text-info" />
   <h2 className="text-[11px] font-semibold text-foreground-secondary">Session lookup</h2>
   </div>
   <div className="text-[10px] font-medium tabular-nums text-muted-foreground">Loaded sessions: {sessions.length}</div>
  </div>

  {hasError && (
   <div role="alert" className="border-b border-destructive/30 bg-destructive/10 px-4 py-2 text-xs text-destructive">
   Unable to load session lookup data. Refresh and try again.
   </div>
  )}

  <DataTable
   data={mappedData}
   columns={columns}
   loading={loading}
   onRefresh={() => { void onRefresh(); }}
   clientSidePagination
   enableSearch
   searchPlaceholder="Search by principal, IP, or gateway..."
   density="compact"
   borderless
   rowClassName="group"
   minRows={0}
   actions={canWrite ? (session: ActiveSession) => (
   <button
    type="button"
    onClick={() => { void onDisconnect(session); }}
    className="flex h-8 w-8 items-center justify-center text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-none"
    aria-label={`Terminate session for ${session.username}`}
    title="Terminate session"
   >
    <WifiOff size={14} />
   </button>
   ) : undefined}
  />
  </div>
 );
}
