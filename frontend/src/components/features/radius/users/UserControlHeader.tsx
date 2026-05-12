// [2026-05-11] Antigravity
// CHANGE  : Created UserControlHeader component with 3-zone operational structure
// REASON  : Mirror NAS infrastructure-grade command header for RADIUS Users
// IMPACT  : RADIUS Users Page Header UX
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
    IconUsers
} from '@tabler/icons-react';

interface UserControlHeaderProps {
    query: string;
    onQueryChange: (q: string) => void;
    onAddUser: () => void;
    onBatchImport: () => void;
    onRefresh: () => void;
    onExport: () => void;
    onFilterToggle: () => void;
    isApiHealthy: boolean;
    lastSyncTime: string;
    isRefreshing?: boolean;
    activeFilterCount?: number;
}

export function UserControlHeader({
    query,
    onQueryChange,
    onAddUser,
    onBatchImport,
    onRefresh,
    onExport,
    onFilterToggle,
    isApiHealthy,
    lastSyncTime,
    isRefreshing = false,
    activeFilterCount = 0
}: UserControlHeaderProps) {
    return (
        <header className="h-20 min-h-[80px] bg-[#111113] border-b border-zinc-800/50 px-8 flex items-center justify-between sticky top-0 z-50 shadow-lg shadow-black/20">
            {/* Left: Identity & Status */}
            <div className="flex items-center gap-10">
                <div className="flex items-center gap-6">
                    <div className="w-12 h-12 bg-zinc-900 border border-zinc-800 flex items-center justify-center rounded-sm shadow-inner group-hover:border-zinc-700 transition-colors">
                        <IconUsers size={24} className="text-zinc-400" />
                    </div>
                    <div className="flex flex-col justify-center">
                        <h1 className="text-[18px] font-bold text-zinc-200 tracking-tight leading-none uppercase">
                            Identity Registry
                        </h1>
                        <div className="flex items-center gap-4 mt-2.5">
                            <div className="flex items-center gap-2">
                                <div className={cn(
                                    "w-1.5 h-1.5 rounded-full transition-all duration-500",
                                    isApiHealthy 
                                        ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)] animate-heartbeat" 
                                        : "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.5)]"
                                )} />
                                <span className="text-[11px] text-zinc-400 font-semibold tracking-tight">
                                    {isApiHealthy ? 'Vault Service: Operational' : 'Vault Service: Offline'}
                                </span>
                            </div>
                            <span className="text-zinc-800 font-bold text-[10px]">•</span>
                            <div className="flex items-center gap-2">
                                <span className="text-[10px] text-zinc-400 font-bold tracking-tighter opacity-80 uppercase">Last Registry Sync</span>
                                <span className="text-[11px] text-zinc-100 font-mono font-bold tracking-tight">{lastSyncTime}</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Right: Search & Actions */}
            <div className="flex items-center gap-6">
                <div className="relative flex items-center group">
                    <Search size={14} className="absolute left-3 text-zinc-600 group-focus-within:text-zinc-400 transition-colors" />
                    <input 
                        type="text" 
                        placeholder="Search identities (Username, Full Name, Comment)..." 
                        className="bg-zinc-900/80 border border-zinc-800 pl-9 pr-4 h-10 w-48 md:w-64 lg:w-80 text-[12px] text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-zinc-700 focus:bg-zinc-900 transition-all rounded-none"
                        value={query}
                        onChange={(e) => onQueryChange(e.target.value)}
                    />
                </div>

                <div className="flex items-center gap-3">
                    <button 
                        onClick={onFilterToggle}
                        className="h-10 px-4 text-zinc-300 hover:text-zinc-100 hover:bg-zinc-800 border border-zinc-700 transition-all flex items-center gap-2.5 text-[12px] font-medium rounded-sm whitespace-nowrap active:scale-95"
                    >
                        <Filter size={18} className="text-zinc-400" />
                        <span className="hidden sm:inline uppercase tracking-wider font-bold">Filter</span>
                        {activeFilterCount > 0 && (
                            <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-500 text-[10px] font-bold text-zinc-950 leading-none">
                                {activeFilterCount}
                            </span>
                        )}
                    </button>

                    <div className="w-px h-5 bg-zinc-800 mx-1" />

                    <button 
                        onClick={onRefresh}
                        className="h-10 px-3 text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 border border-zinc-700 transition-all flex items-center gap-2 text-[12px] font-medium rounded-sm active:scale-95"
                        title="Refresh"
                    >
                        <Refresh size={20} className={cn(isRefreshing && "animate-spin")} />
                        <span className="hidden sm:inline uppercase tracking-wider font-bold">Refresh</span>
                    </button>

                    <button 
                        onClick={onExport}
                        className="h-10 px-3 text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 border border-zinc-700 transition-all flex items-center gap-2 text-[12px] font-medium rounded-sm active:scale-95"
                        title="Export vault"
                    >
                        <Download size={20} />
                        <span className="hidden sm:inline uppercase tracking-wider font-bold">Export</span>
                    </button>

                    <button 
                        onClick={onAddUser}
                        className="h-10 px-5 bg-zinc-200 hover:bg-white text-zinc-950 text-[12px] font-bold flex items-center gap-2.5 transition-all active:scale-95 ml-2 rounded-sm whitespace-nowrap shadow-[0_0_10px_rgba(255,255,255,0.1)] hover:shadow-[0_0_20px_rgba(255,255,255,0.2)]"
                    >
                        <Plus size={18} strokeWidth={3} />
                        <span className="uppercase tracking-widest font-black">Add Identity</span>
                    </button>

                    <button 
                        onClick={onBatchImport}
                        className="h-10 px-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 flex items-center gap-2 transition-all border border-zinc-700/50 rounded-sm text-[12px] font-medium active:scale-95"
                        title="Batch Import Identities"
                    >
                        <Import size={20} />
                        <span className="hidden sm:inline uppercase tracking-wider font-bold">Import</span>
                    </button>
                </div>
            </div>
        </header>
    );
}
