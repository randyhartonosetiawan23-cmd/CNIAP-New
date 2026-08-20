// [2026-08-18] Antigravity
// CHANGE : Polished enterprise control header typography, spacing, and utility action affordances.
// REASON : Maintain visual ergonomics and consistency with the modern NOC dashboard standard.
// IMPACT : NasControlHeader layout and status presentation.
// REF : NAS-HEADER-POLISH-2026-08-18

// [DATE: 2026-07-12] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Aligned the NAS header icon geometry with the NAS baseline radius scale.
// REASON  : The page header used a softer rounded-md icon block while the NAS baseline uses flat technical rounded controls.
// IMPACT  : NAS inventory header geometry only.
// REF     : NAS-UI-BASELINE-2026-07-12

// [2026-07-06] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Converted NAS page control header back to normal document flow and kept 56px enterprise control height.
// REASON  : Sticky sub-header overlaid the observability cards, hiding KPI titles and making the first row look clipped.
// IMPACT  : NAS Inventory page header stacking, spacing, and KPI card readability.
// REF     : NAS-HEADER-STACKING-FIX-2026-07-06

// [2026-05-17] engineer@sistem.id
// CHANGE : Swapped leading-none with leading-tight on page title to give descenders breathing room.
// REASON : Satisfy user request ("sesuaikan lagi gap nya") to prevent subtext from colliding with title descenders after font resize.
// IMPACT : NAS Control Header typography spacing.
// REF : HEADER-TYPOGRAPHY-GAP

// [2026-05-17] engineer@sistem.id
// CHANGE : Enlarged header container height slightly and increased title font size by 2px (to 15px).
// REASON : Satisfy user request ("perbanyak sedikit header dan font utama tambah 2 px jagnan") for balanced and readable page header.
// IMPACT : NAS Control Header visual structure.
// REF : HEADER-RESIZING

// [2026-05-17] engineer@sistem.id
// CHANGE : Standardized border radius of control buttons, dropdown, and search box from rounded-sm to rounded.
// REASON : Satisfy "coba ke 2" (attempt 2 / round 2) design request for 4px level 2 rounding.
// IMPACT : NAS Control Header layout, search input, actions, dropdowns.
// REF : BORDER-RADIUS-HARMONIZATION-2

// [2026-05-17] engineer@sistem.id
// CHANGE : Replaced BareMetalServer header icon with Network_2 to match the sidebar icon.
// REASON : Satisfies user request ("pertama liat lah iconsiten itu") to align sidebar and page header iconography.
// IMPACT : NAS header identity icon.
// REF : none

// [2026-05-18] engineer@sistem.id
// CHANGE : Removed search bar and filter button from header. Header is now identity + utility actions only.
// REASON : Search/filter belong contextually above the table (proximity principle), not in the page header.
// This keeps the header clean and follows Datadog/Grafana/UniFi NOC dashboard patterns.
// IMPACT : NasControlHeader props interface — removed query, onQueryChange, onFilterToggle, activeFilterCount.
// REF : NAS-SEARCH-CONTEXTUAL-PLACEMENT

// [2026-05-18] engineer@sistem.id
// CHANGE : Standardized import/export button icons in NasControlHeader to use official Carbon DocumentImport and DocumentExport.
// REASON : Satisfies user request for adjusted import/export icons, aligning with modern enterprise data registry guidelines.
// IMPACT : NAS Control Header layout, action buttons, and icons.
// REF : NAS-ICON-REFINEMENT

// [2026-05-25] engineer@sistem.id
// CHANGE : Refined NAS header copy, status language, and surface treatment for enterprise NOC/Admin use.
// REASON : Make the page purpose immediately recognizable while avoiding decorative glow-heavy chrome.
// IMPACT : NAS Control Header identity, status readability, and action button accessibility.
// REF : NAS-ENTERPRISE-WORKSPACE-2026-05-25

// [2026-05-25] Codex
// CHANGE : Tightened header spacing, state chips, and action affordances for faster NOC scanning on small and large screens.
// REASON : Keep the registry header readable as a single operational control bar instead of a decorative banner.
// IMPACT : NasControlHeader identity, sync status, and action controls.
// REF : NAS-HEADER-ENTERPRISE-POLISH-2026-05-25

"use client";

import React from 'react';
import { cn } from '@/lib/utils';
import { 
 Add as Plus, 
 Renew as Refresh, 
 DocumentExport as Export,
 DocumentImport as Import,
 Network_2 as IconServer
} from '@carbon/icons-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/Select';

interface NasControlHeaderProps {
 onAddNas: () => void;
 onBatchImport: () => void;
 onRefresh: () => void;
 onExport: () => void;
 isApiHealthy: boolean;
 lastSyncTime: string;
 isRefreshing?: boolean;
 refreshCadence?: '30' | '45' | '60';
 onRefreshCadenceChange?: (c: '30' | '45' | '60') => void;
}

export function NasControlHeader({
 onAddNas,
 onBatchImport,
 onRefresh,
 onExport,
 isApiHealthy,
 lastSyncTime,
 isRefreshing = false,
 refreshCadence = '30',
 onRefreshCadenceChange
}: NasControlHeaderProps) {

  return (
    <header className="relative z-10 flex h-14 items-center justify-between border-b border-zinc-800/80 bg-[#0d0e12] px-3 md:px-4">
      {/* Left: Identity & Status */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="h-9 w-9 bg-zinc-900 border border-zinc-800/80 flex items-center justify-center rounded shrink-0">
          <IconServer size={16} className="text-zinc-400" />
        </div>
        <div className="flex flex-col justify-center min-w-0">
          <h1 className="text-[14px] font-bold text-zinc-100 tracking-tight leading-none truncate">
            NAS Inventory
          </h1>
          <div className="hidden sm:flex items-center gap-2 mt-0.5">
            <span className="text-[10px] text-zinc-400 font-medium leading-none">
              RADIUS access nodes and telemetry registry
            </span>
            <span className="text-zinc-700 text-[9px] leading-none">|</span>
            <div className="flex items-center gap-1.5 leading-none">
              <span className={cn(
                "w-1.5 h-1.5 rounded-full shrink-0",
                isApiHealthy ? "bg-emerald-500" : "bg-rose-500"
              )} />
              <span className="text-[10px] text-zinc-300 font-medium leading-none">
                {isApiHealthy ? 'API active' : 'API offline'}
              </span>
            </div>
            <span className="text-zinc-700 text-[9px] leading-none">|</span>
            <span className="text-[10px] text-zinc-400 font-mono tabular-nums leading-none">{lastSyncTime}</span>
          </div>
        </div>
      </div>

      {/* Right: Utility Actions */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button 
          type="button"
          onClick={onRefresh}
          className="inline-flex h-9 w-9 items-center justify-center gap-1.5 rounded border border-zinc-800/80 bg-zinc-900 px-2.5 text-[11px] font-medium text-zinc-400 transition-colors hover:border-zinc-700 hover:bg-zinc-800 hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 sm:w-auto"
          title="Refresh NAS registry"
          aria-label="Refresh NAS registry"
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
              className="h-9 w-auto min-w-[60px] border border-zinc-800/80 bg-zinc-900 hover:bg-zinc-800 text-zinc-400 text-[11px] font-medium px-2 rounded transition-colors cursor-pointer justify-between gap-1.5"
              title="UI refresh cadence"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-zinc-950 border border-zinc-800 rounded min-w-[78px] w-[var(--radix-select-trigger-width)] shadow-2xl">
              <SelectItem value="30" className="text-[11px] font-bold [&>span:first-child]:hidden pl-2 pr-2">30s</SelectItem>
              <SelectItem value="45" className="text-[11px] font-bold [&>span:first-child]:hidden pl-2 pr-2">45s</SelectItem>
              <SelectItem value="60" className="text-[11px] font-bold [&>span:first-child]:hidden pl-2 pr-2">60s</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <button 
          type="button"
          onClick={onExport}
          className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded border border-zinc-800/80 bg-zinc-900 px-2.5 text-[11px] font-medium text-zinc-400 transition-colors hover:border-zinc-700 hover:bg-zinc-800 hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
          title="Export registry"
          aria-label="Export registry"
        >
          <Export size={15} />
          <span className="hidden md:inline">Export</span>
        </button>

        <button 
          type="button"
          onClick={onBatchImport}
          className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded border border-zinc-800/80 bg-zinc-900 px-2.5 text-[11px] font-medium text-zinc-300 transition-colors hover:border-zinc-700 hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
          title="Batch import NAS"
          aria-label="Batch import NAS"
        >
          <Import size={15} />
          <span className="hidden md:inline">Import</span>
        </button>

        <button 
          type="button"
          onClick={onAddNas}
          className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded bg-sky-500 hover:bg-sky-400 active:bg-sky-600 px-3 text-[11px] font-semibold text-zinc-950 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 shadow-sm"
        >
          <Plus size={15} />
          <span>Add NAS</span>
        </button>
      </div>
    </header>
  );
}
