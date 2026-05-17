// [2026-05-17] engineer@sistem.id
// CHANGE  : Replaced legacy heartbeat animation with standard Tailwind animate-pulse inside the API health indicator dot.
// REASON  : User requirement to remove legacy scaling animations and prioritize natural, professional visual pacing.
// IMPACT  : NAS control header status indicator.
// REF     : NOC-UI-PULSE-NATURAL

"use client";

import React from 'react';
import { cn } from '@/lib/utils';
import {
    Select,
    SelectTrigger,
    SelectValue,
    SelectContent,
    SelectItem
} from '@/components/ui/Select';
import {
    Add,
    Renew,
    Filter,
    Download,
    Search,
    Upload,
    Network_2
} from '@carbon/icons-react';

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
    // [2026-05-17] engineer@sistem.id
    // CHANGE  : Removed uppercase transformations from titles, badges, and buttons, and restored controls height to h-8.
    // REASON  : Operator requested to keep the header height enlarged but maintain standard button size (h-8) and standard casing (no uppercase).
    // IMPACT  : NasControlHeader.tsx layout and typography
    // REF     : NOC-HEADER-CLEANUP

    // [2026-05-17] engineer@sistem.id
    // CHANGE  : Replaced transparent select background with a solid uniform background matching the option dropdown.
    // REASON  : User reported '2 weird colors' in sync dropdown due to transparency blending and native option element styling.
    // IMPACT  : NasControlHeader.tsx sync cadence dropdown visual styling
    // REF     : none
    return (
        <header className="py-4 md:py-0 md:h-[64px] min-h-[60px] bg-[#111113] border-b border-zinc-800/60 px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 sticky top-0 z-50 shadow-xl shadow-black/30">
            <div className="flex items-center gap-6">
                <div className="flex items-center gap-4">
                    <div className="w-10 h-10 bg-zinc-900 border border-zinc-800 flex items-center justify-center rounded-[3px] shadow-inner transition-colors">
                        <Network_2 size={20} className="text-zinc-400" />
                    </div>
                    <div className="flex flex-col justify-center">
                        <h1 className="text-[15px] font-bold text-zinc-100 leading-none">
                            Nas Inventory
                        </h1>
                        <div className="flex items-center gap-2 mt-1.5">
                            <div className="flex items-center gap-1.5">
                                <div className={cn(
                                    "w-[5px] h-[5px] rounded-full transition-all duration-500",
                                    isApiHealthy
                                        ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)] animate-pulse"
                                        : "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.5)]"
                                )} />
                                <span className="text-[10px] text-zinc-300 font-semibold">
                                    {isApiHealthy ? 'Active' : 'Offline'}
                                </span>
                            </div>
                            <span className="text-zinc-700 font-bold text-[8px]">•</span>
                            <div className="flex items-center gap-1.5">
                                <span className="text-[10px] text-zinc-500 font-medium opacity-85">Last Sync</span>
                                <span className="text-[10px] text-zinc-200 font-mono font-bold tracking-tight">{lastSyncTime}</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto justify-start md:justify-end">
                <div className="relative flex items-center group w-full sm:w-auto">
                    <Search size={12} className="absolute left-2.5 text-zinc-400 group-focus-within:text-zinc-200 transition-colors" />
                    <input
                        type="text"
                        placeholder="Search NAS (IP, Identity, Vendor)..."
                        className="bg-zinc-950/70 border border-zinc-700/80 pl-7.5 pr-3 h-8 w-full sm:w-40 md:w-48 lg:w-56 text-[11px] text-zinc-100 placeholder:text-zinc-400/80 focus:outline-none focus:border-zinc-500 focus:bg-zinc-950 transition-all rounded-[3px] shadow-sm font-medium"
                        value={query}
                        onChange={(e) => onQueryChange(e.target.value)}
                    />
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                    <button
                        onClick={onFilterToggle}
                        className="h-8 px-3 bg-zinc-900/60 hover:bg-zinc-800/80 hover:text-zinc-100 hover:border-zinc-650 border border-zinc-800/80 text-zinc-300 transition-all flex items-center gap-1.5 text-[11px] font-medium rounded-[3px] whitespace-nowrap cursor-pointer shadow-sm"
                    >
                        <Filter size={14} className="text-zinc-400" />
                        <span className="hidden sm:inline">Filter</span>
                        {activeFilterCount > 0 && (
                            <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-emerald-500 text-[8px] font-bold text-zinc-950 leading-none">
                                {activeFilterCount}
                            </span>
                        )}
                    </button>

                    <div className="w-px h-4 bg-zinc-850 mx-0.5" />

                    <button
                        onClick={onRefresh}
                        className="h-8 px-2.5 bg-zinc-900/60 hover:bg-zinc-800/80 hover:text-zinc-100 hover:border-zinc-650 border border-zinc-800/80 text-zinc-300 transition-all flex items-center gap-1.5 text-[11px] font-medium rounded-[3px] cursor-pointer shadow-sm"
                    >
                        <Renew size={14} className={cn("text-zinc-400", isRefreshing && "animate-spin")} />
                        <span className="hidden sm:inline">Refresh</span>
                    </button>

                    <Select
                        value={refreshCadence}
                        onValueChange={(val) => onRefreshCadenceChange?.(val as never)}
                    >
                        <SelectTrigger className="h-8 w-24 bg-[#18181b] hover:bg-[#202024] hover:text-zinc-100 border border-zinc-800 text-zinc-300 text-[11px] font-medium rounded-[3px] focus:outline-none focus:border-zinc-700 focus:ring-0 focus:ring-offset-0 transition-all shadow-sm [&>svg]:hidden px-2.5 flex justify-center items-center">
                            <SelectValue placeholder="Sync" />
                        </SelectTrigger>
                        <SelectContent className="bg-[#18181b] border border-zinc-800 text-zinc-300 rounded-[3px] min-w-[96px] shadow-2xl">
                            <SelectItem value="30" className="pl-3 [&>span:first-child]:hidden hover:bg-zinc-800/80 hover:text-zinc-100 transition-colors cursor-pointer">30s Sync</SelectItem>
                            <SelectItem value="45" className="pl-3 [&>span:first-child]:hidden hover:bg-zinc-800/80 hover:text-zinc-100 transition-colors cursor-pointer">45s Sync</SelectItem>
                            <SelectItem value="60" className="pl-3 [&>span:first-child]:hidden hover:bg-zinc-800/80 hover:text-zinc-100 transition-colors cursor-pointer">60s Sync</SelectItem>
                        </SelectContent>
                    </Select>

                    <button
                        onClick={onExport}
                        className="h-8 px-2.5 bg-zinc-900/60 hover:bg-zinc-800/80 hover:text-zinc-100 hover:border-zinc-650 border border-zinc-800/80 text-zinc-300 transition-all flex items-center gap-1.5 text-[11px] font-medium rounded-[3px] cursor-pointer shadow-sm"
                    >
                        <Download size={14} className="text-zinc-400" />
                        <span className="hidden sm:inline">Export</span>
                    </button>

                    <button
                        onClick={onAddNas}
                        className="h-8 px-3 bg-zinc-200 hover:bg-white active:bg-zinc-100 text-zinc-950 text-[11px] font-bold flex items-center gap-1.5 transition-all active:scale-95 rounded-[3px] whitespace-nowrap shadow-[0_1px_5px_rgba(255,255,255,0.08)] border border-white/10 cursor-pointer"
                    >
                        <Add size={14} className="text-zinc-950" />
                        <span>Add NAS</span>
                    </button>

                    <button
                        onClick={onBatchImport}
                        className="h-8 px-2.5 bg-zinc-900/60 hover:bg-zinc-800/80 hover:text-zinc-100 hover:border-zinc-650 border border-zinc-800/80 text-zinc-300 transition-all flex items-center gap-1.5 rounded-[3px] text-[11px] font-medium cursor-pointer shadow-sm"
                    >
                        <Upload size={14} className="text-zinc-400" />
                        <span className="hidden sm:inline">Import</span>
                    </button>
                </div>
            </div>
        </header>
    );
}
