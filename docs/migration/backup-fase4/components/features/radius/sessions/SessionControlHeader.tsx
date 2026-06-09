// [2026-05-18] engineer@sistem.id
// CHANGE  : Standardized SessionControlHeader to use Carbon icons (ConnectionTwoWay, Renew, Download, Security, Search, Activity, History) and h-16 height.
// REASON  : Consistency with NAS visual layout system and CNIAP-wide standard.
// IMPACT  : RADIUS Sessions header interface.
// REF     : BORDER-RADIUS-HARMONIZATION-2, HEADER-RESIZING

"use client";

import React from 'react';
import { 
    ConnectionTwoWay,
    Renew,
    Download,
    Security,
    Search,
    Activity,
    Time
} from '@carbon/icons-react';
import { cn } from '@/lib/utils';

interface SessionControlHeaderProps {
    query: string;
    onQueryChange: (q: string) => void;
    onRefresh: () => void;
    onCleanup: () => void;
    onExport: () => void;
    onHistoryToggle: () => void;
    isRefreshing?: boolean;
    isApiHealthy?: boolean;
    lastSyncTime?: Date;
    activeSessionCount?: number;
    activeTab: 'operations' | 'explorer' | 'audit';
    onTabChange: (tab: 'operations' | 'explorer' | 'audit') => void;
}

export function SessionControlHeader({
    query,
    onQueryChange,
    onRefresh,
    onCleanup,
    onExport,
    onHistoryToggle: _onHistoryToggle,
    isRefreshing,
    isApiHealthy = true,
    lastSyncTime,
    activeSessionCount = 0,
    activeTab,
    onTabChange
}: SessionControlHeaderProps) {
    return (
        <header className="h-16 min-h-[64px] bg-[#111113] border-b border-zinc-800/50 px-5 flex items-center justify-between sticky top-0 z-40 backdrop-blur-md shadow-lg shadow-black/20">
            {/* Left: Identity & Tabs */}
            <div className="flex items-center gap-6 h-full">
                <div className="flex items-center gap-3">
                    <div className="w-9 h-9 bg-zinc-900 border border-zinc-800 flex items-center justify-center rounded shadow-inner">
                        <ConnectionTwoWay size={18} className="text-zinc-400" />
                    </div>
                    <div className="flex flex-col justify-center">
                        <h1 className="text-[15px] font-bold text-zinc-200 tracking-tight leading-tight">
                            Session Orchestration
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
                                    {isApiHealthy ? 'Streaming Active' : 'Stream Interrupted'}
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

                <nav className="flex h-full">
                    <TabButton 
                        active={activeTab === 'operations'} 
                        onClick={() => onTabChange('operations')}
                        icon={<Activity size={14} />}
                        label="Operations"
                    />
                    <TabButton 
                        active={activeTab === 'explorer'} 
                        onClick={() => onTabChange('explorer')}
                        icon={<Search size={14} />}
                        label="Explorer"
                    />
                    <TabButton 
                        active={activeTab === 'audit'} 
                        onClick={() => onTabChange('audit')}
                        icon={<Time size={14} />}
                        label="Audit Log"
                    />
                </nav>
            </div>

            {/* Right: Search & Actions */}
            <div className="flex items-center gap-2">
                <div className="relative flex items-center group">
                    <Search size={14} className="absolute left-2.5 text-zinc-600 group-focus-within:text-zinc-400 transition-colors" />
                    <input 
                        type="text"
                        placeholder="Filter active sessions..."
                        value={query}
                        onChange={(e) => onQueryChange(e.target.value)}
                        className="bg-zinc-900/80 border border-zinc-800 pl-7 pr-3 h-8 w-40 md:w-48 lg:w-56 text-[11px] text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-zinc-700 focus:bg-zinc-900 transition-all rounded"
                    />
                </div>

                <div className="flex items-center gap-1.5">
                    <button 
                        onClick={onRefresh}
                        disabled={isRefreshing}
                        className="h-8 px-2.5 text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 border border-zinc-700 transition-all flex items-center gap-1.5 text-[11px] font-medium rounded"
                        title="Refresh"
                    >
                        <Renew size={16} className={cn(isRefreshing && "animate-spin")} />
                        <span className="hidden sm:inline">Refresh</span>
                    </button>

                    <button 
                        onClick={onExport}
                        className="h-8 px-2.5 text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 border border-zinc-700 transition-all flex items-center gap-1.5 text-[11px] font-medium rounded"
                        title="Export Sessions"
                    >
                        <Download size={16} />
                        <span className="hidden sm:inline">Export</span>
                    </button>

                    <button 
                        onClick={onCleanup}
                        className="h-8 px-2.5 text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 border border-zinc-700 transition-all flex items-center gap-1.5 text-[11px] font-medium rounded border-r border-zinc-800/50"
                        title="Reconcile Stale Sessions"
                    >
                        <Security size={16} />
                        <span className="hidden sm:inline">Cleanup</span>
                    </button>

                    <div className="flex items-center ml-2 px-3 py-1 bg-zinc-900 border border-zinc-800 rounded">
                        <div className="flex flex-col items-end">
                            <span className="text-[11px] font-bold text-emerald-500 tabular-nums leading-none">
                                {activeSessionCount}
                            </span>
                            <span className="text-[8px] font-bold text-zinc-500 uppercase tracking-tighter mt-0.5">
                                Active
                            </span>
                        </div>
                    </div>
                </div>
            </div>
        </header>
    );
}

function TabButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
    return (
        <button
            onClick={onClick}
            className={cn(
                "h-full px-6 flex items-center gap-2 border-b-2 transition-all relative overflow-hidden group",
                active 
                    ? "border-emerald-500 bg-emerald-500/5 text-emerald-500 shadow-[inset_0_-8px_16px_rgba(16,185,129,0.05)]" 
                    : "border-transparent text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900/50"
            )}
        >
            <span className={cn("transition-transform group-hover:scale-110", active ? "text-emerald-500" : "text-zinc-600")}>
                {icon}
            </span>
            <span className="text-[10px] font-bold uppercase tracking-[0.2em]">
                {label}
            </span>
            {active && (
                <div className="absolute inset-0 bg-gradient-to-t from-emerald-500/5 to-transparent pointer-events-none" />
            )}
        </button>
    );
}
