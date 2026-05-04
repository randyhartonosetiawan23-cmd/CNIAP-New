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
    IconCpu as Cpu,
    IconDotsVertical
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
    const columns: Column<RadiusProfileRow>[] = [
        {
            header: 'Profile Identity',
            sortable: true,
            accessorKey: 'name',
            cell: (p) => (
                <div className="flex items-center gap-4 group/identity min-w-[240px] py-1.5">
                    <div className="w-11 h-11 rounded-none bg-zinc-800 border border-border flex items-center justify-center transition-all duration-300 group-hover/identity:border-primary/40 shrink-0">
                        <Shield className="w-5 h-5 text-zinc-400 group-hover/identity:text-zinc-100 transition-colors" />
                    </div>
                    <div className="flex flex-col gap-1 overflow-hidden">
                        <div className="flex items-center gap-2">
                            <span className={cn(
                                "text-[13px] font-black uppercase tracking-widest transition-colors leading-none truncate",
                                p.is_active ? "text-foreground group-hover/identity:text-primary" : "text-destructive"
                            )}>
                                {p.name}
                            </span>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="text-[10px] font-bold tracking-widest text-foreground-muted/85 uppercase leading-none truncate max-w-[200px]">
                                {p.description || 'No system metadata'}
                            </span>
                        </div>
                    </div>
                </div>
            )
        },
        {
            header: 'QoS Strategy',
            className: "border-l border-border/60 pl-8",
            cell: (p) => {
                const bw = bwProfiles.find(b => b.id === p.bandwidth_profile_id);
                return (
                    <div className="flex flex-col gap-3 min-w-[160px]">
                        {bw ? (
                            <>
                                <div className="flex items-center gap-4">
                                    <Zap className="w-3.5 h-3.5 text-info" />
                                    <div className="flex flex-col">
                                        <span className="text-[8px] font-black text-foreground-muted/90 uppercase tracking-widest leading-none">Template</span>
                                        <span className="text-[11px] text-foreground font-black mt-1 uppercase tracking-tight">{bw.name}</span>
                                    </div>
                                </div>
                                <div className="flex items-center gap-4">
                                    <div className="w-3.5 h-3.5" />
                                    <span className="text-[10px] text-foreground-muted/60 font-mono tracking-widest tabular-nums uppercase">
                                        {bw.download_limit_kbps}K ↓ / {bw.upload_limit_kbps}K ↑
                                    </span>
                                </div>
                            </>
                        ) : (
                            <div className="flex items-center gap-4 opacity-40">
                                <Info className="w-3.5 h-3.5" />
                                <span className="text-[10px] font-black uppercase tracking-widest">Best Effort</span>
                            </div>
                        )}
                    </div>
                );
            }
        },
        {
            header: 'Access Policy',
            className: "border-l border-border/60 pl-8",
            cell: (p) => (
                <div className="flex flex-col gap-3 min-w-[160px]">
                    <div className="flex items-center gap-4">
                        <Layers className="w-3.5 h-3.5 text-foreground-muted/80" />
                        <div className="flex flex-col">
                            <span className="text-[8px] font-black text-foreground-muted/90 uppercase tracking-widest leading-none">Concurrency</span>
                            <span className="text-[11px] text-foreground tabular-nums font-black mt-1">{p.simultaneous_use || '∞'} Devices</span>
                        </div>
                    </div>
                    {p.schedule_start_time && (
                        <div className="flex items-center gap-4">
                            <Clock className="w-3.5 h-3.5 text-foreground-muted/80" />
                            <div className="flex flex-col">
                                <span className="text-[8px] font-black text-foreground-muted/90 uppercase tracking-widest leading-none">Window</span>
                                <span className="text-[11px] text-foreground tabular-nums font-black mt-1 uppercase tracking-tight">{p.schedule_start_time} - {p.schedule_end_time}</span>
                            </div>
                        </div>
                    )}
                </div>
            )
        },
        {
            header: 'Vendor Spec',
            className: "border-l border-border/60 pl-8",
            cell: (p) => (
                <div className="flex flex-col gap-3 min-w-[160px]">
                    <div className="flex items-center gap-4">
                        <Cpu className="w-3.5 h-3.5 text-foreground-muted/80" />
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
            className: "border-l border-border/60 pl-8",
            cell: (p) => (
                <div className="flex items-center gap-3 min-w-[100px]">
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
        <div className="rounded-none bg-zinc-900 overflow-hidden border border-border/20 backdrop-blur-sm">
            <div className="p-8">
                <DataTable<RadiusProfileRow>
                    title={(
                        <div className="flex flex-col gap-6 mb-4">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-6">
                                    <div className="p-3.5 rounded-none bg-zinc-950 flex items-center justify-center border border-border">
                                        <Layers className="w-6 h-6 text-foreground" />
                                    </div>
                                    <div className="flex flex-col gap-1.5">
                                        <h2 className="text-lg font-bold tracking-wider uppercase text-foreground leading-none">
                                            Policy Vault
                                        </h2>
                                        <div className="flex items-center gap-4">
                                            <div className="flex items-center gap-2">
                                                <div className="h-1.5 w-1.5 rounded-none bg-success" />
                                                <span className="text-[10px] text-success tracking-widest font-bold uppercase">
                                                    {data.filter(p => p.is_active).length} / {data.length} Active Policies
                                                </span>
                                            </div>
                                            <div className="w-px h-3 bg-zinc-800" />
                                            <span className="text-[9px] text-foreground-muted tracking-widest font-semibold uppercase">
                                                Synchronized with RADIUS Auth Engine
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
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
                                className="h-8 w-8 text-foreground-muted hover:text-foreground hover:bg-zinc-800 border border-transparent hover:border-border-strong rounded-none transition-all"
                            >
                                <Settings className="w-4 h-4" />
                            </Button>
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => onDelete(p)}
                                className="h-8 w-8 text-foreground-muted/60 hover:text-destructive hover:bg-destructive/10 border border-transparent hover:border-destructive/50 rounded-none transition-all"
                            >
                                <Trash className="w-4 h-4" />
                            </Button>
                        </div>
                    )}
                    density="compact"
                />
            </div>
        </div>
    );
}
