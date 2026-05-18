// [2026-05-18] engineer@sistem.id
// CHANGE  : Standardized PolicyControlHeader buttons by removing the uppercase class from primary CTAs (Deploy, Create Rule) to follow standard Title Case styling.
// REASON  : User requested complete visual parity and removal of loud uppercase buttons.
// IMPACT  : Policy Engine management interface header.
// REF     : TYPOGRAPHY-TYPOGRAPHY-HARMONIZATION

"use client";

import React from 'react';
import { 
    Add as IconPlus, 
    Renew as IconRefresh, 
    Filter as IconFilter, 
    Time as IconHistory, 
    Rocket as IconRocket,
    Search as IconSearch,
    Idea as IdeaIcon
} from '@carbon/icons-react';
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
        <header className="h-16 min-h-[64px] bg-[#111113] border-b border-zinc-800/50 px-5 flex items-center justify-between sticky top-0 z-40 backdrop-blur-md shadow-lg shadow-black/20">
            <div className="flex items-center gap-6">
                <div className="flex items-center gap-3">
                    <div className="w-9 h-9 bg-zinc-900 border border-zinc-800 flex items-center justify-center rounded shadow-inner group-hover:border-zinc-700 transition-colors">
                        <IdeaIcon size={18} className="text-zinc-400" />
                    </div>
                    <div className="flex flex-col justify-center">
                        <h1 className="text-[15px] font-bold text-zinc-200 tracking-tight leading-tight">
                            Policy Engine
                        </h1>
                        <div className="flex items-center gap-2 mt-1">
                            <div className="flex items-center gap-1.5">
                                <div className={cn(
                                    "w-1.5 h-1.5 rounded-full transition-all duration-500",
                                    isApiHealthy 
                                        ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)] animate-heartbeat" 
                                        : "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.5)]"
                                )} />
                                <span className="text-[9px] text-zinc-400 font-semibold tracking-tight">
                                    {isApiHealthy ? 'Engine Operational' : 'Engine Offline'}
                                </span>
                            </div>
                            <span className="text-zinc-800 font-bold text-[8px]">•</span>
                            <span className="text-[9px] text-zinc-500 font-mono tracking-tight uppercase">
                                Sync: {lastSyncTime ? lastSyncTime.toLocaleTimeString() : 'Never'}
                            </span>
                        </div>
                    </div>
                </div>

                <div className="h-8 w-px bg-zinc-800/50" />

                <div className="relative flex items-center group">
                    <IconSearch className="absolute left-2.5 text-zinc-600 group-focus-within:text-zinc-400 transition-colors" size={14} />
                    <input 
                        type="text"
                        placeholder="Search security rules..."
                        value={query}
                        onChange={(e) => onQueryChange(e.target.value)}
                        className="bg-zinc-900/80 border border-zinc-800 pl-7 pr-3 h-8 w-40 md:w-48 lg:w-56 text-[11px] text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-zinc-700 focus:bg-zinc-900 transition-all rounded"
                    />
                </div>
            </div>

            <div className="flex items-center gap-2">
                <button
                    onClick={onRefresh}
                    disabled={isRefreshing}
                    className="h-8 px-3 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 border border-zinc-800 rounded transition-all flex items-center gap-1.5 text-[11px] font-medium active:scale-95 disabled:opacity-40"
                >
                    <IconRefresh size={16} className={cn(isRefreshing && "animate-spin")} />
                    <span>Sync</span>
                </button>

                <button
                    onClick={onHistory}
                    className="h-8 px-3 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 border border-zinc-800 rounded transition-all flex items-center gap-1.5 text-[11px] font-medium active:scale-95"
                >
                    <IconHistory size={16} />
                    <span>History</span>
                </button>

                <button
                    onClick={onFilterToggle}
                    className={cn(
                        "h-8 px-3 transition-all flex items-center gap-1.5 text-[11px] font-medium rounded active:scale-95 border",
                        activeFilterCount > 0 
                            ? "bg-zinc-100 text-zinc-950 border-zinc-100 font-bold" 
                            : "hover:bg-zinc-800 border-zinc-800 text-zinc-400 hover:text-zinc-100"
                    )}
                >
                    <IconFilter size={16} />
                    <span>Parameters</span>
                    {activeFilterCount > 0 && (
                        <span className="ml-1 inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-rose-500 text-[8px] font-bold text-white leading-none">
                            {activeFilterCount}
                        </span>
                    )}
                </button>

                <div className="w-px h-4 bg-zinc-800 mx-0.5" />

                <button
                    onClick={onDeploy}
                    className="h-8 px-4 bg-[#e11d48]/10 hover:bg-[#e11d48] border border-[#e11d48]/20 text-[#e11d48] hover:text-white rounded transition-all flex items-center gap-1.5 text-[11px] font-bold active:scale-95 shadow-[0_0_15px_rgba(225,29,72,0.05)]"
                >
                    <IconRocket size={16} />
                    <span>Deploy</span>
                </button>

                <button
                    onClick={onAdd}
                    className="h-8 px-4 bg-zinc-100 hover:bg-white border border-zinc-100 text-zinc-950 rounded transition-all flex items-center gap-1.5 text-[11px] font-bold active:scale-95 shadow-[0_0_20px_rgba(255,255,255,0.05)]"
                >
                    <IconPlus size={16} />
                    <span>Create Rule</span>
                </button>
            </div>
        </header>
    );
}
