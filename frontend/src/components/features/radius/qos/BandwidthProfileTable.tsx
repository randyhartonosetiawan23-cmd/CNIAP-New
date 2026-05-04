// [2026-05-04] Antigravity
// CHANGE  : Refined BandwidthProfileTable to achieve absolute visual parity with NAS registry standards
// REASON  : Aligning header terminology and action hierarchy with established "Pure Enterprise Zinc" patterns
// IMPACT  : Bandwidth Profiles Registry
// REF     : UI-UX-PROFESSIONALIZATION

import React, { useMemo } from 'react';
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
    IconPencil as Pencil
} from '@tabler/icons-react';
import type { BandwidthProfile } from '@/types';
import { cn } from '@/lib/utils';
import { IndustrialRegistry, RegistryHeader } from '@/components/ui/IndustrialRegistry';

interface BandwidthProfileTableProps {
    data: BandwidthProfile[];
    loading: boolean;
    onEdit: (profile: BandwidthProfile) => void;
    onDelete: (profile: BandwidthProfile) => void;
    onRefresh: () => void;
    totalCount?: number;
}

export const BandwidthProfileTable: React.FC<BandwidthProfileTableProps> = ({
    data,
    loading,
    onEdit,
    onDelete,
    onRefresh,
    totalCount: _totalCount
}) => {
    const formatBps = (bps: number | null | undefined) => {
        if (bps === null || bps === undefined) return '-';
        if (bps >= 1000000) return `${(bps / 1000000).toFixed(1)}M`;
        if (bps >= 1000) return `${(bps / 1000).toFixed(0)}K`;
        return `${bps}`;
    };

    // [VALIDATION] Calculate operational readiness
    const compliantCount = useMemo(() => 
        data.filter(p => p.download_limit > 0 && p.upload_limit > 0).length
    , [data]);

    const columns: Column<BandwidthProfile>[] = [
// ... (columns logic remains same except color variables)
        {
            header: 'Identity',
            accessorKey: 'name',
            className: "min-w-[240px]",
            cell: (row: BandwidthProfile) => (
                <div className="flex items-center gap-4 py-1.5 group/identity">
                    <div className="w-11 h-11 bg-zinc-800 border border-zinc-800 flex items-center justify-center shrink-0 group-hover/identity:border-zinc-700 transition-all duration-300">
                        <QrCode className="w-5 h-5 text-zinc-400 group-hover/identity:text-zinc-100 transition-colors" />
                    </div>
                    <div className="flex flex-col min-w-0">
                        <span className="font-black text-zinc-100 uppercase tracking-tight text-[13px] truncate leading-none mb-1 group-hover/identity:text-primary transition-colors">
                            {row.name}
                        </span>
                        <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-widest truncate">
                            {row.description || 'Global QoS Default'}
                        </span>
                    </div>
                </div>
            )
        },
        {
            header: 'Limits Spec',
            className: "border-l border-zinc-800/60 min-w-[180px] pl-6",
            cell: (row: BandwidthProfile) => (
                <div className="flex flex-col gap-2">
                    <div className="flex items-center gap-3">
                        <div className="flex items-center gap-1.5 min-w-[70px]">
                            <Down className="w-3.5 h-3.5 text-cyan-500" />
                            <span className="text-[12px] font-mono font-black text-zinc-100 tracking-tighter tabular-nums">
                                {formatBps(row.download_limit)}
                            </span>
                        </div>
                        <div className="flex-1 h-[3px] bg-zinc-800 relative overflow-hidden">
                            <div 
                                className="absolute left-0 top-0 bottom-0 bg-cyan-500/40 transition-all duration-500" 
                                style={{ width: `${Math.min(100, (row.download_limit / 104857600) * 100)}%` }} 
                            />
                        </div>
                    </div>
                    <div className="flex items-center gap-3">
                        <div className="flex items-center gap-1.5 min-w-[70px]">
                            <Up className="w-3.5 h-3.5 text-success" />
                            <span className="text-[12px] font-mono font-black text-zinc-100 tracking-tighter tabular-nums">
                                {formatBps(row.upload_limit)}
                            </span>
                        </div>
                        <div className="flex-1 h-[3px] bg-zinc-800 relative overflow-hidden">
                            <div 
                                className="absolute left-0 top-0 bottom-0 bg-success/40 transition-all duration-500" 
                                style={{ width: `${Math.min(100, (row.upload_limit / 104857600) * 100)}%` }} 
                            />
                        </div>
                    </div>
                </div>
            )
        },
        {
            header: 'Burst Engine',
            className: "border-l border-zinc-800/60 min-w-[160px] pl-6",
            cell: (row: BandwidthProfile) => {
                const hasBurst = !!(row.download_burst_limit || row.upload_burst_limit);
                if (!hasBurst) return <span className="text-[9px] font-black tracking-[0.2em] text-zinc-700 uppercase italic">Inactive</span>;
                
                return (
                    <div className="flex flex-col gap-2">
                        <div className="flex items-center gap-2">
                            <Bolt className="w-3.5 h-3.5 text-warning" />
                            <span className="text-[12px] font-mono font-black text-zinc-100 tabular-nums">
                                {formatBps(row.download_burst_limit)} <span className="text-zinc-600 text-[10px]">/</span> {formatBps(row.upload_burst_limit)}
                            </span>
                        </div>
                        <div className="flex items-center gap-2">
                            <Clock className="w-3.5 h-3.5 text-zinc-500" />
                            <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-tighter">
                                {row.download_burst_time || 0}s Window
                            </span>
                        </div>
                    </div>
                );
            }
        },
        {
            header: 'Priority',
            accessorKey: 'priority',
            className: "border-l border-zinc-800/60 w-[110px] pl-6",
            cell: (row: BandwidthProfile) => {
                const config: Record<number, { label: string, color: string }> = {
                    1: { label: 'CRIT', color: 'bg-destructive/10 text-destructive border-destructive/30' },
                    2: { label: 'HIGH', color: 'bg-warning/10 text-warning border-warning/30' },
                    4: { label: 'MED', color: 'bg-cyan-500/10 text-cyan-500 border-cyan-500/30' },
                    8: { label: 'BEST', color: 'bg-zinc-500/10 text-zinc-400 border-zinc-500/30' },
                };
                const c = config[row.priority] || config[8];
                return (
                    <div className={cn(
                        "px-2.5 py-1 border text-[9px] font-black uppercase tracking-[0.2em] text-center w-fit mx-auto",
                        c.color
                    )}>
                        {c.label} P{row.priority}
                    </div>
                );
            }
        },
        {
            header: 'Policy Quota',
            className: "border-l border-zinc-800/60 w-[130px] pl-6",
            cell: (row: BandwidthProfile) => row.max_data_mb ? (
                <div className="flex flex-col items-center gap-1">
                    <span className="text-[12px] font-mono font-black text-zinc-100 tabular-nums">{row.max_data_mb}MB</span>
                    <span className="text-[9px] font-black text-zinc-600 uppercase tracking-[0.1em]">Hard Limit</span>
                </div>
            ) : (
                <span className="text-[9px] font-black tracking-[0.2em] text-zinc-700 uppercase block text-center italic">Unlimited</span>
            )
        }
    ];

    return (
        <IndustrialRegistry>
            <DataTable<BandwidthProfile> 
                title={(
                    <RegistryHeader 
                        title="Traffic Quality Registry"
                        description="Active QoS Policy Governance Engine"
                        statusLabel="Templates Compliant"
                        statusCount={compliantCount}
                        totalCount={data.length}
                        statusColor={compliantCount === data.length ? 'success' : 'warning'}
                    />
                )}
                columns={columns}
                data={data}
                loading={loading}
                onRefresh={onRefresh}
                density="compact"
                actions={(row: BandwidthProfile) => (
                    <div className="flex items-center gap-2 px-2">
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => {}}
                            className="h-8 w-8 text-zinc-500 hover:text-zinc-100 hover:bg-zinc-800 border border-transparent hover:border-zinc-700 rounded-none transition-all"
                            title="Real-time Analytics"
                        >
                            <ChartLine className="w-4 h-4" />
                        </Button>
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => onEdit(row)}
                            className="h-8 w-8 text-zinc-500 hover:text-zinc-100 hover:bg-zinc-800 border border-transparent hover:border-zinc-700 rounded-none transition-all"
                            title="Modify Policy"
                        >
                            <Pencil className="w-4 h-4" />
                        </Button>
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => onDelete(row)}
                            className="h-8 w-8 text-zinc-500/60 hover:text-destructive hover:bg-destructive/10 border border-transparent hover:border-destructive/50 rounded-none transition-all"
                            title="Decommission Policy"
                        >
                            <Trash className="w-4 h-4" />
                        </Button>
                    </div>
                )}
            />
        </IndustrialRegistry>
    );
};
