// [2026-05-09] Antigravity
// CHANGE  : Overhauled NasTable for maximum operational density (WinBox 4.0 style)
// REASON  : Implement infrastructure-grade table density and semantic status visualization
// IMPACT  : NAS Inventory table
// REF     : NOC-OPERATIONAL-REDSIGN

"use client";

import React, { useMemo } from 'react';
import { DataTable, type Column } from '@/components/ui/DataTable';
import {
    IconEdit as Edit,
    IconTrash as Trash,
    IconExternalLink as ExternalLink,
    IconChevronLeft as ChevronLeft,
    IconChevronRight as ChevronRight
} from '@tabler/icons-react';
import { cn } from '@/lib/utils';
import type { NasRow, NasHealthResult, NasInventoryStatus } from '../nas-inventory.types';
import { 
    deriveStandardStatus 
} from './nas-inventory.utils';

interface NasTableProps {
    data: NasRow[];
    sites: { id: number; name: string; code: string }[];
    onEdit: (nas: NasRow) => void;
    onDelete: (nas: NasRow) => void;
    onAnalytics: (nas: NasRow) => void;
    loading: boolean;
    selectedNas?: NasRow[];
    onSelectionChange?: (selected: NasRow[]) => void;
    hidePagination?: boolean;
    footer?: React.ReactNode;
}

export function NasTable({
    data,
    sites,
    onEdit,
    onDelete,
    onAnalytics,
    loading,
    selectedNas = [],
    onSelectionChange = () => { },
    hidePagination = false,
    footer
}: NasTableProps): React.ReactElement {

    const columns = useMemo((): Column<NasRow>[] => [
        {
            header: 'Infrastructure Identity',
            columns: [
                {
                    header: 'Identity',
                    sortable: true,
                    cell: (n) => (
                        <div className="flex items-center gap-3 py-1 group/id cursor-pointer" onClick={() => onAnalytics(n)}>
                            <div className={cn(
                                "w-1 h-3 rounded-full",
                                n.is_enabled ? "bg-emerald-500" : "bg-zinc-700"
                            )} />
                            <div className="flex flex-col">
                                <span className="font-semibold text-zinc-100 group-hover/id:text-blue-400 transition-colors tracking-tight text-[12px]">
                                    {n.shortname || n.nasname}
                                </span>
                                <span className="text-[10px] text-zinc-400 font-medium tabular-nums">
                                    {n.nasname}
                                </span>
                            </div>
                        </div>
                    )
                },
                {
                    header: 'Hardware Specification',
                    cell: (n) => (
                        <div className="flex flex-col">
                            <span className="text-zinc-400 font-medium tabular-nums text-[11px]">
                                {n.vendor || n.type || 'Generic'} {n.model ? `/ ${n.model}` : ''}
                            </span>
                            <span className="text-[10px] text-zinc-400 font-medium tabular-nums">
                                MAC: {n.management_mac || '---'}
                            </span>
                        </div>
                    )
                }
            ]
        },
        {
            header: 'Network & Health',
            columns: [
                {
                    header: 'RADIUS Config',
                    cell: (n) => (
                        <div className="flex flex-col">
                            <span className="text-zinc-300 font-medium tabular-nums text-[11px]">
                                Port: {n.ports || 1812} / SNMP: {n.snmp_version?.startsWith('v') ? n.snmp_version : `v${n.snmp_version || '2c'}`}
                            </span>
                            <span className="text-[10px] text-zinc-400 font-medium">
                                {sites.find(s => s.id === n.site_id)?.name || 'Default Site'}
                            </span>
                        </div>
                    )
                },
                {
                    header: 'Operational Status',
                    align: 'center',
                    cell: (n) => {
                        const status = deriveStandardStatus(n);
                        
                        const config: Record<NasInventoryStatus, { color: string; bg: string; label: string }> = {
                            operational: { color: 'text-emerald-400', bg: 'bg-emerald-500/10', label: 'Online' },
                            warning: { color: 'text-amber-400', bg: 'bg-amber-500/10', label: 'Degraded' },
                            critical: { color: 'text-rose-400', bg: 'bg-rose-500/10', label: 'Critical' },
                            offline: { color: 'text-rose-400', bg: 'bg-rose-500/10', label: 'Offline' }, // Red for Down/Offline
                            maintenance: { color: 'text-purple-400', bg: 'bg-purple-500/10', label: 'Maint' },
                            unmanaged: { color: 'text-zinc-500', bg: 'bg-zinc-900', label: 'Unmanaged' } // Gray for Disabled/Unknown
                        };

                        const { color, bg, label } = config[status] || config.operational;
                        
                        return (
                            <div className={cn(
                                "inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium border border-zinc-800/50",
                                bg, color
                            )}>
                                <div className={cn("w-1 h-1 rounded-full", color.replace('text-', 'bg-'))} />
                                {label}
                            </div>
                        );
                    }
                }
            ]
        },
        {
            header: 'Performance Telemetry',
            columns: [
                {
                    header: 'Sessions',
                    align: 'right',
                    cell: (n) => {
                        const sessions = n.active_sessions ?? 0;
                        const isHigh = sessions > 800;
                        return (
                            <div className="flex flex-col items-end gap-1">
                                <span className={cn(
                                    "font-bold tabular-nums text-[12px] leading-none",
                                    isHigh ? "text-amber-400" : "text-blue-400"
                                )}>
                                    {sessions.toLocaleString()}
                                </span>
                                <div className="h-1 w-12 bg-zinc-800 rounded-full overflow-hidden">
                                    <div 
                                        className={cn("h-full transition-all duration-500", isHigh ? "bg-amber-500/60" : "bg-blue-500/60")} 
                                        style={{ width: `${Math.min(100, (sessions / 1000) * 100)}%` }} 
                                    />
                                </div>
                            </div>
                        );
                    }
                },
                {
                    header: 'Throughput (IN/OUT)',
                    align: 'right',
                    cell: (n) => {
                        const formatBandwidth = (bps: number) => {
                            const mbps = bps / 1000000;
                            return mbps >= 1000 
                                ? `${(mbps / 1000).toFixed(2)} Gb` 
                                : `${mbps.toFixed(1)} Mb`;
                        };
                        return (
                            <div className="flex items-center gap-3 tabular-nums text-[11px] font-bold">
                                <div className="flex flex-col items-end">
                                    <span className="text-zinc-500 text-[8px] font-bold tracking-widest uppercase opacity-60">Rx</span>
                                    <span className="text-cyan-400">{formatBandwidth(n.traffic_in_bps || 0)}</span>
                                </div>
                                <div className="flex flex-col items-end">
                                    <span className="text-zinc-500 text-[8px] font-bold tracking-widest uppercase opacity-60">Tx</span>
                                    <span className="text-cyan-400">{formatBandwidth(n.traffic_out_bps || 0)}</span>
                                </div>
                            </div>
                        );
                    }
                },
                {
                    header: 'Latency',
                    align: 'center',
                    cell: (n) => {
                        const lat = n.latency_ms || 0;
                        return (
                            <span className={cn(
                                "font-semibold tabular-nums text-[12px]",
                                lat > 100 ? 'text-rose-400' : lat > 50 ? 'text-amber-400' : 'text-emerald-400'
                            )}>
                                {lat > 0 ? `${lat} ms` : '--'}
                            </span>
                        );
                    }
                }
            ]
        },
        {
            header: 'Compliance',
            columns: [
                {
                    header: 'Monitoring',
                    cell: (n) => (
                        <div className="flex items-center gap-2">
                            <div className={cn("w-1.5 h-1.5 rounded-full", n.is_monitored ? "bg-emerald-500" : "bg-zinc-700")} />
                            <span className="text-[11px] font-medium text-zinc-500">
                                {n.is_monitored ? 'Zabbix' : 'None'}
                            </span>
                        </div>
                    )
                },
                {
                    header: 'Lock',
                    align: 'center',
                    cell: (n) => (
                        <div className={cn(
                            "px-2 py-0.5 rounded text-[10px] font-semibold",
                            n.is_enabled ? "text-emerald-500 bg-emerald-500/5" : "text-rose-500 bg-rose-500/5"
                        )}>
                            {n.is_enabled ? 'Live' : 'Locked'}
                        </div>
                    )
                }
            ]
        }
    ], [sites, onAnalytics]);

    return (
        <div className="relative bg-[#0c0c0d]">
            <DataTable<NasRow>
                data={data}
                columns={columns}
                loading={loading}
                actions={(n: NasRow) => (
                    <div className="flex items-center gap-1 opacity-20 group-hover:opacity-100 transition-all duration-200">
                        <button 
                            onClick={() => onEdit(n)}
                            className="p-1.5 text-zinc-500 hover:text-zinc-100 hover:bg-zinc-800 transition-all"
                        >
                            <Edit size={14} />
                        </button>
                        <button 
                            onClick={() => onAnalytics(n)}
                            className="p-1.5 text-zinc-500 hover:text-blue-400 hover:bg-zinc-800 transition-all"
                        >
                            <ExternalLink size={14} />
                        </button>
                        <button 
                            onClick={() => onDelete(n)}
                            className="p-1.5 text-zinc-500 hover:text-rose-400 hover:bg-zinc-800 transition-all"
                        >
                            <Trash size={14} />
                        </button>
                    </div>
                )}
                enableRowSelection
                _selectedRows={selectedNas}
                onSelectionChange={onSelectionChange}
                density="compact"
                hidePagination={hidePagination}
                borderless
                rowClassName="group transition-colors hover:bg-zinc-900/40"
                footer={(table) => (
                    <td colSpan={11} className="px-4 py-1.5 bg-zinc-900/50">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 text-[10px] font-bold text-zinc-500 tracking-wider">
                                <span>Registry Navigation</span>
                                <div className="w-1 h-1 rounded-full bg-zinc-800" />
                                <span className="text-zinc-300 font-mono">
                                    {table.getPageCount() > 1 
                                        ? `Page ${table.getState().pagination.pageIndex + 1} / ${table.getPageCount()}`
                                        : `${data.length} Assets Synchronized`
                                    }
                                </span>
                            </div>
                            
                            <div className="flex items-center gap-6">
                                <div className="flex items-center gap-2">
                                    <span className="text-[10px] font-bold text-zinc-500 tracking-wider">Show</span>
                                    <div className="flex items-center bg-zinc-950 border border-zinc-800 rounded-sm overflow-hidden">
                                        {[10, 20, 50, 100].map((size) => (
                                            <button
                                                key={size}
                                                onClick={() => table.setPageSize(size)}
                                                className={cn(
                                                    "px-2.5 py-0.5 text-[10px] font-bold transition-all border-r last:border-0 border-zinc-800 tabular-nums",
                                                    table.getState().pagination.pageSize === size 
                                                        ? "bg-zinc-800 text-zinc-100" 
                                                        : "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900"
                                                )}
                                            >
                                                {size}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {table.getPageCount() > 1 && (
                                    <div className="flex items-center gap-1 border-l border-zinc-800/60 pl-6">
                                        <button
                                            onClick={() => table.previousPage()}
                                            disabled={!table.getCanPreviousPage()}
                                            className="p-1 hover:bg-zinc-800 text-zinc-500 hover:text-zinc-200 disabled:opacity-20 transition-all border border-zinc-800 rounded"
                                        >
                                            <ChevronLeft size={14} />
                                        </button>
                                        <button
                                            onClick={() => table.nextPage()}
                                            disabled={!table.getCanNextPage()}
                                            className="p-1 hover:bg-zinc-800 text-zinc-500 hover:text-zinc-200 disabled:opacity-20 transition-all border border-zinc-800 rounded"
                                        >
                                            <ChevronRight size={14} />
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>
                    </td>
                )}
            />
        </div>
    );
}
