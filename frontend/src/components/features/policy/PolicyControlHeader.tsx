// [2026-05-14] Antigravity
// CHANGE  : Created PolicyControlHeader for industrial operational parity
// REASON  : Consistency with NAS and RADIUS Identity/Policy standards
// IMPACT  : Policy Engine management interface UX
// REF     : NOC-OPERATIONAL-REDSIGN, WINBOX-UX-REDESIGN

"use client";

import React from 'react';
import { 
    IconPlus, 
    IconRefresh, 
    IconFilter, 
    IconHistory, 
    IconRocket,
    IconSearch,
    IconActivity,
    IconShieldLock
} from '@tabler/icons-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';

interface PolicyControlHeaderProps {
    query: string;
    onQueryChange: (q: string) => void;
    onAdd: () => void;
    onRefresh: () => void;
    onHistory: () => void;
    onDeploy: () => void;
    onFilterToggle: () => void;
    isRefreshing?: boolean;
    isApiHealthy?: boolean;
    lastSyncTime?: Date;
    activeFilterCount?: number;
}

export function PolicyControlHeader({
    query,
    onQueryChange,
    onAdd,
    onRefresh,
    onHistory,
    onDeploy,
    onFilterToggle,
    isRefreshing,
    isApiHealthy = true,
    lastSyncTime,
    activeFilterCount = 0
}: PolicyControlHeaderProps) {
    return (
        <header className="h-14 bg-[#09090b] border-b border-zinc-800/50 flex items-center justify-between px-4 sticky top-0 z-40 backdrop-blur-md">
            <div className="flex items-center gap-6">
                <div className="flex flex-col">
                    <div className="flex items-center gap-2">
                        <div className={cn(
                            "w-1.5 h-1.5 rounded-full",
                            isApiHealthy ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.4)]" : "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.4)]"
                        )} />
                        <h1 className="text-[13px] font-black text-zinc-100 uppercase tracking-widest flex items-center gap-2">
                            Policy Engine
                        </h1>
                    </div>
                    <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-[9px] font-bold text-zinc-500 uppercase tracking-tighter">
                            {isApiHealthy ? 'Engine Operational' : 'Engine Offline'}
                        </span>
                        <span className="text-[9px] text-zinc-700">•</span>
                        <span className="text-[9px] font-bold text-zinc-600 tabular-nums uppercase">
                            Sync: {lastSyncTime ? lastSyncTime.toLocaleTimeString() : 'Never'}
                        </span>
                    </div>
                </div>

                <div className="h-8 w-px bg-zinc-800/50" />

                <div className="relative group">
                    <IconSearch className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-600 group-focus-within:text-zinc-300 transition-colors" size={14} />
                    <input 
                        type="text"
                        placeholder="Search security rules..."
                        value={query}
                        onChange={(e) => onQueryChange(e.target.value)}
                        className="h-9 w-64 bg-zinc-900/50 border border-zinc-800 rounded-sm pl-9 pr-4 text-[11px] font-medium text-zinc-300 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-700 focus:bg-zinc-900 transition-all"
                    />
                </div>
            </div>

            <div className="flex items-center gap-2">
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={onRefresh}
                    disabled={isRefreshing}
                    className="h-9 px-3 rounded-none hover:bg-zinc-100 hover:text-zinc-950 text-zinc-400 transition-all active:scale-95"
                >
                    <IconRefresh size={16} className={cn("mr-2", isRefreshing && "animate-spin")} />
                    <span className="text-[10px] font-black uppercase tracking-widest">Sync</span>
                </Button>

                <Button
                    variant="ghost"
                    size="sm"
                    onClick={onHistory}
                    className="h-9 px-3 rounded-none hover:bg-zinc-100 hover:text-zinc-950 text-zinc-400 transition-all active:scale-95"
                >
                    <IconHistory size={16} className="mr-2" />
                    <span className="text-[10px] font-black uppercase tracking-widest">History</span>
                </Button>

                <Button
                    variant="ghost"
                    size="sm"
                    onClick={onFilterToggle}
                    className={cn(
                        "h-9 px-3 rounded-none transition-all active:scale-95 border-x border-zinc-800/50",
                        activeFilterCount > 0 ? "bg-zinc-100 text-zinc-950" : "hover:bg-zinc-100 hover:text-zinc-950 text-zinc-400"
                    )}
                >
                    <IconFilter size={16} className="mr-2" />
                    <span className="text-[10px] font-black uppercase tracking-widest">Parameters</span>
                    {activeFilterCount > 0 && (
                        <span className="ml-2 bg-rose-500 text-white text-[9px] font-black w-4 h-4 rounded-full flex items-center justify-center">
                            {activeFilterCount}
                        </span>
                    )}
                </Button>

                <Button
                    variant="secondary"
                    size="sm"
                    onClick={onDeploy}
                    className="h-9 px-4 rounded-none bg-rose-500/10 hover:bg-rose-500 text-rose-500 hover:text-white border border-rose-500/20 transition-all active:scale-95"
                >
                    <IconRocket size={16} className="mr-2" />
                    <span className="text-[10px] font-black uppercase tracking-widest">Deploy Changes</span>
                </Button>

                <Button
                    variant="default"
                    size="sm"
                    onClick={onAdd}
                    className="h-9 px-4 rounded-none bg-zinc-100 hover:bg-white text-zinc-950 border border-zinc-100 transition-all active:scale-95 shadow-[0_0_20px_rgba(255,255,255,0.1)]"
                >
                    <IconPlus size={16} className="mr-2" />
                    <span className="text-[10px] font-black uppercase tracking-widest">Create Rule</span>
                </Button>
            </div>
        </header>
    );
}
