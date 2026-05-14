// [2026-05-14] Antigravity
// CHANGE  : Overhauled SessionMonitor for maximum operational density
// REASON  : Implement NOC-grade high-fidelity observability and industrial aesthetics
// IMPACT  : Active Sessions table
// REF     : NOC-OPERATIONAL-REDESIGN, WINBOX-UX-REDESIGN

"use client";

import React, { useMemo, useState } from 'react';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { 
    IconActivity as Activity, 
    IconBolt as Bolt,
    IconPower as Power,
    IconChevronLeft,
    IconChevronRight,
    IconChevronRight as ChevronRight
} from '@tabler/icons-react';
import { useActiveSessions } from '@/hooks/useActiveSessions';
import { formatBytes, formatDuration } from '@/lib/formatters';
import type { ActiveSession } from '@/services/radius-api';
import { cn } from '@/lib/utils';

interface SessionMonitorProps {
    title?: string;
    username?: string;
    nas_ip?: string;
    showMetrics?: boolean;
    compact?: boolean;
}

export function SessionMonitor({
    title = "Active Orchestration",
    username,
    nas_ip,
    showMetrics = false, // Default to false as it's now in the page-level grid
    compact = false
}: SessionMonitorProps) {
    const { 
        sessions, 
        loading, 
        refresh, 
        handleDisconnect, 
        handleBoost 
    } = useActiveSessions({ username, nas_ip });

    const [pageSize, setPageSize] = useState(20);

    const columns = useMemo((): Column<ActiveSession & { id: string }>[] => [
        {
            header: 'Identity',
            columns: [
                {
                    header: 'User Principal',
                    sortable: true,
                    cell: (s: ActiveSession) => (
                        <div className="flex items-center gap-2 py-0.5">
                            <div className="w-1 h-3 rounded-full bg-emerald-500/80 shadow-[0_0_8px_rgba(16,185,129,0.3)]" />
                            <div className="flex flex-col">
                                <span className="font-semibold text-zinc-100 tracking-tight text-[12px]">
                                    {s.username}
                                </span>
                                <span className="text-[10px] text-zinc-500 font-medium tabular-nums">
                                    ip: {s.framed_ip_address || 'Unassigned'}
                                </span>
                            </div>
                        </div>
                    )
                }
            ]
        },
        {
            header: 'Network Context',
            columns: [
                {
                    header: 'Nas Gateway',
                    cell: (s: ActiveSession) => (
                        <div className="flex flex-col">
                            <span className="text-zinc-300 font-semibold tabular-nums text-[11px]">
                                {s.nas_ip_address}
                            </span>
                            <span className="text-[9px] text-zinc-500 font-mono truncate max-w-[100px]">
                                {s.acct_session_id}
                            </span>
                        </div>
                    )
                },
                (!compact ? {
                    header: 'Temporal Stream',
                    cell: (s: ActiveSession) => (
                        <div className="flex flex-col">
                            <span className="text-zinc-300 font-medium text-[11px]">
                                {formatDuration(s.duration_seconds)}
                            </span>
                            <span className="text-[9px] text-zinc-500">
                                since {s.acct_start_time ? new Date(s.acct_start_time).toLocaleTimeString() : '---'}
                            </span>
                        </div>
                    )
                } : null)
            ].filter(Boolean) as Column<ActiveSession & { id: string }>[]
        },
        {
            header: 'Traffic Telemetry',
            columns: [
                {
                    header: 'Traffic (Rx/Tx)',
                    align: 'right',
                    cell: (s: ActiveSession) => (
                        <div className="flex items-center gap-4 tabular-nums text-[11px]">
                            <div className="flex flex-col items-end">
                                <span className="text-emerald-400 font-bold leading-none">{formatBytes(s.acct_output_octets)}</span>
                                <span className="text-zinc-600 text-[9px] font-bold">Down</span>
                            </div>
                            <div className="flex flex-col items-end">
                                <span className="text-blue-400 font-bold leading-none">{formatBytes(s.acct_input_octets)}</span>
                                <span className="text-zinc-600 text-[9px] font-bold">Up</span>
                            </div>
                        </div>
                    )
                }
            ]
        }
    ], [compact]);

    const mappedSessions = useMemo(() => sessions.map((s, i) => ({
        ...s,
        id: s.acct_session_id || `sess-${i}`
    })), [sessions]);

    const [selectedSessions, setSelectedSessions] = React.useState<(ActiveSession & { id: string })[]>([]);

    const handleSelectionChange = React.useCallback((items: (ActiveSession & { id: string })[]) => {
        setSelectedSessions(items);
    }, []);

    return (
        <div className="bg-[#0c0c0e] border border-zinc-800/40 rounded-none overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2 bg-[#0f0f11] border-b border-zinc-800/60">
                <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.2)]" />
                    <h2 className="text-[11px] font-black text-zinc-400 tracking-widest uppercase">{title}</h2>
                </div>
                <div className="flex items-center gap-4 text-[10px] font-bold text-zinc-500">
                    {selectedSessions.length > 0 && (
                        <div className="flex items-center gap-3 pr-4 border-r border-zinc-800 mr-2 animate-in fade-in slide-in-from-right-4">
                            <span className="text-emerald-500 font-black uppercase tracking-tighter">{selectedSessions.length} SELECTED</span>
                            <button 
                                onClick={() => {
                                    if (confirm(`Confirm session termination for ${selectedSessions.length} active sessions?`)) {
                                        selectedSessions.forEach(s => handleDisconnect(s));
                                        setSelectedSessions([]);
                                    }
                                }}
                                className="px-3 py-1 bg-rose-500/10 hover:bg-rose-500 text-rose-500 hover:text-white border border-rose-500/20 transition-all font-black text-[9px] uppercase tracking-widest"
                            >
                                Terminate
                            </button>
                        </div>
                    )}
                    <span className="uppercase tracking-tighter">Live Stream Active</span>
                    <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
                </div>
            </div>

            <DataTable
                data={mappedSessions}
                columns={columns}
                loading={loading}
                onRefresh={refresh}
                enableSearch
                enableRowSelection
                onSelectionChange={handleSelectionChange}
                searchPlaceholder="Filter identity or context..."
                density="compact"
                borderless
                rowClassName="group"
                minRows={10}
                actions={(s: ActiveSession) => (
                    <div className="flex items-center gap-1 opacity-20 group-hover:opacity-100 transition-all duration-200">
                        <button 
                            onClick={() => handleBoost(s)}
                            className="h-7 w-7 flex items-center justify-center text-zinc-500 hover:text-amber-400 hover:bg-zinc-800/50 transition-all"
                            title="CoA Boost"
                        >
                            <Bolt size={14} />
                        </button>
                        <button 
                            onClick={() => handleDisconnect(s)}
                            className="h-7 w-7 flex items-center justify-center text-zinc-500 hover:text-rose-500 hover:bg-zinc-800/50 transition-all"
                            title="Terminate"
                        >
                            <Power size={14} />
                        </button>
                        <div className="w-px h-3 bg-zinc-800 mx-1" />
                        <button className="h-7 w-7 flex items-center justify-center text-zinc-600 hover:text-zinc-100 transition-all">
                            <ChevronRight size={14} />
                        </button>
                    </div>
                )}
                footer={
                    <div className="h-10 bg-[#0c0c0e] border-t border-zinc-800/50 flex items-center justify-between px-4">
                        <div className="flex items-center gap-3">
                            <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">
                                {sessions.length} ACCOUNTING STREAMS
                            </span>
                        </div>

                        <div className="flex items-center gap-6">
                            <div className="flex items-center gap-2">
                                <span className="text-[10px] font-bold text-zinc-600 uppercase tracking-tighter">Density</span>
                                <select 
                                    className="bg-zinc-950 border border-zinc-800 text-[10px] font-bold text-zinc-300 px-1.5 py-0.5 rounded-sm focus:outline-none focus:border-zinc-700"
                                    value={pageSize}
                                    onChange={(e) => setPageSize(Number(e.target.value))}
                                >
                                    <option value={10}>10</option>
                                    <option value={20}>20</option>
                                    <option value={50}>50</option>
                                    <option value={100}>100</option>
                                </select>
                            </div>

                            <div className="flex items-center gap-1">
                                <button className="p-1 text-zinc-600 hover:text-zinc-300 disabled:opacity-20 transition-colors">
                                    <IconChevronLeft size={16} />
                                </button>
                                <span className="text-[10px] font-mono font-bold text-zinc-400 px-2">
                                    01 <span className="text-zinc-700 mx-1">/</span> {Math.ceil(sessions.length / pageSize) || 1}
                                </span>
                                <button className="p-1 text-zinc-600 hover:text-zinc-300 disabled:opacity-20 transition-colors">
                                    <IconChevronRight size={16} />
                                </button>
                            </div>
                        </div>
                    </div>
                }
            />
        </div>
    );
}

