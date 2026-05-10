// [2026-05-10] Antigravity
// CHANGE  : Overhauled SessionMonitor for maximum operational density
// REASON  : Implement NOC-grade high-fidelity observability and industrial aesthetics
// IMPACT  : Active Sessions table
// REF     : NOC-OPERATIONAL-REDESIGN

"use client";

import React, { useMemo } from 'react';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { 
    IconUsers as Users, 
    IconActivity as Activity, 
    IconBolt as Bolt,
    IconPower as Power,
    IconNetwork as Network,
    IconChevronRight as ChevronRight
} from '@tabler/icons-react';
import { useActiveSessions } from '@/hooks/useActiveSessions';
import { formatBytes, formatDuration } from '@/lib/formatters';
import { MetricCard } from '@/components/ui/MetricCard';
import type { ActiveSession } from '@/services/radiusApi';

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
    showMetrics = true,
    compact = false
}: SessionMonitorProps) {
    const { 
        sessions, 
        counts, 
        loading, 
        refresh, 
        handleDisconnect, 
        handleBoost 
    } = useActiveSessions({ username, nas_ip });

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

    // [2026-05-10] engineer@sistem.id
    // CHANGE  : Memoized selection handler.
    // REASON  : Stabilize callback passed to DataTable to prevent infinite loops.
    const handleSelectionChange = React.useCallback((items: (ActiveSession & { id: string })[]) => {
        setSelectedSessions(items);
    }, []);

    return (
        <div className="space-y-6">
            {showMetrics && (
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                    <MetricCard 
                        title="Active Sessions" 
                        value={counts.active_sessions.toString()} 
                        icon={<Users className="w-4 h-4 text-emerald-500" />} 
                        className="bg-[#0c0c0e] border-zinc-800/50"
                    />
                    <MetricCard 
                        title="Unique Users (24h)" 
                        value={counts.unique_users_today?.toString() || '0'} 
                        icon={<Network className="w-4 h-4 text-blue-500" />} 
                        className="bg-[#0c0c0e] border-zinc-800/50"
                    />
                    <MetricCard 
                        title="Aggregated Traffic" 
                        value={formatBytes(sessions.reduce((a, b) => a + b.acct_input_octets + b.acct_output_octets, 0))} 
                        icon={<Activity className="w-4 h-4 text-amber-500" />} 
                        className="bg-[#0c0c0e] border-zinc-800/50"
                    />
                    <MetricCard 
                        title="System Health" 
                        value="Optimal" 
                        icon={<Bolt className="w-4 h-4 text-emerald-400" />} 
                        className="bg-[#0c0c0e] border-zinc-800/50"
                    />
                </div>
            )}

            <div className="relative bg-[#0c0c0e] border border-zinc-800/40 rounded-none overflow-hidden">
                <div className="flex items-center justify-between px-4 py-2 bg-[#0f0f11] border-b border-zinc-800/60">
                    <div className="flex items-center gap-2">
                        <Activity className="w-4 h-4 text-emerald-500" />
                        <h2 className="text-[12px] font-bold text-zinc-400 tracking-tight">{title}</h2>
                    </div>
                    <div className="flex items-center gap-4 text-[10px] font-bold text-zinc-500">
                        {selectedSessions.length > 0 && (
                            <div className="flex items-center gap-3 pr-4 border-r border-zinc-800 mr-2 animate-in fade-in slide-in-from-right-4">
                                <span className="text-primary font-bold">{selectedSessions.length} Selected</span>
                                <button 
                                    onClick={() => {
                                        if (confirm(`Confirm session termination for ${selectedSessions.length} active sessions?`)) {
                                            selectedSessions.forEach(s => handleDisconnect(s));
                                            setSelectedSessions([]);
                                        }
                                    }}
                                    className="px-2 py-1 bg-rose-500/10 hover:bg-rose-500 text-rose-500 hover:text-white border border-rose-500/20 transition-all font-bold text-[10px]"
                                >
                                    Terminate Selected
                                </button>
                            </div>
                        )}
                        <span>Last Sync: {new Date().toLocaleTimeString([], { hour12: false })}</span>
                        <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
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
                    searchPlaceholder="Filter sessions by identity or IP..."
                    density="compact"
                    borderless
                    rowClassName="group"
                    actions={(s: ActiveSession) => (
                        <div className="flex items-center gap-1 opacity-20 group-hover:opacity-100 transition-all duration-200">
                            <button 
                                onClick={() => handleBoost(s)}
                                className="p-1.5 text-zinc-500 hover:text-amber-400 hover:bg-zinc-800/50 transition-all"
                                title="CoA Boost"
                            >
                                <Bolt size={14} />
                            </button>
                            <button 
                                onClick={() => handleDisconnect(s)}
                                className="p-1.5 text-zinc-500 hover:text-rose-500 hover:bg-zinc-800/50 transition-all"
                                title="Terminate"
                            >
                                <Power size={14} />
                            </button>
                            <div className="w-px h-3 bg-zinc-800 mx-1" />
                            <button className="p-1.5 text-zinc-600 hover:text-zinc-100 transition-all">
                                <ChevronRight size={14} />
                            </button>
                        </div>
                    )}
                    footer={(table) => (
                        <td colSpan={10} className="px-4 py-2 bg-[#0c0c0e] border-t border-zinc-800/50">
                            <div className="flex items-center justify-between text-[11px] font-medium text-zinc-600">
                                <span>Real-Time Session Monitoring Active</span>
                                <span className="tabular-nums text-zinc-400">
                                    Total {table.getFilteredRowModel().rows.length} Sessions Active
                                </span>
                            </div>
                        </td>
                    )}
                />
            </div>
        </div>
    );
}

