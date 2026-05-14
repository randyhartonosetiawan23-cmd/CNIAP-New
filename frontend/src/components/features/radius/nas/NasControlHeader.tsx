// [2026-05-14] Antigravity
// CHANGE  : Modernized NasControlHeader with high-fidelity "Industrial Stealth" tokens
// REASON  : Align with NOC-grade visual standards and improve operational density
// IMPACT  : NAS Page Header UI/UX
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
        <header className="h-16 min-h-[64px] bg-surface-1 border-b border-border-strong px-8 flex items-center justify-between sticky top-0 z-50 shadow-panel-soft">
            {/* Left: Identity & Status */}
            <div className="flex items-center gap-8">
                <div className="flex items-center gap-4 group">
                    <div className="w-10 h-10 bg-surface-0 border border-border-strong flex items-center justify-center rounded-sm shadow-inner group-hover:border-primary/40 transition-all duration-300">
                        <IconServer size={20} className="text-zinc-500 group-hover:text-primary transition-colors" />
                    </div>
                    <div className="flex flex-col justify-center">
                        <h1 className="text-[14px] font-black text-zinc-100 tracking-widest uppercase leading-none group-hover:text-white transition-colors">
                            Infrastructure Registry
                        </h1>
                        <div className="flex items-center gap-3 mt-2">
                            <div className="flex items-center gap-2 px-2 py-0.5 bg-surface-0 border border-border-strong/50 rounded-sm">
                                <div className={cn(
                                    "w-1.5 h-1.5 rounded-full transition-all duration-700",
                                    isApiHealthy 
                                        ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)] animate-heartbeat" 
                                        : "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.5)]"
                                )} />
                                <span className={cn(
                                    "text-[9px] font-black tracking-widest uppercase",
                                    isApiHealthy ? "text-emerald-500/80" : "text-rose-500/80"
                                )}>
                                    {isApiHealthy ? 'ONLINE_ACTIVE' : 'TELEMETRY_DEGRADED'}
                                </span>
                            </div>
                            <div className="w-px h-3 bg-zinc-800" />
                            <div className="flex items-center gap-2 text-[9px] font-black uppercase tracking-widest">
                                <span className="text-zinc-600">Sync_Time</span>
                                <span className="text-zinc-300 font-mono tracking-tight">{lastSyncTime}</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Right: Search & Actions */}
            <div className="flex items-center gap-4">
                <div className="relative flex items-center group">
                    <Search size={14} className="absolute left-4 text-zinc-600 group-focus-within:text-primary transition-all duration-300" />
                    <input 
                        type="text" 
                        placeholder="FILTER_REGISTRY (IP / ID / VENDOR)..." 
                        className="bg-surface-0 border border-border-strong pl-10 pr-4 h-9 w-48 md:w-64 lg:w-80 text-[11px] text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-primary/40 focus:ring-2 focus:ring-primary/5 transition-all rounded-sm font-black uppercase tracking-widest"
                        value={query}
                        onChange={(e) => onQueryChange(e.target.value)}
                    />
                </div>

                <div className="flex items-center gap-2">
                    <button 
                        onClick={onFilterToggle}
                        className={cn(
                            "h-9 px-4 transition-all flex items-center gap-2.5 text-[10px] font-black rounded-sm border uppercase tracking-widest active:scale-95",
                            activeFilterCount > 0 
                                ? "bg-primary/10 border-primary/30 text-primary hover:bg-primary/20 shadow-[0_0_15px_rgba(0,111,255,0.1)]" 
                                : "bg-surface-0 border-border-strong text-zinc-500 hover:text-zinc-100 hover:border-zinc-700"
                        )}
                        aria-label="Toggle inventory filters panel"
                    >
                        <Filter size={16} strokeWidth={2.5} />
                        <span className="hidden lg:inline">Filters</span>
                        {activeFilterCount > 0 && (
                            <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-primary text-[9px] font-black text-white leading-none shadow-[0_0_10px_rgba(0,111,255,0.4)]">
                                {activeFilterCount}
                            </span>
                        )}
                    </button>

                    <div className="w-px h-5 bg-border-strong mx-1" />

                    <div className="flex items-center bg-surface-0 border border-border-strong rounded-sm overflow-hidden shadow-inner">
                        <button 
                            onClick={onRefresh}
                            className="h-9 px-3.5 text-zinc-500 hover:text-zinc-100 transition-all flex items-center gap-2.5 border-r border-border-strong hover:bg-surface-highlight active:bg-surface-highlight/80"
                            title="Refresh Data Stream"
                        >
                            <Refresh size={16} strokeWidth={2.5} className={cn(isRefreshing && "animate-spin text-primary")} />
                        </button>

                        <select
                            value={refreshCadence}
                            onChange={(e) => onRefreshCadenceChange?.(e.target.value as never)}
                            className="h-9 bg-transparent text-zinc-500 text-[10px] font-black px-3 focus:outline-none cursor-pointer hover:text-zinc-100 transition-colors uppercase tracking-widest border-none appearance-none text-center min-w-[50px]"
                            title="Real-time Telemetry Cadence"
                        >
                            <option value="30">30S</option>
                            <option value="45">45S</option>
                            <option value="60">60S</option>
                        </select>
                    </div>

                    <button 
                        onClick={onExport}
                        className="h-9 px-4 bg-surface-0 border border-border-strong text-zinc-500 hover:text-zinc-100 hover:border-zinc-600 transition-all flex items-center gap-2.5 text-[10px] font-black rounded-sm uppercase tracking-widest active:scale-95"
                        title="Export Infrastructure Registry"
                    >
                        <Download size={16} strokeWidth={2.5} />
                        <span className="hidden lg:inline">Export</span>
                    </button>

                    <button 
                        onClick={onBatchImport}
                        className="h-9 px-4 bg-surface-0 border border-border-strong text-zinc-500 hover:text-zinc-100 hover:border-zinc-600 transition-all flex items-center gap-2.5 text-[10px] font-black rounded-sm uppercase tracking-widest active:scale-95"
                        title="Batch Provision Nodes"
                    >
                        <Import size={16} strokeWidth={2.5} />
                        <span className="hidden lg:inline">Import</span>
                    </button>

                    <div className="w-px h-5 bg-border-strong mx-1" />

                    <button 
                        onClick={onAddNas}
                        className="h-9 px-5 bg-primary text-white text-[10px] font-black flex items-center gap-2.5 transition-all active:scale-95 rounded-sm shadow-[0_0_20px_rgba(0,111,255,0.2)] hover:shadow-[0_0_30px_rgba(0,111,255,0.4)] border border-primary/20 uppercase tracking-widest"
                    >
                        <Plus size={18} strokeWidth={3} />
                        <span>Add Node</span>
                    </button>
                </div>
            </div>
        </header>
    );
}
