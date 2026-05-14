// [2026-05-14] Antigravity
// CHANGE  : Refactored BandwidthProfileTable for high-density NOC-grade operations
// REASON  : Consistency with NAS and Identity Registry standards
// IMPACT  : RADIUS QoS operational interface UX
// REF     : NOC-OPERATIONAL-REDSIGN, WINBOX-UX-REDESIGN

"use client";

import React, { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { 
    IconBolt as Bolt,
    IconArrowUpRight as Up,
    IconArrowDownLeft as Down,
    IconQrcode as QrCode,
    IconClock as Clock,
    IconChartLine as ChartLine,
    IconTrash as Trash,
    IconEdit as Edit,
    IconChevronLeft,
    IconChevronRight
} from '@tabler/icons-react';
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
    onRefresh
}) => {
    const [pageSize, setPageSize] = useState(20);

    const formatBps = (bps: number | null | undefined) => {
        if (bps === null || bps === undefined) return '-';
        if (bps >= 1000000) return `${(bps / 1000000).toFixed(1)}M`;
        if (bps >= 1000) return `${(bps / 1000).toFixed(0)}K`;
        return `${bps}`;
    };

    const columns: Column<BandwidthProfile>[] = [
        {
            header: 'Identity',
            accessorKey: 'name',
            cell: (row: BandwidthProfile) => (
                <div className="flex items-center gap-3 group/identity min-w-[200px]">
                    <div className="w-8 h-8 bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0 rounded-sm shadow-inner">
                        <QrCode size={14} className="text-zinc-500 group-hover/identity:text-zinc-300 transition-colors" />
                    </div>
                    <div className="flex flex-col min-w-0">
                        <span className="font-bold text-zinc-200 text-[12px] truncate leading-none mb-1">
                            {row.name}
                        </span>
                        <span className="text-[10px] text-zinc-500 font-medium truncate">
                            {row.description || 'Global QoS Default'}
                        </span>
                    </div>
                </div>
            )
        },
        {
            header: 'Limits Spec',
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
                                {row.download_burst_time || 0}s Window
                            </span>
                        </div>
                    </div>
                );
            }
        },
        {
            header: 'Industrial Priority',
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
                        "px-2 py-0.5 border text-[9px] font-bold rounded-sm text-center w-fit",
                        c.color
                    )}>
                        {c.label} P{row.priority}
                    </div>
                );
            }
        },
        {
            header: 'Policy Quota',
            cell: (row: BandwidthProfile) => row.max_data_mb ? (
                <div className="flex flex-col min-w-[80px]">
                    <span className="text-[11px] font-mono font-bold text-zinc-300 tabular-nums">{row.max_data_mb} MB</span>
                    <span className="text-[9px] font-bold text-zinc-600 uppercase">Hard Limit</span>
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
            onRefresh={onRefresh}
            density="compact"
            actions={(row: BandwidthProfile) => (
                <div className="flex items-center gap-1.5">
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {}}
                        className="h-7 w-7 p-0 rounded-none hover:bg-emerald-500/10 hover:text-emerald-400 text-zinc-600 transition-all active:scale-90"
                        title="Real-time Analytics"
                    >
                        <ChartLine size={13} />
                    </Button>
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onEdit(row)}
                        className="h-7 w-7 p-0 rounded-none hover:bg-zinc-100 hover:text-zinc-950 text-zinc-600 transition-all active:scale-90"
                        title="Modify Configuration"
                    >
                        <Edit size={13} />
                    </Button>
                    <div className="w-px h-3 bg-zinc-800 mx-1" />
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onDelete(row)}
                        className="h-7 w-7 p-0 rounded-none hover:bg-rose-500 hover:text-white text-zinc-600 transition-all active:scale-90"
                        title="Purge Template"
                    >
                        <Trash size={13} />
                    </Button>
                </div>
            )}
            footer={
                <div className="h-10 bg-[#111113] border-t border-zinc-800/50 flex items-center justify-between px-4">
                    <div className="flex items-center gap-3">
                        <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">
                            {data.length} Templates Synchronized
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
                                01 <span className="text-zinc-700 mx-1">/</span> {Math.ceil(data.length / pageSize) || 1}
                            </span>
                            <button className="p-1 text-zinc-600 hover:text-zinc-300 disabled:opacity-20 transition-colors">
                                <IconChevronRight size={16} />
                            </button>
                        </div>
                    </div>
                </div>
            }
        />
    );
};
