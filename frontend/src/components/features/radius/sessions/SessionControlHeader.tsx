// [2026-05-14] Antigravity
// CHANGE  : Created SessionControlHeader for industrial operational parity
// REASON  : Consistency with NAS and RADIUS Identity standards
// IMPACT  : RADIUS Sessions management interface UX
// REF     : NOC-OPERATIONAL-REDSIGN, WINBOX-UX-REDESIGN

"use client";

import React from 'react';
import { 
    IconRefresh, 
    IconDownload, 
    IconShieldLock,
    IconHistory,
    IconSearch,
    IconActivity,
} from '@tabler/icons-react';
import { Button } from '@/components/ui/Button';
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
        <header className="h-14 bg-[#09090b] border-b border-zinc-800/50 flex items-center justify-between px-4 sticky top-0 z-40 backdrop-blur-md">
            <div className="flex items-center gap-6 h-full">
                <div className="flex flex-col">
                    <div className="flex items-center gap-2">
                        <div className={cn(
                            "w-1.5 h-1.5 rounded-full",
                            isApiHealthy ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.4)]" : "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.4)]"
                        )} />
                        <h1 className="text-[13px] font-black text-zinc-100 uppercase tracking-widest flex items-center gap-2">
                            Session Orchestration
                        </h1>
                    </div>
                    <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-[9px] font-bold text-zinc-500 uppercase tracking-tighter">
                            {isApiHealthy ? 'Streaming Active' : 'Stream Interrupted'}
                        </span>
                        <span className="text-[9px] text-zinc-700">•</span>
                        <span className="text-[9px] font-bold text-zinc-600 tabular-nums uppercase">
                            Sync: {lastSyncTime ? lastSyncTime.toLocaleTimeString() : 'Never'}
                        </span>
                    </div>
                </div>

                <div className="h-8 w-px bg-zinc-800/50" />

                <nav className="flex h-full">
                    <TabButton 
                        active={activeTab === 'operations'} 
                        onClick={() => onTabChange('operations')}
                        icon={<IconActivity size={14} />}
                        label="Operations"
                    />
                    <TabButton 
                        active={activeTab === 'explorer'} 
                        onClick={() => onTabChange('explorer')}
                        icon={<IconSearch size={14} />}
                        label="Explorer"
                    />
                    <TabButton 
                        active={activeTab === 'audit'} 
                        onClick={() => onTabChange('audit')}
                        icon={<IconHistory size={14} />}
                        label="Audit Log"
                    />
                </nav>
            </div>

            <div className="flex items-center gap-2">
                <div className="relative group mr-4">
                    <IconSearch className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-600 group-focus-within:text-zinc-300 transition-colors" size={14} />
                    <input 
                        type="text"
                        placeholder="Filter active sessions..."
                        value={query}
                        onChange={(e) => onQueryChange(e.target.value)}
                        className="h-8 w-48 bg-zinc-900/50 border border-zinc-800 rounded-sm pl-9 pr-4 text-[10px] font-medium text-zinc-300 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-700 focus:bg-zinc-900 transition-all"
                    />
                </div>

                <Button
                    variant="ghost"
                    size="sm"
                    onClick={onRefresh}
                    disabled={isRefreshing}
                    className="h-9 px-3 rounded-none hover:bg-zinc-100 hover:text-zinc-950 text-zinc-400 transition-all active:scale-95"
                >
                    <IconRefresh size={16} className={cn("mr-2", isRefreshing && "animate-spin")} />
                    <span className="text-[10px] font-black uppercase tracking-widest">Refresh</span>
                </Button>

                <Button
                    variant="ghost"
                    size="sm"
                    onClick={onExport}
                    className="h-9 px-3 rounded-none hover:bg-zinc-100 hover:text-zinc-950 text-zinc-400 transition-all active:scale-95"
                >
                    <IconDownload size={16} className="mr-2" />
                    <span className="text-[10px] font-black uppercase tracking-widest">Export</span>
                </Button>

                <Button
                    variant="ghost"
                    size="sm"
                    onClick={onCleanup}
                    className="h-9 px-3 rounded-none hover:bg-zinc-100 hover:text-zinc-950 text-zinc-400 transition-all active:scale-95 border-x border-zinc-800/50"
                >
                    <IconShieldLock size={16} className="mr-2" />
                    <span className="text-[10px] font-black uppercase tracking-widest">Cleanup</span>
                </Button>

                <div className="flex items-center ml-2 px-3 py-1 bg-zinc-900 border border-zinc-800 rounded-sm">
                    <div className="flex flex-col items-end">
                        <span className="text-[11px] font-black text-emerald-500 tabular-nums leading-none">
                            {activeSessionCount}
                        </span>
                        <span className="text-[8px] font-black text-zinc-600 uppercase tracking-tighter mt-0.5">
                            Active
                        </span>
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
            <span className="text-[10px] font-black uppercase tracking-[0.2em]">
                {label}
            </span>
            {active && (
                <div className="absolute inset-0 bg-gradient-to-t from-emerald-500/5 to-transparent pointer-events-none" />
            )}
        </button>
    );
}
