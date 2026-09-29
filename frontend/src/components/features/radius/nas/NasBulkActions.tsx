// [DATE: 2026-09-23] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Harmonize NasBulkActions tray surface and typography with enterprise tokens.
// REASON  : Eliminate hardcoded zinc text tokens and raise contrast of selected-device count and controls.
// IMPACT  : NAS bulk selection tray presentation, surface contrast, and readability.
// REF     : NAS-UIX-POLISH-ENTERPRISE-2026-09-23

// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Align the NAS bulk action tray with the shared neutral control baseline.
// REASON  : Selection actions used a separate surface and lacked consistent keyboard focus treatment.
// IMPACT  : Bulk action presentation only; permission gating, selection clearing, and mutation handlers remain unchanged.
// REF     : UI-UX-NAS-BASELINE-2026-09-18

// [DATE: 2026-07-12] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Reduced decorative bulk-action chrome for the NAS enterprise baseline.
// REASON  : The fixed bulk bar used glass/shadow emphasis that competed with primary workspace data.
// IMPACT  : NAS bulk action bar surface treatment only.
// REF     : NAS-UI-BASELINE-2026-07-12

// [2026-05-17] engineer@sistem.id
// CHANGE : Standardized border radius of modal dialogs, inputs, checkboxes, panels, buttons, and badges from rounded-sm/rounded-t-sm to rounded/rounded-t.
// REASON : Satisfy "coba ke 2" (attempt 2 / round 2) design request for 4px level 2 rounding.
// IMPACT : NAS operational view, forms, detail views, and bulk actions.
// REF : BORDER-RADIUS-HARMONIZATION-2

// [2026-05-17] engineer@sistem.id
// CHANGE : Swapped Tabler icons for IBM Carbon icons.
// REASON : Satisfy user requirements for premium IBM Carbon aesthetics and avoid styling mismatch.
// IMPACT : NAS operational bulk action footer aesthetics.
// REF : none

// [2026-05-25] engineer@sistem.id
// CHANGE : Reworked NAS bulk action bar into a cleaner, lower-noise enterprise control strip.
// REASON : Make mass actions easier to scan and reduce accidental ambiguity when multiple devices are selected.
// IMPACT : NAS bulk selection workflow, destructive action clarity, and mobile responsiveness.
// REF : NAS-ENTERPRISE-BULK-ACTIONS-2026-05-25

// [2026-05-25] Codex
// CHANGE : Expanded the bulk action bar into a clearer responsive control strip with stronger selection feedback.
// REASON : Make mass actions easier to understand on first glance and reduce accidental destructive clicks.
// IMPACT : NasBulkActions visual hierarchy, mobile layout, and action copy.
// REF : NAS-BULK-ACTIONS-POLISH-2026-05-25

// ============================================================
// CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-03] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Gate NAS bulk mutation controls by the authenticated write permission.
// REASON      : Read-only operators may clear selection but must not enable, disable, or decommission NAS assets.
// RISK        : Client permission state may be stale; the backend remains the authoritative authorization boundary.
// MITIGATION  : Fail closed when permission data is absent and preserve selection clearing for safe navigation.
// TESTING     : Read-only bulk-action visibility regression tests.
// APPROVAL    : Pending repository review.
// REF         : NAS-PROBE-RBAC-2026-09-03
// ============================================================

"use client";

import React, { useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { 
 CheckmarkFilled as CheckCircle, 
 Play as Power, 
 StopFilled as PowerOff, 
 TrashCan as Trash2, 
 Close 
} from '@/lib/icons/carbon';

interface NasBulkActionsProps {
 selectedCount: number;
 onAction: (action: 'enable' | 'disable' | 'delete') => void;
 onClear: () => void;
 loading?: boolean;
}

export function NasBulkActions({ selectedCount, onAction, onClear, loading = false }: NasBulkActionsProps) {
 const { hasPermission } = useAuth();
 const canWrite = hasPermission('radius:write');

 useEffect(() => {
 const handleKeyDown = (e: KeyboardEvent) => {
 if (e.key === 'Escape' && selectedCount > 0) {
 onClear();
 }
 };
 document.addEventListener('keydown', handleKeyDown);
 return () => document.removeEventListener('keydown', handleKeyDown);
 }, [selectedCount, onClear]);

 return (
 <>
 {selectedCount > 0 && (
  <div className="fixed bottom-0 left-0 right-0 z-50 border-t border-border bg-surface-1 shadow-panel-soft">
 <div className="flex flex-col gap-3 px-4 py-3 sm:px-6 sm:py-4 lg:flex-row lg:items-center lg:justify-between">
 <div className="flex items-start gap-3 min-w-0" aria-live="polite">
 <div className="flex items-center justify-center w-9 h-9 shrink-0 rounded-none border border-emerald-500/20 bg-emerald-500/10 text-emerald-400">
 {loading ? (
 <div className="w-3.5 h-3.5 border-2 border-emerald-400 border-t-transparent animate-spin" />
 ) : (
 <CheckCircle size={16} className="stroke-[2.5px]" />
 )}
 </div>
 <div className="min-w-0">
 <div className="flex items-center gap-2 flex-wrap">
 <span className="font-mono text-[14px] font-semibold text-foreground tabular-nums tracking-tighter">
 {selectedCount.toString().padStart(2, '0')}
 </span>
 <span className="text-[10px] font-semibold text-foreground-secondary">
 {selectedCount === 1 ? 'Device selected' : 'Devices selected'}
 </span>
 </div>
 <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">
 Apply a bulk action to the selected NAS registry items.
 </p>
 </div>
 </div>

 <div className="flex flex-col gap-2 sm:flex-row sm:items-center lg:justify-end">
 {canWrite && (
  <div className="grid grid-cols-1 gap-2 rounded-none border border-border bg-surface-1 p-1 sm:grid-cols-3">
 <button
 type="button"
 disabled={loading}
   className="inline-flex items-center justify-center gap-2 rounded-none px-3 py-2 text-[10px] font-semibold text-foreground-secondary transition-colors hover:bg-surface-highlight hover:text-foreground disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
 onClick={() => onAction('enable')}
 aria-label="Enable RADIUS client on selected devices"
 title="Enable RADIUS client activation"
 >
  <Power size={14} className="text-emerald-500" />
 <span>Enable</span>
 </button>
 <button
 type="button"
 disabled={loading}
   className="inline-flex items-center justify-center gap-2 rounded-none px-3 py-2 text-[10px] font-semibold text-foreground-secondary transition-colors hover:bg-surface-highlight hover:text-foreground disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
 onClick={() => onAction('disable')}
 aria-label="Disable RADIUS client on selected devices"
 title="Disable RADIUS client activation"
 >
  <PowerOff size={14} className="text-amber-500" />
 <span>Disable</span>
 </button>
 <button
 type="button"
 disabled={loading}
   className="inline-flex items-center justify-center gap-2 rounded-none px-3 py-2 text-[10px] font-semibold text-foreground-secondary transition-colors hover:bg-rose-500/10 hover:text-foreground disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
 onClick={() => onAction('delete')}
 aria-label={`Decommission ${selectedCount} selected devices`}
 >
  <Trash2 size={14} className="text-rose-500" />
 <span>Decommission</span>
 </button>
 </div>
 )}

 <button
 type="button"
 disabled={loading}
  className="inline-flex items-center justify-center gap-2 rounded-none border border-border bg-surface-0 px-3 py-2 text-[10px] font-semibold text-muted-foreground transition-colors hover:border-border-strong hover:text-foreground disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
 onClick={onClear}
 aria-label="Clear selected devices" title="Clear selection"
 >
 <Close size={14} />
 <span>Clear selection</span>
 </button>
 </div>
 </div>
 </div>
 )}
 </>
 );
}
