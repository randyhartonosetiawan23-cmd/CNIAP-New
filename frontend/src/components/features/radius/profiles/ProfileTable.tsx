// [2026-05-04] Antigravity
// CHANGE  : Created ProfileTable component with high-density "Pure Enterprise Zinc" aesthetic
// REASON  : Consistency with NAS Inventory and industrial standards
// IMPACT  : RADIUS Profiles page UI
// REF     : UI-UX-PROFESSIONALIZATION

"use client";

import React from 'react';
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
    IconCpu as Cpu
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

import { IndustrialRegistry, RegistryHeader } from '@/components/ui/IndustrialRegistry';

export function ProfileTable({
    data,
    bwProfiles,
    loading,
    onEdit,
    onDelete,
    onRefresh
}: ProfileTableProps) {
    const formatMbps = (bps: number) => `${(bps / 1_000_000).toFixed(1)} Mbps`;

    const columns: Column<RadiusProfileRow>[] = [
        {
            header: 'Profile Identity',
            sortable: true,
            accessorKey: 'name',
            cell: (p) => (
                <div className="flex items-center gap-4 group/identity min-w-[240px] py-1.5">
                    <div className="w-11 h-11 rounded-none bg-zinc-800 border border-zinc-800 flex items-center justify-center transition-all duration-300 group-hover/identity:border-primary/40 shrink-0 shadow-none">
                        <Shield className="w-5 h-5 text-zinc-400 group-hover/identity:text-zinc-100 transition-colors" />
                    </div>
                    <div className="flex flex-col gap-1 overflow-hidden">
                        <div className="flex items-center gap-2">
                            <span className={cn(
                                "text-[13px] font-black uppercase tracking-widest transition-colors leading-none truncate",
                                p.is_active ? "text-zinc-100 group-hover/identity:text-primary" : "text-destructive"
                            )}>
                                {p.name}
                            </span>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="text-[10px] font-bold tracking-widest text-zinc-500/85 uppercase leading-none truncate max-w-[200px]">
                                {p.description || 'No system metadata'}
                            </span>
                        </div>
                    </div>
                </div>
            )
        },
        {
            header: 'QoS Strategy',
            className: "border-l border-zinc-800/60 pl-8",
            cell: (p) => {
                const bw = bwProfiles.find(b => b.id === p.bandwidth_profile_id);
                return (
                    <div className="flex flex-col gap-3 min-w-[160px]">
                        {bw ? (
                            <>
                                <div className="flex items-center gap-4">
                                    <Zap className="w-3.5 h-3.5 text-info/80" />
                                    <div className="flex flex-col">
                                        <span className="text-[8px] font-black text-zinc-600 uppercase tracking-widest leading-none">Template</span>
                                        <span className="text-[11px] text-zinc-300 font-bold mt-1 uppercase tracking-tight">{bw.name}</span>
                                    </div>
                                </div>
                                <div className="flex items-center gap-4">
                                    <div className="w-3.5 h-3.5" />
                                    <span className="text-[10px] text-zinc-500 font-mono font-bold tracking-widest tabular-nums uppercase">
                                        <span>{formatMbps(bw.download_limit)} / {formatMbps(bw.upload_limit)}</span>
                                    </span>
                                </div>
                            </>
                        ) : (
                            <div className="flex items-center gap-4 opacity-40">
                                <Info className="w-3.5 h-3.5 text-zinc-600" />
                                <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-600">Best Effort</span>
                            </div>
                        )}
                    </div>
                );
            }
        },
        {
            header: 'Access Policy',
            className: "border-l border-zinc-800/60 pl-8",
            cell: (p) => (
                <div className="flex flex-col gap-3 min-w-[160px]">
                    <div className="flex items-center gap-4">
                        <Layers className="w-3.5 h-3.5 text-zinc-500/80" />
                        <div className="flex flex-col">
                            <span className="text-[8px] font-black text-zinc-600 uppercase tracking-widest leading-none">Concurrency</span>
                            <span className="text-[11px] text-zinc-300 tabular-nums font-bold mt-1">{p.simultaneous_use || '∞'} Devices</span>
                        </div>
                    </div>
                    {(p.auto_disconnect_oldest || p.dynamic_bandwidth_split) && (
                        <div className="flex flex-wrap gap-1.5 mt-0.5 ml-[30px]">
                            {p.auto_disconnect_oldest && (
                                <div className="px-1.5 py-0.5 bg-primary/10 border border-primary/20 flex items-center gap-1">
                                    <div className="w-1 h-1 bg-primary rounded-none shrink-0" />
                                    <span className="text-[7.5px] font-black text-primary uppercase tracking-tighter">LIFO-Active</span>
                                </div>
                            )}
                            {p.dynamic_bandwidth_split && (
                                <div className="px-1.5 py-0.5 bg-info/10 border border-info/20 flex items-center gap-1">
                                    <div className="w-1 h-1 bg-info rounded-none shrink-0" />
                                    <span className="text-[7.5px] font-black text-info uppercase tracking-tighter">Bw-Split</span>
                                </div>
                            )}
                        </div>
                    )}
                    {p.schedule_start_time && (
                        <div className="flex items-center gap-4">
                            <Clock className="w-3.5 h-3.5 text-zinc-500/80" />
                            <div className="flex flex-col">
                                <span className="text-[8px] font-black text-zinc-600 uppercase tracking-widest leading-none">Window</span>
                                <span className="text-[11px] text-zinc-300 tabular-nums font-bold mt-1 uppercase tracking-tight">{p.schedule_start_time} - {p.schedule_end_time}</span>
                            </div>
                        </div>
                    )}
                </div>
            )
        },
        {
            header: 'Vendor Spec',
            className: "border-l border-zinc-800/60 pl-8",
            cell: (p) => (
                <div className="flex flex-col gap-3 min-w-[160px]">
                    <div className="flex items-center gap-4">
                        <Cpu className="w-3.5 h-3.5 text-zinc-500/80" />
                        <div className="flex flex-col gap-1.5">
                            {p.mikrotik_address_list && (
                                <div className="px-2 py-0.5 rounded-none bg-amber-500/10 border border-amber-500/20 text-amber-500 text-[8px] font-black uppercase tracking-widest">
                                    AL: {p.mikrotik_address_list}
                                </div>
                            )}
                            {p.mikrotik_group && (
                                <div className="px-2 py-0.5 rounded-none bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-[8px] font-black uppercase tracking-widest">
                                    GRP: {p.mikrotik_group}
                                </div>
                            )}
                            {!p.mikrotik_address_list && !p.mikrotik_group && (
                                <span className="text-[9px] font-black text-zinc-700 uppercase tracking-widest italic">Standard</span>
                            )}
                        </div>
                    </div>
                </div>
            )
        },
        {
            header: 'Status',
            className: "border-l border-zinc-800/60 pl-8",
            cell: (p) => (
                <div className="flex items-center gap-3 min-w-[120px]">
                    <div className={cn(
                        "h-1.5 w-1.5 rounded-none",
                        p.is_active ? "bg-success" : "bg-destructive"
                    )} />
                    <span className={cn(
                        "text-[10px] font-black uppercase tracking-widest",
                        p.is_active ? "text-success" : "text-destructive"
                    )}>
                        {p.is_active ? 'Operational' : 'Disabled'}
                    </span>
                </div>
            )
        }
    ];

    return (
        <IndustrialRegistry>
            <DataTable<RadiusProfileRow>
                title={(
                    <RegistryHeader 
                        title="Policy Vault"
                        description="Synchronized with RADIUS Auth Engine"
                        statusLabel="Active Policies"
                        statusCount={data.filter(p => p.is_active).length}
                        totalCount={data.length}
                        statusColor={data.filter(p => !p.is_active).length === 0 ? 'success' : 'warning'}
                    />
                )}
                data={data}
                columns={columns}
                loading={loading}
                onRefresh={onRefresh}
                actions={(p: RadiusProfileRow) => (
                    <div className="flex items-center gap-2 px-2">
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => onEdit(p)}
                            className="h-8 w-8 text-zinc-500 hover:text-zinc-100 hover:bg-zinc-800 border border-transparent hover:border-zinc-700 rounded-none transition-all"
                            title="Edit Policy"
                        >
                            <Settings className="w-4 h-4" />
                        </Button>
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => onDelete(p)}
                            className="h-8 w-8 text-zinc-500/60 hover:text-destructive hover:bg-destructive/10 border border-transparent hover:border-destructive/50 rounded-none transition-all"
                            title="Delete Policy"
                        >
                            <Trash className="w-4 h-4" />
                        </Button>
                    </div>
                )}
                density="compact"
            />
        </IndustrialRegistry>
    );
}
