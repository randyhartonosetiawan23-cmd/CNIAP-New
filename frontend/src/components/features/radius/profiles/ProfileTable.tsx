// [2026-05-18] engineer@sistem.id
// CHANGE  : Refactored ProfileTable to use `@carbon/icons-react` icons, lightweight actions, and dynamic table footer for parity with NasTable
// REASON  : User request: complete visual parity and components consistency with NAS Table
// IMPACT  : RADIUS Profiles datagrid layout, pagination, and interactions
// REF     : NOC-OPERATIONAL-REDSIGN, WINBOX-UX-REDESIGN

"use client";

import React from 'react';
import { DataTable, type Column } from '@/components/ui/DataTable';
import {
    UserAccess as Shield,
    Flash as Zap,
    Workspace as Layers,
    Settings,
    TrashCan as Trash,
    Information as Info,
    BareMetalServer as Cpu,
    ChevronLeft,
    ChevronRight
} from '@carbon/icons-react';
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
    onRefresh: _onRefresh
}: ProfileTableProps) {
    const formatMbps = (bps: number) => `${(bps / 1_000_000).toFixed(1)} Mbps`;

    const columns: Column<RadiusProfileRow>[] = [
        {
            header: 'Profile Identity',
            id: 'name',
            sortable: true,
            accessorKey: 'name',
            className: 'w-full',
            size: 240,
            cell: (p) => (
                <div className="flex items-center gap-3 group/identity min-w-[220px]">
                    <div className="w-8 h-8 rounded bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0 shadow-inner">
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
            header: 'QoS Template',
            id: 'qos_strategy',
            sortable: true,
            accessorKey: 'bandwidth_profile_id',
            size: 180,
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
                                <span className="text-[10px] font-bold text-zinc-600">Best effort</span>
                            </div>
                        )}
                    </div>
                );
            }
        },
        {
            header: 'Access Policy',
            id: 'access_policy',
            sortable: true,
            accessorKey: 'simultaneous_use',
            size: 160,
            cell: (p) => (
                <div className="flex flex-col gap-1 min-w-[140px]">
                    <div className="flex items-center gap-2">
                        <Layers size={14} className="text-zinc-500" />
                        <span className="text-[11px] text-zinc-300 font-bold tabular-nums">
                            {p.simultaneous_use || '∞'} devices
                        </span>
                    </div>
                    {(p.auto_disconnect_oldest || p.dynamic_bandwidth_split) && (
                        <div className="flex flex-wrap gap-1 mt-0.5">
                            {p.auto_disconnect_oldest && (
                                <span className="px-1 py-0.5 bg-zinc-800 border border-zinc-700 text-zinc-400 text-[8px] font-bold rounded">LIFO</span>
                            )}
                            {p.dynamic_bandwidth_split && (
                                <span className="px-1 py-0.5 bg-blue-500/10 border border-blue-500/20 text-blue-400 text-[8px] font-bold rounded">SPLIT</span>
                            )}
                        </div>
                    )}
                </div>
            )
        },
        {
            header: 'Vendor Extension',
            id: 'vendor_extension',
            sortable: true,
            accessorKey: 'mikrotik_group',
            size: 160,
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
            id: 'is_active',
            sortable: true,
            accessorKey: 'is_active',
            size: 140,
            align: 'center',
            cell: (p) => (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-medium border border-zinc-800/50 bg-zinc-950/20">
                    <div className={cn(
                        "w-1 h-1 rounded-full",
                        p.is_active ? "bg-emerald-500 animate-pulse shadow-[0_0_6px_rgba(16,185,129,0.5)]" : "bg-rose-500"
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
            minRows={10}
            actions={(p: RadiusProfileRow) => (
                <div className="flex items-center justify-center gap-1 opacity-40 group-hover:opacity-100 transition-all duration-200">
                    <button
                        onClick={() => onEdit(p)}
                        className="p-1.5 text-zinc-500 hover:text-zinc-100 hover:bg-zinc-800 transition-all"
                        title="Modify configuration"
                    >
                        <Settings size={14} />
                    </button>
                    <button
                        onClick={() => onDelete(p)}
                        className="p-1.5 text-zinc-500 hover:text-rose-400 hover:bg-zinc-800 transition-all"
                        title="Purge policy"
                    >
                        <Trash size={14} />
                    </button>
                </div>
            )}
            density="compact"
            borderless
            rowClassName="group transition-all duration-200"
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
                                        : `${data.length} policies synchronized`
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
}
