// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Align the Session control header with the verified NAS page-header geometry.
// REASON  : The reusable Session header was unused and retained a separate tab/search layer with divergent height, surfaces, and decorative treatment.
// IMPACT  : Session header presentation and action affordances only; callbacks and RADIUS data flows remain unchanged.
// REF     : RADIUS-SESSIONS-NAS-STRUCTURE-AUDIT-2026-09-19

// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Keep the Session header on one 72px control row across narrow viewports.
// REASON  : The mobile header wrapped its action group into a second row and measured 118px instead of the NAS 72px baseline.
// IMPACT  : Session header geometry and responsive label visibility only; all actions remain available and callbacks are unchanged.
// REF     : RADIUS-UI-LAYOUT-AUDIT-2026-09-19

// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Make the page header the single refresh owner for Session Center data.
// REASON  : The operational table and route header exposed duplicate refresh actions unlike the NAS page.
// IMPACT  : Header action label and refresh ownership only; callbacks and data flows remain unchanged.
// REF     : RADIUS-SESSIONS-UI-DE-DUPLICATION-2026-09-19

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Replace broad transition-all utilities with explicit interaction transitions.
// REASON  : Broad transitions animated unrelated layout properties and made dense enterprise screens feel imprecise.
// IMPACT  : Frontend transition styling only; state, layout logic, handlers, and data flows remain unchanged.
// REF     : UI-INTERACTION-CONSISTENCY-2026-09-17

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Remove physical hover and press transforms from enterprise interactions.
// REASON  : Scale and rotate utilities caused layout jitter and inconsistent control affordances.
// IMPACT  : Frontend interaction presentation only; handlers, state, and data flows remain unchanged.
// REF     : UI-INTERACTION-STABILITY-2026-09-17

// [2026-05-18] engineer@sistem.id
// CHANGE : Standardized SessionControlHeader to use Carbon icons and enterprise control spacing.
// REASON : Consistency with NAS visual layout system and CNIAP-wide standard.
// IMPACT : RADIUS Sessions header interface.
// REF : BORDER-RADIUS-HARMONIZATION-2, HEADER-RESIZING

"use client";

import { 
  ConnectionTwoWay,
  Renew,
  Download,
  Security
} from '@/lib/icons/carbon';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import type { SessionDataState } from './session-utils';

interface SessionControlHeaderProps {
  onRefresh: () => void;
  onCleanup: () => void;
  onExport: () => void;
  isRefreshing?: boolean;
  isApiHealthy?: boolean;
  lastSyncTime?: Date;
  activeSessionCount?: number;
  showCleanup?: boolean;
  dataState?: SessionDataState;
  scopeLabel?: string;
  isExporting?: boolean;
  canExport?: boolean;
  exportLabel?: string;
  exportDescription?: string;
  showActiveCount?: boolean;
}

export function SessionControlHeader({
  onRefresh,
  onCleanup,
  onExport,
  isRefreshing,
  isApiHealthy,
  lastSyncTime,
  activeSessionCount,
  showCleanup = true,
  dataState,
  scopeLabel = 'Current workspace',
  isExporting = false,
  canExport = true,
  exportLabel = 'Export session logs',
  exportDescription,
  showActiveCount = true,
}: SessionControlHeaderProps) {
  const state = dataState ?? (isApiHealthy === false ? 'error' : lastSyncTime ? 'ready' : 'idle');
  const statusLabel = state === 'error' ? 'Data unavailable' : state === 'loading' ? 'Loading data' : state === 'ready' ? 'Data loaded' : 'Not synced';
  return (
   <header data-ui-contract="page-header" className="relative z-10 flex min-h-[72px] flex-wrap items-center justify-between gap-3 border border-border bg-surface-1 px-4 py-3 md:px-5">
   <div className="flex min-w-0 flex-1 items-center gap-3">
  <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-border bg-surface-1 rounded-none">
  <ConnectionTwoWay size={16} className="text-muted-foreground" />
  </div>
  <div className="flex min-w-0 flex-col justify-center">
  <h1 aria-label="RADIUS Session & Audit Center" className="truncate text-[18px] font-semibold leading-tight tracking-tight text-foreground" title="RADIUS Session & Audit Center">
  <span className="hidden sm:inline">RADIUS Session &amp; Audit Center</span><span className="sm:hidden">Session &amp; audit</span>
  </h1>
   <div className="mt-1 flex min-w-0 items-center gap-2 text-[10px] font-medium leading-none">
   <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", state === 'ready' ? "bg-emerald-500" : state === 'error' ? "bg-rose-500" : "bg-muted-foreground")} aria-hidden="true" />
   <span role="status" className="text-foreground-secondary">{statusLabel}</span>
   <span className="hidden text-muted-foreground sm:inline">· {scopeLabel}</span>
   <span className="hidden text-border-strong sm:inline" aria-hidden="true">|</span>
   <span className="hidden font-mono tabular-nums text-muted-foreground sm:inline">
  Sync: {lastSyncTime ? lastSyncTime.toLocaleTimeString() : 'Not synced'}
  </span>
  </div>
  </div>
  </div>

   <div className="flex shrink-0 flex-nowrap items-center justify-end gap-1.5">
  {showCleanup && (
  <Button
  type="button"
  variant="outline"
  size="sm"
  onClick={onCleanup}
  className="h-9 w-9 px-0 text-[11px] sm:w-auto sm:px-4"
  title="Reconcile stale sessions"
  aria-label="Reconcile stale sessions"
  >
  <Security size={15} />
  <span className="hidden md:inline">Reconcile</span>
  </Button>
  )}
  <Button
  type="button"
  variant="outline"
  size="sm"
  onClick={onExport}
  isLoading={isExporting}
  disabled={!canExport}
  className="h-9 w-9 px-0 text-[11px] sm:w-auto sm:px-4"
  title={exportDescription || exportLabel}
  aria-label={isExporting ? 'Exporting current view' : exportLabel}
  >
  <Download size={15} />
  <span className="hidden md:inline">{isExporting ? 'Exporting...' : 'Export'}</span>
  </Button>
  <Button
  type="button"
  variant="outline"
  size="sm"
  onClick={onRefresh}
  isLoading={isRefreshing}
  className="h-9 w-9 px-0 text-[11px] sm:w-auto sm:px-4"
   title="Refresh session data"
   aria-label="Refresh session data"
  >
  <Renew size={15} />
   <span className="hidden md:inline">Refresh</span>
  </Button>
   {showActiveCount && <div className="flex h-9 items-center border border-border bg-surface-1 px-2 sm:px-3" aria-label={activeSessionCount == null ? 'Active session count unavailable' : `${activeSessionCount} active sessions`}>
  <div className="flex flex-col items-end">
  <span className="text-[11px] font-semibold leading-none tabular-nums text-foreground-secondary">{activeSessionCount == null ? '—' : activeSessionCount.toLocaleString()}</span>
  <span className="mt-0.5 text-[8px] font-semibold leading-none text-muted-foreground">Active</span>
  </div>
  </div>}
  </div>
  </header>
  );
}
