// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize Users header button semantics and visible keyboard focus affordances.
// REASON  : Legacy identity controls lacked explicit button types, accessible compact labels, and the shared focus-ring contract.
// IMPACT  : Users header interaction accessibility only; action handlers and data flow are unchanged.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-20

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

// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Adopt the shared operational page-header geometry for the identity registry.
// REASON  : The registry retained a bespoke sticky toolbar that diverged from other route headers.
// IMPACT  : Identity header presentation only; actions and data flow are unchanged.
// REF     : UI-CONSISTENCY-CONTRACT-2026-09-16

// [2026-07-06] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Swapped sticky top-0 with dynamic sticky top-[52px] when isTheaterMode is false (or top-0 when true).
// REASON  : Prevent page sub-header from overlapping and covering the global sticky header when scrolled.
// IMPACT  : RADIUS Users page control header sticky positioning and layout stacking.
// REF     : none

// [2026-05-18] engineer@sistem.id
// CHANGE : Standardized header height (h-14), clean utility actions, and removed inline search/filter to match NasControlHeader.
// REASON : User request: complete parity end-to-end between NAS and Users workspaces. Contextual search/filter is now inside the table toolbar.
// IMPACT : RADIUS Users control header layout and props.
// REF : NOC-OPERATIONAL-REDSIGN, WINBOX-UX-REDESIGN, NAS-SEARCH-CONTEXTUAL-PLACEMENT

"use client";

import React from 'react';
import { cn } from '@/lib/utils';
import { 
 Add as Plus, 
 Renew as Refresh, 
 DocumentExport as Export,
 DocumentImport as Import,
 UserMultiple as IconUsers
} from '@/lib/icons/carbon';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/Select';

interface UserControlHeaderProps {
 onAddUser: () => void;
 onBatchImport: () => void;
 onRefresh: () => void;
 onExport: () => void;
 isApiHealthy: boolean;
 lastSyncTime: string;
 isRefreshing?: boolean;
 refreshCadence?: '30' | '45' | '60';
 onRefreshCadenceChange?: (c: '30' | '45' | '60') => void;
}

export function UserControlHeader({
 onAddUser,
 onBatchImport,
 onRefresh,
 onExport,
 isApiHealthy,
 lastSyncTime,
 isRefreshing = false,
 refreshCadence = '30',
 onRefreshCadenceChange
}: UserControlHeaderProps) {
 return (
 <header data-ui-contract="page-header" className="relative z-10 flex min-h-[72px] items-center justify-between gap-4 border border-zinc-800 bg-zinc-900 px-4 py-4 md:px-5">
 {/* Left: Identity & Status */}
 <div className="flex items-center gap-2.5 min-w-0">
 <div className="w-8 h-8 md:w-9 md:h-9 bg-zinc-900 border border-zinc-800 flex items-center justify-center rounded shadow-inner shrink-0">
 <IconUsers size={16} className="text-zinc-400" />
 </div>
 <div className="flex flex-col justify-center min-w-0">
 <h1 className="text-[14px] md:text-[15px] font-bold text-zinc-200 tracking-tight leading-tight truncate">
 Identity Management
 </h1>
 <div className="hidden sm:flex items-center gap-2 mt-0.5">
 <div className="flex items-center gap-1.5">
 <div className={cn(
 "w-1 h-1 rounded-full transition-colors duration-500",
 isApiHealthy 
 ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)] animate-heartbeat" 
 : "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.5)]"
 )} />
 <span className="text-[9px] text-zinc-400 font-semibold tracking-tight">
 {isApiHealthy ? 'Active' : 'Offline'}
 </span>
 </div>
 <span className="text-zinc-800 font-bold text-[8px]">•</span>
 <div className="flex items-center gap-1">
 <span className="text-[8px] text-zinc-400 font-bold tracking-tighter opacity-80">Sync</span>
 <span className="text-[9px] text-zinc-100 font-mono font-bold tracking-tight">{lastSyncTime}</span>
 </div>
 </div>
 </div>
 </div>

 {/* Right: Utility Actions */}
 <div className="flex items-center gap-1.5 shrink-0">
  <button
  type="button"
  aria-label="Refresh identity registry"
  onClick={onRefresh}
  className="h-8 w-8 sm:w-auto sm:px-2.5 text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 border border-zinc-700 transition-colors flex items-center justify-center gap-1.5 text-[11px] font-medium rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
 title="Refresh"
 >
 <Refresh size={15} className={cn(isRefreshing && "animate-spin [animation-direction:reverse]")} />
 <span className="hidden md:inline">Refresh</span>
 </button>

 <div className="hidden sm:block">
 <Select
 value={refreshCadence}
 onValueChange={(val) => onRefreshCadenceChange?.(val as '30' | '45' | '60')}
 >
  <SelectTrigger
  className="h-8 w-auto min-w-[70px] bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 text-[11px] font-bold px-2 rounded focus:outline-none focus:border-zinc-500 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background transition-colors cursor-pointer justify-between gap-1.5"
 title="Sync cadence"
 >
 <SelectValue />
 </SelectTrigger>
 <SelectContent className="bg-zinc-950 border border-zinc-800 rounded min-w-[78px] w-[var(--radix-select-trigger-width)] shadow-2xl">
 <SelectItem value="30" className="text-[11px] font-bold [&>span:first-child]:hidden pl-2 pr-2">30s Sync</SelectItem>
 <SelectItem value="45" className="text-[11px] font-bold [&>span:first-child]:hidden pl-2 pr-2">45s Sync</SelectItem>
 <SelectItem value="60" className="text-[11px] font-bold [&>span:first-child]:hidden pl-2 pr-2">60s Sync</SelectItem>
 </SelectContent>
 </Select>
 </div>

  <button
  type="button"
  aria-label="Export identities"
  onClick={onExport}
  className="hidden sm:flex h-8 px-2.5 text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 border border-zinc-700 transition-colors items-center gap-1.5 text-[11px] font-medium rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
 title="Export vault"
 >
 <Export size={15} />
 <span className="hidden md:inline">Export</span>
 </button>

  <button
  type="button"
  aria-label="Batch import identities"
  onClick={onBatchImport}
  className="hidden sm:flex h-8 px-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 items-center gap-1.5 transition-colors border border-zinc-700/50 rounded text-[11px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
 title="Batch Import Identities"
 >
 <Import size={15} />
 <span className="hidden md:inline">Import</span>
 </button>

  <button
  type="button"
  aria-label="Add identity"
  onClick={onAddUser}
  className="h-8 px-2.5 md:px-3 bg-zinc-200 hover:bg-white text-zinc-950 text-[11px] font-bold flex items-center gap-1.5 transition-colors rounded whitespace-nowrap shadow-[0_0_10px_rgba(255,255,255,0.1)] hover:shadow-[0_0_20px_rgba(255,255,255,0.2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
 >
 <Plus size={15} />
 <span>Add Identity</span>
 </button>
 </div>
 </header>
 );
}
