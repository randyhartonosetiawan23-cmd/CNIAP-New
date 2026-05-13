// [2026-05-09] Antigravity
// CHANGE  : Created NasControlHeader component with 3-zone operational structure
// REASON  : Implement infrastructure-grade command header inspired by WinBox, UniFi, and Splunk
// IMPACT  : NAS Page Header UX
// REF     : NOC-OPERATIONAL-REDSIGN

"use client";

import React from 'react';
import { cn } from '@/lib/utils';
import { 
    IconPlus as Plus, 
    IconRefresh as Refresh, 
    IconFilter as Filter, 
    IconDownload as Download,
    IconSearch as Search,
    IconDatabaseImport as Import,
    IconServer
} from '@tabler/icons-react';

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
        <header className="h-14 min-h-[56px] bg-[#111113] border-b border-zinc-800/50 px-5 flex items-center justify-between sticky top-0 z-50 shadow-lg shadow-black/20">
            {/* Left: Identity & Status */}
            <div className="flex items-center gap-6">
                <div className="flex items-center gap-3">
                    <div className="w-9 h-9 bg-zinc-900 border border-zinc-800 flex items-center justify-center rounded-sm shadow-inner group-hover:border-zinc-700 transition-colors">
                        <IconServer size={18} className="text-zinc-400" />
                    </div>
                    <div className="flex flex-col justify-center">
                        <h1 className="text-[13px] font-bold text-zinc-200 tracking-tight leading-none">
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
                    <Search size={12} className="absolute left-2.5 text-zinc-600 group-focus-within:text-zinc-400 transition-colors" />
                    <input 
                        type="text" 
                        placeholder="Search NAS (IP, Identity, Vendor)..." 
                        className="bg-zinc-900/80 border border-zinc-800 pl-7 pr-3 h-8 w-32 md:w-40 lg:w-48 xl:w-56 text-[11px] text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-zinc-700 focus:bg-zinc-900 transition-all rounded-none"
                        value={query}
                        onChange={(e) => onQueryChange(e.target.value)}
                        aria-label="Search NAS inventory"
                    />
                </div>

                <div className="flex items-center gap-1.5">
                    <button 
                        onClick={onFilterToggle}
                        className="h-8 px-2 sm:px-3 text-zinc-300 hover:text-zinc-100 hover:bg-zinc-800 border border-zinc-700 transition-all flex items-center gap-1.5 text-[11px] font-medium rounded-sm whitespace-nowrap"
                        aria-label="Toggle advanced filters"
                        aria-expanded={isApiHealthy}
                    >
                        <Filter size={16} className="text-zinc-400" aria-hidden="true" />
                        <span className="hidden sm:inline">Filter</span>
                        {activeFilterCount > 0 && (
                            <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-emerald-500 text-[8px] font-bold text-zinc-950 leading-none" aria-label={`${activeFilterCount} active filters`}>
                                {activeFilterCount}
                            </span>
                        )}
                    </button>

                    <div className="w-px h-4 bg-zinc-800 mx-0.5 hidden sm:block" />

                    <button 
                        onClick={onRefresh}
                        className="h-8 px-2 text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 border border-zinc-700 transition-all flex items-center gap-1.5 text-[11px] font-medium rounded-sm"
                        title="Refresh"
                        aria-label="Refresh NAS inventory"
                        aria-busy={isRefreshing}
                    >
                        <Refresh size={16} className={cn(isRefreshing && "animate-spin")} aria-hidden="true" />
                        <span className="hidden sm:inline">Refresh</span>
                    </button>

                    <select
                        value={refreshCadence}
                        onChange={(e) => onRefreshCadenceChange?.(e.target.value as never)}
                        className="h-8 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 text-[11px] font-medium px-2 rounded-sm focus:outline-none focus:border-zinc-500 transition-colors cursor-pointer hidden md:block"
                        title="Real-time Telemetry Refresh Cadence"
                        aria-label="Refresh cadence selection"
                    >
                        <option value="30">30s Sync</option>
                        <option value="45">45s Sync</option>
                        <option value="60">60s Sync</option>
                    </select>

                    <button 
                        onClick={onExport}
                        className="h-8 px-2 text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 border border-zinc-700 transition-all flex items-center gap-1.5 text-[11px] font-medium rounded-sm hidden sm:block"
                        title="Export registry"
                        aria-label="Export NAS inventory to file"
                    >
                        <Download size={16} aria-hidden="true" />
                        <span className="hidden sm:inline">Export</span>
                    </button>

                    <button 
                        onClick={onAddNas}
                        className="h-8 px-2 sm:px-3 bg-zinc-200 hover:bg-white text-zinc-950 text-[11px] font-bold flex items-center gap-1.5 transition-all active:scale-95 rounded-sm whitespace-nowrap shadow-[0_0_10px_rgba(255,255,255,0.1)] hover:shadow-[0_0_20px_rgba(255,255,255,0.2)]"
                        aria-label="Add new NAS to inventory"
                    >
                        <Plus size={16} strokeWidth={3} aria-hidden="true" />
                        <span className="hidden sm:inline">Add NAS</span>
                    </button>

                    <button 
                        onClick={onBatchImport}
                        className="h-8 px-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 flex items-center gap-1.5 transition-all border border-zinc-700/50 rounded-sm text-[11px] font-medium hidden sm:block"
                        title="Batch Import NAS"
                        aria-label="Batch import NAS from file"
                    >
                        <Import size={16} aria-hidden="true" />
                        <span className="hidden sm:inline">Import</span>
                    </button>
                </div>
            </div>
        </header>
    );
}
