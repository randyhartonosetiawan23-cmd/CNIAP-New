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

"use client";

import React from 'react';
import { cn } from '@/lib/utils';
import { 
    Add as Plus, 
    Renew as Refresh, 
    Filter, 
    Download,
    Search,
    Catalog as Import,
    Network_2 as IconServer
} from '@carbon/icons-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/Select';

// OperationalMicroPanel removed as it's not currently used in the 3-zone layout

interface NasControlHeaderProps {
    query: string;
    onQueryChange: (q: string) => void;
    onAddNas: () => void;
    onBatchImport: () => void;
    onRefresh: () => void;
    onExport: () => void;
    onFilterToggle: () => void;
    isApiHealthy: boolean;
    lastSyncTime: string;
    isRefreshing?: boolean;
    activeFilterCount?: number;
    refreshCadence?: '30' | '45' | '60';
    onRefreshCadenceChange?: (c: '30' | '45' | '60') => void;
}

export function NasControlHeader({
    query,
    onQueryChange,
    onAddNas,
    onBatchImport,
    onRefresh,
    onExport,
    onFilterToggle,
    isApiHealthy,
    lastSyncTime,
    isRefreshing = false,
    activeFilterCount = 0,
    refreshCadence = '30',
    onRefreshCadenceChange
}: NasControlHeaderProps) {
    return (
        <header className="h-16 min-h-[64px] bg-[#111113] border-b border-zinc-800/50 px-5 flex items-center justify-between sticky top-0 z-50 shadow-lg shadow-black/20">
            {/* Left: Identity & Status */}
            <div className="flex items-center gap-6">
                <div className="flex items-center gap-3">
                    <div className="w-9 h-9 bg-zinc-900 border border-zinc-800 flex items-center justify-center rounded shadow-inner group-hover:border-zinc-700 transition-colors">
                        <IconServer size={18} className="text-zinc-400" />
                    </div>
                    <div className="flex flex-col justify-center">
                        <h1 className="text-[15px] font-bold text-zinc-200 tracking-tight leading-tight">
                            NAS Management
                        </h1>
                        <div className="flex items-center gap-2 mt-1">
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
                            <span className="text-zinc-800 font-bold text-[8px]">•</span>
                            <div className="flex items-center gap-1">
                                <span className="text-[8px] text-zinc-400 font-bold tracking-tighter opacity-80">Sync</span>
                                <span className="text-[9px] text-zinc-100 font-mono font-bold tracking-tight">{lastSyncTime}</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Right: Search & Actions */}
            <div className="flex items-center gap-2">
                <div className="relative flex items-center group">
                    <Search size={14} className="absolute left-2.5 text-zinc-600 group-focus-within:text-zinc-400 transition-colors" />
                    <input 
                        type="text" 
                        placeholder="Search NAS (IP, Identity, Vendor)..." 
                        className="bg-zinc-900/80 border border-zinc-800 pl-7 pr-3 h-8 w-40 md:w-48 lg:w-56 text-[11px] text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-zinc-700 focus:bg-zinc-900 transition-all rounded"
                        value={query}
                        onChange={(e) => onQueryChange(e.target.value)}
                    />
                </div>

                <div className="flex items-center gap-1.5">
                    <button 
                        onClick={onFilterToggle}
                        className="h-8 px-3 text-zinc-300 hover:text-zinc-100 hover:bg-zinc-800 border border-zinc-700 transition-all flex items-center gap-1.5 text-[11px] font-medium rounded whitespace-nowrap"
                    >
                        <Filter size={16} className="text-zinc-400" />
                        <span className="hidden sm:inline">Filter</span>
                        {activeFilterCount > 0 && (
                            <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-emerald-500 text-[8px] font-bold text-zinc-950 leading-none">
                                {activeFilterCount}
                             </span>
                        )}
                    </button>

                    <div className="w-px h-4 bg-zinc-800 mx-0.5" />

                    <button 
                        onClick={onRefresh}
                        className="h-8 px-2.5 text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 border border-zinc-700 transition-all flex items-center gap-1.5 text-[11px] font-medium rounded"
                        title="Refresh"
                    >
                        <Refresh size={16} className={cn(isRefreshing && "animate-spin")} />
                        <span className="hidden sm:inline">Refresh</span>
                    </button>

                    <Select
                        value={refreshCadence}
                        onValueChange={(val) => onRefreshCadenceChange?.(val as '30' | '45' | '60')}
                    >
                        <SelectTrigger 
                            className="h-8 w-[78px] bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 text-[11px] font-medium px-2 rounded focus:outline-none focus:border-zinc-500 transition-colors cursor-pointer justify-between [&>svg]:hidden"
                            title="Real-time Telemetry Refresh Cadence"
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-zinc-950 border border-zinc-800 rounded min-w-[78px] w-[var(--radix-select-trigger-width)] shadow-2xl">
                            <SelectItem value="30" className="text-[10px] font-bold py-1.5 pl-2 pr-2 [&>span:first-child]:hidden rounded">30s Sync</SelectItem>
                            <SelectItem value="45" className="text-[10px] font-bold py-1.5 pl-2 pr-2 [&>span:first-child]:hidden rounded">45s Sync</SelectItem>
                            <SelectItem value="60" className="text-[10px] font-bold py-1.5 pl-2 pr-2 [&>span:first-child]:hidden rounded">60s Sync</SelectItem>
                        </SelectContent>
                    </Select>

                    <button 
                        onClick={onExport}
                        className="h-8 px-2.5 text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 border border-zinc-700 transition-all flex items-center gap-1.5 text-[11px] font-medium rounded"
                        title="Export registry"
                    >
                        <Download size={16} />
                        <span className="hidden sm:inline">Export</span>
                    </button>

                    <button 
                        onClick={onAddNas}
                        className="h-8 px-3 bg-zinc-200 hover:bg-white text-zinc-950 text-[11px] font-bold flex items-center gap-1.5 transition-all active:scale-95 rounded whitespace-nowrap shadow-[0_0_10px_rgba(255,255,255,0.1)] hover:shadow-[0_0_20px_rgba(255,255,255,0.2)]"
                    >
                        <Plus size={16} />
                        <span>Add NAS</span>
                    </button>

                    <button 
                        onClick={onBatchImport}
                        className="h-8 px-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 flex items-center gap-1.5 transition-all border border-zinc-700/50 rounded text-[11px] font-medium"
                        title="Batch Import NAS"
                    >
                        <Import size={16} />
                        <span className="hidden sm:inline">Import</span>
                    </button>
                </div>
            </div>
        </header>
    );
}
