// [2026-05-18] engineer@sistem.id
// CHANGE  : Standardized header height (h-14), clean utility actions, and removed inline search/filter to match NasControlHeader.
// REASON  : User request: complete parity end-to-end between NAS and Users workspaces. Contextual search/filter is now inside the table toolbar.
// IMPACT  : RADIUS Users control header layout and props.
// REF     : NOC-OPERATIONAL-REDSIGN, WINBOX-UX-REDESIGN, NAS-SEARCH-CONTEXTUAL-PLACEMENT

"use client";

import React from 'react';
import { cn } from '@/lib/utils';
import { 
    Add as Plus, 
    Renew as Refresh, 
    DocumentExport as Export,
    DocumentImport as Import,
    UserMultiple as IconUsers
} from '@carbon/icons-react';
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
        <header className="h-14 bg-[#111113] border-b border-zinc-800/50 px-4 md:px-5 flex items-center justify-between sticky top-0 z-50 shadow-lg shadow-black/20">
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
                    title="Export vault"
                >
                    <Export size={15} />
                    <span className="hidden md:inline">Export</span>
                </button>

                <button 
                    onClick={onBatchImport}
                    className="hidden sm:flex h-8 px-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 items-center gap-1.5 transition-all border border-zinc-700/50 rounded text-[11px] font-medium"
                    title="Batch Import Identities"
                >
                    <Import size={15} />
                    <span className="hidden md:inline">Import</span>
                </button>

                <button 
                    onClick={onAddUser}
                    className="h-8 px-2.5 md:px-3 bg-zinc-200 hover:bg-white text-zinc-950 text-[11px] font-bold flex items-center gap-1.5 transition-all active:scale-95 rounded whitespace-nowrap shadow-[0_0_10px_rgba(255,255,255,0.1)] hover:shadow-[0_0_20px_rgba(255,255,255,0.2)]"
                >
                    <Plus size={15} />
                    <span>Add Identity</span>
                </button>
            </div>
        </header>
    );
}
