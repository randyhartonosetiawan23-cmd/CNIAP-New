// [2026-05-10] Antigravity
// CHANGE  : Modernized SessionExplorerPanel for high-density forensic lookup
// REASON  : User feedback: align UI/UX patterns, eliminate legacy code, enforce industrial aesthetics
// IMPACT  : RADIUS Session Explorer tab
// REF     : NOC-UI-CONSISTENCY

"use client";

import React, { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getActiveSessions } from '@/services/radiusApi';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { 
    IconSearch as Search,
    IconWifiOff as WifiOff,
    IconClock as Clock,
    IconServer as Server,
    IconUser as User,
    IconActivity as Activity
} from '@tabler/icons-react';
import { formatBytes, formatDuration } from '@/lib/formatters';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { apiFetch } from '@/lib/api-client';
import type { ActiveSession } from '@/services/radiusApi';

export function SessionExplorerPanel() {
    const { showSuccess, showError } = useToast();
    const { confirmAction } = useConfirmAction();

    const { data: sessions = [], isLoading, refetch } = useQuery({
        queryKey: ['radius', 'sessions', 'active', 'explorer'],
        queryFn: () => getActiveSessions({ limit: 200 }),
        refetchInterval: 30000,
    });

    const handleDisconnect = (session: ActiveSession) => {
        confirmAction({
            title: "Disconnect User Session?",
            message: `Are you sure you want to terminate the active session for ${session.username}?`,
            type: "danger",
            confirmLabel: "Disconnect",
            onConfirm: async () => {
                try {
                    await apiFetch("/radius/sessions/disconnect", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            nas_ip: session.nas_ip_address,
                            username: session.username,
                            session_id: session.acct_session_id,
                        }),
                    });
                    showSuccess("Session Terminated", `User ${session.username} has been disconnected.`);
                    refetch();
                } catch (error: unknown) {
                    showError("Disconnect Failed", error instanceof Error ? error.message : "Error disconnecting session");
                }
            },
        });
    };

    const columns = useMemo((): Column<ActiveSession & { id: string }>[] => [
        {
            header: 'Identification',
            columns: [
                {
                    header: 'User Principal',
                    sortable: true,
                    cell: (s) => (
                        <div className="flex items-center gap-2 py-0.5">
                            <User size={12} className="text-zinc-500" />
                            <span className="font-bold text-zinc-100 text-[12px] tabular-nums">{s.username}</span>
                        </div>
                    )
                }
            ]
        },
        {
            header: 'Network Topology',
            columns: [
                {
                    header: 'Gateway Ip',
                    cell: (s) => (
                        <div className="flex items-center gap-2">
                            <Server size={12} className="text-zinc-600" />
                            <span className="text-[11px] text-zinc-400 font-mono">{s.nas_ip_address}</span>
                        </div>
                    )
                },
                {
                    header: 'Station Ip',
                    cell: (s) => (
                        <span className="text-[11px] text-blue-400 font-mono font-bold">{s.framed_ip_address || '0.0.0.0'}</span>
                    )
                }
            ]
        },
        {
            header: 'Telemetry',
            columns: [
                {
                    header: 'Uptime',
                    cell: (s) => (
                        <div className="flex items-center gap-2">
                            <Clock size={12} className="text-zinc-600" />
                            <span className="text-[11px] text-zinc-400 tabular-nums font-medium">
                                {formatDuration(s.duration_seconds || 0)}
                            </span>
                        </div>
                    )
                },
                {
                    header: 'Traffic (In/Out)',
                    align: 'right',
                    cell: (s) => (
                        <div className="flex items-center gap-3 tabular-nums text-[10px] font-bold">
                            <span className="text-emerald-500">rx: {formatBytes(s.acct_output_octets)}</span>
                            <span className="text-blue-500">tx: {formatBytes(s.acct_input_octets)}</span>
                        </div>
                    )
                }
            ]
        }
    ], []);

    const mappedData = useMemo(() => sessions.map((s, i) => ({
        ...s,
        id: s.acct_session_id || `exp-${i}`
    })), [sessions]);

    return (
        <div className="space-y-4">
            <div className="bg-[#0c0c0e] border border-zinc-800/60 overflow-hidden">
                <div className="flex items-center justify-between px-4 py-2 bg-[#0f0f11] border-b border-zinc-800/60">
                    <div className="flex items-center gap-2">
                        <Activity className="w-4 h-4 text-blue-500" />
                        <h2 className="text-[11px] font-bold text-zinc-400 tracking-tight uppercase tracking-widest">Forensic Lookup Grid</h2>
                    </div>
                    <div className="text-[10px] font-bold text-zinc-600 tabular-nums">
                        Sync Interval: 30s
                    </div>
                </div>

                <DataTable
                    data={mappedData}
                    columns={columns}
                    loading={isLoading}
                    onRefresh={refetch}
                    enableSearch
                    searchPlaceholder="Search by Principal, IP, or Gateway..."
                    density="compact"
                    borderless
                    rowClassName="group"
                    actions={(s) => (
                        <button
                            onClick={() => handleDisconnect(s)}
                            className="p-1.5 text-zinc-600 hover:text-rose-500 hover:bg-rose-500/10 transition-all opacity-0 group-hover:opacity-100"
                            title="Emergency Disconnect"
                        >
                            <WifiOff size={14} />
                        </button>
                    )}
                    footer={(table) => (
                        <td colSpan={10} className="px-4 py-2 bg-[#0c0c0e] border-t border-zinc-800/50">
                            <div className="flex items-center justify-between text-[10px] font-bold text-zinc-700 tracking-tight">
                                <span>High-Density Forensic Data Stream</span>
                                <span>Total {table.getFilteredRowModel().rows.length} Sessions Indexed</span>
                            </div>
                        </td>
                    )}
                />
            </div>
        </div>
    );
}
 );
}
