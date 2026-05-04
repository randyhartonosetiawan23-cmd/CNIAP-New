// [2026-05-04] Antigravity
// CHANGE  : Created BandwidthProfileTable with high-density industrial design
// REASON  : Providing clear visibility into QoS parameters (Burst, Priority, Limits)
// IMPACT  : RADIUS Management Plane
// REF     : BANDWIDTH-MGMT-IMPL

import React from 'react';
import { DataTable } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { 
    IconEdit as Edit, 
    IconTrash as Trash,
    IconSearch as Search,
    IconRefresh as Refresh,
    IconBolt as Bolt,
    IconArrowUpRight as Up,
    IconArrowDownLeft as Down
} from '@tabler/icons-react';
import type { BandwidthProfile } from '@/types';

interface BandwidthProfileTableProps {
    data: BandwidthProfile[];
    loading: boolean;
    onEdit: (profile: BandwidthProfile) => void;
    onDelete: (profile: BandwidthProfile) => void;
    searchQuery: string;
    onSearchChange: (val: string) => void;
    onRefresh: () => void;
}

export const BandwidthProfileTable: React.FC<BandwidthProfileTableProps> = ({
    data,
    loading,
    onEdit,
    onDelete,
    searchQuery,
    onSearchChange,
    onRefresh
}) => {
    const formatBps = (bps: number) => {
        if (bps >= 1000000) return `${(bps / 1000000).toFixed(1)} Mbps`;
        if (bps >= 1000) return `${(bps / 1000).toFixed(0)} Kbps`;
        return `${bps} bps`;
    };

    const columns = [
        {
            header: 'Template Name',
            accessorKey: 'name',
            cell: (row: BandwidthProfile) => (
                <div className="flex flex-col">
                    <span className="font-bold text-zinc-100">{row.name}</span>
                    <span className="text-xs text-zinc-500 font-mono truncate max-w-[200px]">
                        {row.description || 'No description'}
                    </span>
                </div>
            )
        },
        {
            header: 'Base Limits (RX/TX)',
            cell: (row: BandwidthProfile) => (
                <div className="flex items-center gap-3 font-mono text-sm">
                    <div className="flex items-center gap-1 text-cyan-400">
                        <Down className="w-3 h-3" />
                        <span>{formatBps(row.download_limit)}</span>
                    </div>
                    <div className="w-[1px] h-3 bg-zinc-700" />
                    <div className="flex items-center gap-1 text-emerald-400">
                        <Up className="w-3 h-3" />
                        <span>{formatBps(row.upload_limit)}</span>
                    </div>
                </div>
            )
        },
        {
            header: 'Burst Configuration',
            cell: (row: BandwidthProfile) => {
                const hasBurst = row.download_burst_limit || row.upload_burst_limit;
                if (!hasBurst) return <span className="text-zinc-600 font-mono text-xs italic">Disabled</span>;
                
                return (
                    <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-amber-500 font-bold">
                            <Bolt className="w-3 h-3" />
                            <span>Active</span>
                        </div>
                        <span className="text-[11px] text-zinc-400 font-mono">
                            Up to {formatBps(row.download_burst_limit || 0)} burst
                        </span>
                    </div>
                );
            }
        },
        {
            header: 'Priority',
            accessorKey: 'priority',
            cell: (row: BandwidthProfile) => {
                const colors: Record<number, string> = {
                    1: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
                    8: 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20',
                };
                
                return (
                    <Badge className={colors[row.priority] || 'bg-cyan-500/10 text-cyan-500 border-cyan-500/20'}>
                        P{row.priority}
                    </Badge>
                );
            }
        },
        {
            header: 'Actions',
            id: 'actions',
            cell: (p: unknown) => {
                const row = p as BandwidthProfile;
                return (
                    <div className="flex justify-end gap-2">
                        <button 
                            onClick={() => onEdit(row)}
                            className="p-1.5 hover:bg-zinc-800 rounded-md text-zinc-400 hover:text-cyan-400 transition-colors"
                            title="Edit Template"
                        >
                            <Edit className="w-4 h-4" />
                        </button>
                        <button 
                            onClick={() => onDelete(row)}
                            className="p-1.5 hover:bg-red-500/10 rounded-md text-zinc-400 hover:text-red-500 transition-colors"
                            title="Delete Template"
                        >
                            <Trash className="w-4 h-4" />
                        </button>
                    </div>
                );
            }
        }
    ];

    return (
        <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl overflow-hidden shadow-2xl shadow-black/40">
            <div className="p-4 border-b border-zinc-800 flex flex-col md:flex-row gap-4 items-center justify-between bg-zinc-900/80 backdrop-blur-md">
                <div className="relative w-full md:w-96">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                    <input 
                        type="text"
                        placeholder="Filter templates..."
                        value={searchQuery}
                        onChange={(e) => onSearchChange(e.target.value)}
                        className="w-full bg-black/40 border border-zinc-700 rounded-lg py-2 pl-10 pr-4 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-cyan-500/50 transition-all"
                    />
                </div>
                
                <div className="flex items-center gap-2 self-end md:self-auto">
                    <Button 
                        variant="ghost" 
                        size="sm" 
                        onClick={onRefresh}
                        className="text-zinc-500 hover:text-zinc-200"
                    >
                        <Refresh className="w-4 h-4 mr-2" /> Refresh
                    </Button>
                </div>
            </div>

            <DataTable 
                title="Bandwidth Templates"
                columns={columns as any}
                data={data}
                loading={loading}
            />
        </div>
    );
};
