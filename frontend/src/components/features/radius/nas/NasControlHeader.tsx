// [2026-05-17] engineer@sistem.id
// CHANGE  : Swapped leading-none with leading-tight on page title to give descenders breathing room.
// REASON  : Satisfy user request ("sesuaikan lagi gap nya") to prevent subtext from colliding with title descenders after font resize.
// IMPACT  : NAS Control Header typography spacing.
// REF     : HEADER-TYPOGRAPHY-GAP

// [2026-05-17] engineer@sistem.id
// CHANGE  : Enlarged header container height slightly and increased title font size by 2px (to 15px).
// REASON  : Satisfy user request ("perbanyak sedikit header dan font utama tambah 2 px jagnan uppercase") for balanced and readable page header.
// IMPACT  : NAS Control Header visual structure.
// REF     : HEADER-RESIZING

// [2026-05-17] engineer@sistem.id
// CHANGE  : Standardized border radius of control buttons, dropdown, and search box from rounded-sm to rounded.
// REASON  : Satisfy "coba ke 2" (attempt 2 / round 2) design request for 4px level 2 rounding.
// IMPACT  : NAS Control Header layout, search input, actions, dropdowns.
// REF     : BORDER-RADIUS-HARMONIZATION-2

// [2026-05-17] engineer@sistem.id
// CHANGE  : Replaced BareMetalServer header icon with Network_2 to match the sidebar icon.
// REASON  : Satisfies user request ("pertama liat lah iconsiten itu") to align sidebar and page header iconography.
// IMPACT  : NAS header identity icon.
// REF     : none

// [2026-05-18] engineer@sistem.id
// CHANGE  : Removed search bar and filter button from header. Header is now identity + utility actions only.
// REASON  : Search/filter belong contextually above the table (proximity principle), not in the page header.
//           This keeps the header clean and follows Datadog/Grafana/UniFi NOC dashboard patterns.
// IMPACT  : NasControlHeader props interface — removed query, onQueryChange, onFilterToggle, activeFilterCount.
// REF     : NAS-SEARCH-CONTEXTUAL-PLACEMENT

// [2026-05-18] engineer@sistem.id
// CHANGE  : Standardized import/export button icons in NasControlHeader to use official Carbon DocumentImport and DocumentExport.
// REASON  : Satisfies user request for adjusted import/export icons, aligning with modern enterprise data registry guidelines.
// IMPACT  : NAS Control Header layout, action buttons, and icons.
// REF     : NAS-ICON-REFINEMENT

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
        <header className="h-14 bg-[#111113] border-b border-zinc-800/50 px-4 md:px-5 flex items-center justify-between sticky top-0 z-50 shadow-lg shadow-black/20">
            {/* Left: Identity & Status */}
            <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 md:w-9 md:h-9 bg-zinc-900 border border-zinc-800 flex items-center justify-center rounded shadow-inner shrink-0">
                    <IconServer size={16} className="text-zinc-400" />
                </div>
                <div className="flex flex-col justify-center min-w-0">
                    <h1 className="text-[14px] md:text-[15px] font-bold text-zinc-200 tracking-tight leading-tight truncate">
                        NAS Management
                    </h1>
                    <div className="hidden sm:flex items-center gap-2 mt-0.5">
                        <div className="flex items-center gap-1.5">
                            <div className={cn(
                                "w-1 h-1 rounded-full transition-all duration-500",
                                isApiHealthy 
                                    ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)] animate-heartbeat" 
                                    : "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.5)]"
                            )} />
                            <span className="text-[9px] text-zinc-400 font-semibold tracking-tight">
                                {isApiHealthy ? 'Active' : 'Offline'}
                            </span>
                        </div>
                        <span className="text-zinc-800 font-bold text[8px]">•</span>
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
                    onClick={onRefresh}
                    className="h-8 w-8 sm:w-auto sm:px-2.5 text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 border border-zinc-700 transition-all flex items-center justify-center gap-1.5 text-[11px] font-medium rounded"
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
                            className="h-8 w-auto min-w-[70px] bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 text-[11px] font-bold px-2 rounded focus:outline-none focus:border-zinc-500 transition-colors cursor-pointer justify-between gap-1.5"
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
                    onClick={onExport}
                    className="hidden sm:flex h-8 px-2.5 text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 border border-zinc-700 transition-all items-center gap-1.5 text-[11px] font-medium rounded"
                    title="Export registry"
                >
                    <Export size={15} />
                    <span className="hidden md:inline">Export</span>
                </button>

                <button 
                    onClick={onBatchImport}
                    className="hidden sm:flex h-8 px-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 items-center gap-1.5 transition-all border border-zinc-700/50 rounded text-[11px] font-medium"
                    title="Batch Import NAS"
                >
                    <Import size={15} />
                    <span className="hidden md:inline">Import</span>
                </button>

                <button 
                    onClick={onAddNas}
                    className="h-8 px-2.5 md:px-3 bg-zinc-200 hover:bg-white text-zinc-950 text-[11px] font-bold flex items-center gap-1.5 transition-all active:scale-95 rounded whitespace-nowrap shadow-[0_0_10px_rgba(255,255,255,0.1)] hover:shadow-[0_0_20px_rgba(255,255,255,0.2)]"
                >
                    <Plus size={15} />
                    <span>Add NAS</span>
                </button>
            </div>
        </header>
    );
}
