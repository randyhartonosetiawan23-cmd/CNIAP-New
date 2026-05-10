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
    IconActivity as Activity,
    IconUsers as Users,
    IconCircleCheck as CircleCheck,
    IconCircleX as CircleX,
    IconAlertTriangle as AlertTriangle,
    IconSearch as Search,
    IconDatabaseImport as Import,
    IconChevronDown as ChevronDown,
    IconServer
} from '@tabler/icons-react';

interface OperationalMicroPanelProps {
    label: string;
    value: string | number;
    subValue?: string;
    status?: 'success' | 'warning' | 'danger' | 'info' | 'neutral';
    icon?: React.ReactNode;
}

function OperationalMicroPanel({ label, value, subValue, status = 'neutral', icon }: OperationalMicroPanelProps) {
    const statusColors = {
        success: 'text-emerald-500',
        warning: 'text-amber-500',
        danger: 'text-rose-500',
        info: 'text-blue-500',
        neutral: 'text-zinc-500'
    };

    return (
        <div className="flex flex-col gap-1 px-5 border-r border-zinc-800/50 last:border-0">
            <span className="text-[10px] font-bold text-zinc-400 tracking-wider">
                {label}
            </span>
            <div className="flex items-center gap-2">
                <span className={cn("text-[14px] font-bold tabular-nums text-zinc-100 leading-none")}>
                    {value}
                </span>
                {subValue && (
                    <span className="text-[10px] font-medium text-zinc-500 leading-none">
                        {subValue}
                    </span>
                )}
            </div>
        </div>
    );
}

interface NasControlHeaderProps {
    stats: {
        total: number;
        online: number;
        offline: number;
        degraded: number;
        sessions: number;
        throughput: string;
        failedAuth: number;
        availability: number;
    };
    query: string;
    onQueryChange: (q: string) => void;
    onAddNas: () => void;
    onBatchImport: () => void;
    onRefresh: () => void;
    onExport: () => void;
    onFilterToggle: () => void;
    isApiHealthy: boolean;
    lastSyncTime: string;
}

export function NasControlHeader({
    stats,
    query,
    onQueryChange,
    onAddNas,
    onBatchImport,
    onRefresh,
    onExport,
    onFilterToggle,
    isApiHealthy,
    lastSyncTime
}: NasControlHeaderProps) {
    return (
        <header className="h-20 min-h-[80px] bg-[#111113] border-b border-zinc-800/50 px-8 flex items-center justify-between sticky top-0 z-50 shadow-lg shadow-black/20">
            {/* Left: Identity & Status */}
            <div className="flex items-center gap-10">
                <div className="flex items-center gap-6">
                    <div className="w-12 h-12 bg-zinc-900 border border-zinc-800 flex items-center justify-center rounded-sm shadow-inner group-hover:border-zinc-700 transition-colors">
                        <IconServer size={24} className="text-zinc-400" />
                    </div>
                    <div className="flex flex-col justify-center">
                        <h1 className="text-[18px] font-bold text-zinc-200 tracking-tight leading-none">
                            NAS Management
                        </h1>
                        <div className="flex items-center gap-4 mt-2.5">
                            <div className="flex items-center gap-2">
                                <div className={cn(
                                    "w-1.5 h-1.5 rounded-full transition-all duration-500",
                                    isApiHealthy 
                                        ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]" 
                                        : "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.5)]"
                                )} />
                                <span className="text-[11px] text-zinc-400 font-semibold tracking-tight">
                                    {isApiHealthy ? 'Auth Service: Active' : 'Auth Service: Offline'}
                                </span>
                            </div>
                            <span className="text-zinc-800 font-bold text-[10px]">•</span>
                            <div className="flex items-center gap-2">
                                <span className="text-[10px] text-zinc-400 font-bold tracking-tighter opacity-80">Last Sync</span>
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
                        placeholder="Search NAS (IP, Identity, Vendor)..." 
                        className="bg-zinc-900/80 border border-zinc-800 pl-9 pr-4 h-10 w-48 lg:w-80 text-[12px] text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-zinc-700 focus:bg-zinc-900 transition-all rounded-none"
                        value={query}
                        onChange={(e) => onQueryChange(e.target.value)}
                    />
                </div>

                <div className="flex items-center gap-3">
                    <button 
                        onClick={onFilterToggle}
                        className="h-10 px-4 text-zinc-300 hover:text-zinc-100 hover:bg-zinc-800 border border-zinc-700 transition-all flex items-center gap-2.5 text-[12px] font-medium rounded-sm whitespace-nowrap"
                    >
                        <Filter size={18} className="text-zinc-400" />
                        <span className="hidden sm:inline">Filter Parameters</span>
                    </button>

                    <div className="w-px h-5 bg-zinc-800 mx-1" />

                    <button 
                        onClick={onRefresh}
                        className="p-2.5 text-zinc-500 hover:text-zinc-200 transition-colors"
                        title="Refresh"
                    >
                        <Refresh size={20} />
                    </button>

                    <button 
                        onClick={onAddNas}
                        className="h-10 px-5 bg-zinc-200 hover:bg-white text-zinc-950 text-[12px] font-bold flex items-center gap-2.5 transition-all active:scale-95 ml-2 rounded-sm whitespace-nowrap shadow-[0_0_10px_rgba(255,255,255,0.1)] hover:shadow-[0_0_20px_rgba(255,255,255,0.2)]"
                    >
                        <Plus size={18} strokeWidth={3} />
                        <span>Add NAS</span>
                    </button>

                    <button 
                        onClick={onBatchImport}
                        className="h-10 w-10 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 flex items-center justify-center transition-all border border-zinc-700/50 rounded-sm"
                        title="Batch Import"
                    >
                        <Import size={20} />
                    </button>
                </div>
            </div>
        </header>
    );
}
