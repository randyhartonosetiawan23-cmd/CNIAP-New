// [2026-05-18] engineer@sistem.id
// CHANGE  : Refactored BandwidthProfileTable to use `@carbon/icons-react` icons, lightweight actions, and dynamic table footer for parity with NasTable
// REASON  : User request: complete visual parity and components consistency with NAS Table
// IMPACT  : RADIUS QoS datagrid layout, pagination, and interactions
// REF     : NOC-OPERATIONAL-REDSIGN, WINBOX-UX-REDESIGN

"use client";

import React from 'react';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { 
    Flash as Bolt,
    ArrowUp as Up,
    ArrowDown as Down,
    Catalog as QrCode,
    Time as Clock,
    Activity as ChartLine,
    TrashCan as Trash,
    Edit,
    ChevronLeft,
    ChevronRight
} from '@carbon/icons-react';
import type { BandwidthProfile } from '@/types';
import { cn } from '@/lib/utils';

interface BandwidthProfileTableProps {
    data: BandwidthProfile[];
    loading: boolean;
    onEdit: (profile: BandwidthProfile) => void;
    onDelete: (profile: BandwidthProfile) => void;
    onRefresh: () => void;
}

export const BandwidthProfileTable: React.FC<BandwidthProfileTableProps> = ({
    data,
    loading,
    onEdit,
    onDelete,
    onRefresh: _onRefresh
}) => {
    const formatBps = (bps: number | null | undefined) => {
        if (bps === null || bps === undefined) return '-';
        if (bps >= 1000000) return `${(bps / 1000000).toFixed(1)}M`;
        if (bps >= 1000) return `${(bps / 1000).toFixed(0)}K`;
        return `${bps}`;
    };

    const columns: Column<BandwidthProfile>[] = [
        {
            header: 'Identity',
            id: 'name',
            accessorKey: 'name',
            cell: (row: BandwidthProfile) => (
                <div className="flex items-center gap-3 group/identity min-w-[200px]">
                    <div className="w-8 h-8 bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0 rounded shadow-inner">
                        <QrCode size={14} className="text-zinc-500 group-hover/identity:text-zinc-300 transition-colors" />
                    </div>
                    <div className="flex flex-col min-w-0">
                        <span className="font-bold text-zinc-200 text-[12px] truncate leading-none mb-1">
                            {row.name}
                        </span>
                        <span className="text-[10px] text-zinc-500 font-medium truncate">
                            {row.description || 'Global QoS default'}
                        </span>
                    </div>
                </div>
            )
        },
        {
            header: 'Limits Specification',
            id: 'limits_specification',
            cell: (row: BandwidthProfile) => (
                <div className="flex flex-col gap-1 min-w-[140px]">
                    <div className="flex items-center gap-2">
                        <Down size={12} className="text-blue-400" />
                        <span className="text-[11px] font-mono font-bold text-zinc-300 tabular-nums">
                            {formatBps(row.download_limit)}
                        </span>
                    </div>
                    <div className="flex items-center gap-2">
                        <Up size={12} className="text-emerald-400" />
                        <span className="text-[11px] font-mono font-bold text-zinc-300 tabular-nums">
                            {formatBps(row.upload_limit)}
                        </span>
                    </div>
                </div>
            )
        },
        {
            header: 'Burst Engine',
            id: 'burst_engine',
            cell: (row: BandwidthProfile) => {
                const hasBurst = !!(row.download_burst_limit || row.upload_burst_limit);
                if (!hasBurst) return <span className="text-[10px] text-zinc-600 italic">Inactive</span>;
                
                return (
                    <div className="flex flex-col gap-1 min-w-[140px]">
                        <div className="flex items-center gap-2">
                            <Bolt size={12} className="text-amber-400" />
                            <span className="text-[11px] font-mono font-bold text-zinc-300 tabular-nums">
                                {formatBps(row.download_burst_limit)} / {formatBps(row.upload_burst_limit)}
                            </span>
                        </div>
                        <div className="flex items-center gap-2">
                            <Clock size={12} className="text-zinc-600" />
                            <span className="text-[9px] font-bold text-zinc-500 uppercase tracking-tighter">
                                {row.download_burst_time || 0}s window
                            </span>
                        </div>
                    </div>
                );
            }
        },
        {
            header: 'Industrial Priority',
            id: 'priority',
            cell: (row: BandwidthProfile) => {
                const config: Record<number, { label: string, color: string }> = {
                    1: { label: 'CRIT', color: 'text-rose-400 bg-rose-500/10 border-rose-500/20' },
                    2: { label: 'HIGH', color: 'text-amber-400 bg-amber-500/10 border-amber-500/20' },
                    4: { label: 'MED', color: 'text-blue-400 bg-blue-500/10 border-blue-500/20' },
                    8: { label: 'BEST', color: 'text-zinc-500 bg-zinc-500/10 border-zinc-500/20' },
                };
                const c = config[row.priority] || config[8];
                return (
                    <div className={cn(
                        "px-2 py-0.5 border text-[9px] font-bold rounded text-center w-fit",
                        c.color
                    )}>
                        {c.label} P{row.priority}
                    </div>
                );
            }
        },
        {
            header: 'Policy Quota',
            id: 'max_data_mb',
            cell: (row: BandwidthProfile) => row.max_data_mb ? (
                <div className="flex flex-col min-w-[80px]">
                    <span className="text-[11px] font-mono font-bold text-zinc-300 tabular-nums">{row.max_data_mb} MB</span>
                    <span className="text-[9px] font-bold text-zinc-600 uppercase">Hard limit</span>
                </div>
            ) : (
                <span className="text-[10px] text-zinc-600 block italic">Unlimited</span>
            )
        }
    ];

    return (
        <DataTable<BandwidthProfile> 
            columns={columns}
            data={data}
            loading={loading}
            density="compact"
            borderless
            minRows={10}
            rowClassName="group transition-all duration-200"
            actions={(row: BandwidthProfile) => (
                <div className="flex items-center justify-center gap-1 opacity-40 group-hover:opacity-100 transition-all duration-200">
                    <button
                        onClick={() => {}}
                        className="p-1.5 text-zinc-500 hover:text-emerald-400 hover:bg-zinc-800 transition-all"
                        title="Real-time analytics"
                    >
                        <ChartLine size={14} />
                    </button>
                    <button
                        onClick={() => onEdit(row)}
                        className="p-1.5 text-zinc-500 hover:text-zinc-100 hover:bg-zinc-800 transition-all"
                        title="Modify configuration"
                    >
                        <Edit size={14} />
                    </button>
                    <button
                        onClick={() => onDelete(row)}
                        className="p-1.5 text-zinc-500 hover:text-rose-400 hover:bg-zinc-800 transition-all"
                        title="Purge template"
                    >
                        <Trash size={14} />
                    </button>
                </div>
            )}
            footer={(table) => (
                <td colSpan={6} className="px-4 py-3 bg-[#0f0f11] border-t border-zinc-800/50">
                    {data.length > 0 && (
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 text-[10px] font-bold text-zinc-500 tracking-wider">
                                <span>Registry navigation</span>
                                <div className="w-1 h-1 rounded-full bg-zinc-800" />
                                <span className="text-zinc-300 font-mono">
                                    {table.getPageCount() > 1
                                        ? `Page ${table.getState().pagination.pageIndex + 1} / ${table.getPageCount()}`
                                        : `${data.length} templates synchronized`
                                    }
                                </span>
                            </div>

                            <div className="flex items-center gap-6">
                                <div className="flex items-center gap-2">
                                    <span className="text-[10px] font-bold text-zinc-500 tracking-wider">Rows per page</span>
                                    <div className="flex items-center bg-zinc-950 border border-zinc-800 rounded overflow-hidden">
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
                    )}
                </td>
            )}
        />
    );
};
