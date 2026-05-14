// [2026-05-14] Antigravity
// CHANGE  : Refactored ProfileTable for high-density NOC-grade operations
// REASON  : Consistency with NAS and Identity Registry standards
// IMPACT  : RADIUS Profiles operational interface UX
// REF     : NOC-OPERATIONAL-REDSIGN, WINBOX-UX-REDESIGN

"use client";

import React, { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { DataTable, type Column } from '@/components/ui/DataTable';
import {
    IconShieldLock as Shield,
    IconBolt as Zap,
    IconClock as Clock,
    IconLayersIntersect as Layers,
    IconSettings as Settings,
    IconTrash as Trash,
    IconInfoCircle as Info,
    IconCpu as Cpu,
    IconChevronLeft,
    IconChevronRight
} from '@tabler/icons-react';
import { cn } from '@/lib/utils';
import type { RadiusProfileRow } from './profile-management.types';
import type { BandwidthProfile } from '@/types';

interface ProfileTableProps {
    data: RadiusProfileRow[];
    bwProfiles: BandwidthProfile[];
    loading: boolean;
    onEdit: (profile: RadiusProfileRow) => void;
    onDelete: (profile: RadiusProfileRow) => void;
    onRefresh: () => void;
}

export function ProfileTable({
    data,
    bwProfiles,
    loading,
    onEdit,
    onDelete,
    onRefresh
}: ProfileTableProps) {
    const [pageSize, setPageSize] = useState(20);
    const formatMbps = (bps: number) => `${(bps / 1_000_000).toFixed(1)} Mbps`;

    const columns: Column<RadiusProfileRow>[] = [
        {
            header: 'Profile Identity',
            sortable: true,
            accessorKey: 'name',
            cell: (p) => (
                <div className="flex items-center gap-3 group/identity min-w-[220px]">
                    <div className="w-8 h-8 rounded-sm bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0 shadow-inner">
                        <Shield size={14} className="text-zinc-500 group-hover/identity:text-zinc-300 transition-colors" />
                    </div>
                    <div className="flex flex-col overflow-hidden">
                        <span className={cn(
                            "text-[12px] font-bold tracking-tight transition-colors truncate",
                            p.is_active ? "text-zinc-200" : "text-rose-500"
                        )}>
                            {p.name}
                        </span>
                        <span className="text-[10px] font-medium text-zinc-500 truncate max-w-[180px]">
                            {p.description || 'No system metadata'}
                        </span>
                    </div>
                </div>
            )
        },
        {
            header: 'QoS Strategy',
            cell: (p) => {
                const bw = bwProfiles.find(b => b.id === p.bandwidth_profile_id);
                return (
                    <div className="flex items-center gap-3 min-w-[140px]">
                        {bw ? (
                            <>
                                <Zap size={14} className="text-blue-400/80 shrink-0" />
                                <div className="flex flex-col">
                                    <span className="text-[11px] text-zinc-300 font-bold tracking-tight truncate max-w-[100px]">{bw.name}</span>
                                    <span className="text-[10px] text-zinc-500 font-mono font-bold tabular-nums">
                                        {formatMbps(bw.download_limit)} / {formatMbps(bw.upload_limit)}
                                    </span>
                                </div>
                            </>
                        ) : (
                            <div className="flex items-center gap-2 opacity-40">
                                <Info size={14} className="text-zinc-600" />
                                <span className="text-[10px] font-bold text-zinc-600">Best Effort</span>
                            </div>
                        )}
                    </div>
                );
            }
        },
        {
            header: 'Access Policy',
            cell: (p) => (
                <div className="flex flex-col gap-1 min-w-[140px]">
                    <div className="flex items-center gap-2">
                        <Layers size={14} className="text-zinc-500" />
                        <span className="text-[11px] text-zinc-300 font-bold tabular-nums">
                            {p.simultaneous_use || '∞'} Devices
                        </span>
                    </div>
                    {(p.auto_disconnect_oldest || p.dynamic_bandwidth_split) && (
                        <div className="flex flex-wrap gap-1 mt-0.5">
                            {p.auto_disconnect_oldest && (
                                <span className="px-1 py-0.5 bg-zinc-800 border border-zinc-700 text-zinc-400 text-[8px] font-bold rounded-sm">LIFO</span>
                            )}
                            {p.dynamic_bandwidth_split && (
                                <span className="px-1 py-0.5 bg-blue-500/10 border border-blue-500/20 text-blue-400 text-[8px] font-bold rounded-sm">SPLIT</span>
                            )}
                        </div>
                    )}
                </div>
            )
        },
        {
            header: 'Vendor Extension',
            cell: (p) => (
                <div className="flex flex-col gap-1 min-w-[120px]">
                    {p.mikrotik_address_list || p.mikrotik_group ? (
                        <div className="flex items-center gap-2">
                            <Cpu size={14} className="text-zinc-600" />
                            <div className="flex flex-col">
                                {p.mikrotik_address_list && (
                                    <span className="text-[9px] font-bold text-amber-500/80">AL: {p.mikrotik_address_list}</span>
                                )}
                                {p.mikrotik_group && (
                                    <span className="text-[9px] font-bold text-emerald-500/80">GRP: {p.mikrotik_group}</span>
                                )}
                            </div>
                        </div>
                    ) : (
                        <span className="text-[10px] text-zinc-600 italic">Standard</span>
                    )}
                </div>
            )
        },
        {
            header: 'Operational Status',
            cell: (p) => (
                <div className="flex items-center gap-2 min-w-[100px]">
                    <div className={cn(
                        "h-1.5 w-1.5 rounded-full shadow-[0_0_8px_rgba(0,0,0,0.5)]",
                        p.is_active ? "bg-emerald-500 animate-pulse" : "bg-rose-500"
                    )} />
                    <span className={cn(
                        "text-[10px] font-bold tracking-tight",
                        p.is_active ? "text-emerald-500" : "text-rose-500"
                    )}>
                        {p.is_active ? 'Operational' : 'Disabled'}
                    </span>
                </div>
            )
        }
    ];

    return (
        <DataTable<RadiusProfileRow>
            data={data}
            columns={columns}
            loading={loading}
            onRefresh={onRefresh}
            minRows={10}
            actions={(p: RadiusProfileRow) => (
                <div className="flex items-center gap-1.5">
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onEdit(p)}
                        className="h-7 w-7 p-0 rounded-none hover:bg-zinc-100 hover:text-zinc-950 text-zinc-600 transition-all active:scale-90"
                        title="Modify Configuration"
                    >
                        <Settings size={13} />
                    </Button>
                    <div className="w-px h-3 bg-zinc-800 mx-1" />
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onDelete(p)}
                        className="h-7 w-7 p-0 rounded-none hover:bg-rose-500 hover:text-white text-zinc-600 transition-all active:scale-90"
                        title="Purge Policy"
                    >
                        <Trash size={13} />
                    </Button>
                </div>
            )}
            density="compact"
            footer={
                <div className="h-10 bg-[#111113] border-t border-zinc-800/50 flex items-center justify-between px-4">
                    <div className="flex items-center gap-3">
                        <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">
                            {data.length} Policies Synchronized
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
}
