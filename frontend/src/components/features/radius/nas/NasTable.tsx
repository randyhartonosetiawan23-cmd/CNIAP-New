// [2026-05-15] Antigravity / engineer@sistem.id
// CHANGE  : Migrated NasTable from lucide-react → @carbon/icons-react
// REASON  : ADR-008 Total Carbon compliance — all icons must be IBM Carbon
// IMPACT  : NAS table action and status icons
// REF     : ADR-008

"use client";

import React, { useMemo, useEffect, useRef } from 'react';
import { DataTable, type Column } from '@/components/ui/DataTable';
import {
    Launch,
    Settings,
    TrashCan,
    Filter,
    Activity,
    ChevronLeft,
    ChevronRight,
    BareMetalServer
} from '@carbon/icons-react';
import {
    ActionIcon,
    StatusIcon,
    type StatusVariant
} from '@/components/ui/icons';
import { cn } from '@/lib/utils';
import type { NasRow } from '../nas-inventory.types';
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
    onAddNas?: () => void;
    hasActiveFilters?: boolean;
    onClearFilters?: () => void;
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
    footer: _footer,
    onAddNas,
    hasActiveFilters,
    onClearFilters
}: NasTableProps): React.ReactElement {

    // Maintain consistent operational height regardless of data volume (WinBox/NOC pattern)
    const minRowsValue = 10;

    const clearBtnRef = useRef<HTMLButtonElement | null>(null);

    useEffect(() => {
        if (data.length === 0 && hasActiveFilters) {
            // Focus the Clear Filters CTA for keyboard users
            clearBtnRef.current?.focus();
        }
    }, [data.length, hasActiveFilters]);

    const columns = useMemo((): Column<NasRow>[] => [
        {
            header: 'NAS Identity',
            columns: [
                {
                    header: 'Identity',
                    sortable: true,
                    accessorKey: 'shortname',
                    className: 'w-full',
                    cell: (n) => (
                        <div className="flex items-center gap-3 py-1 group/id cursor-pointer" onClick={() => onAnalytics(n)}>
                            <div className={cn(
                                "w-1 h-3 rounded-full",
                                n.is_enabled && !n.is_online ? "bg-rose-500 animate-pulse" : n.is_enabled ? "bg-emerald-500" : "bg-zinc-700"
                            )} />
                            <div className="flex flex-col">
                                <span className="font-semibold text-zinc-100 group-hover/id:text-blue-400 active:scale-[0.98] transition-all tracking-tight text-[12px]">
                                    {n.shortname || n.nasname}
                                </span>
                                <span className="text-[10px] text-zinc-400 font-medium tabular-nums">
                                    {n.nasname}
                                </span>
                            </div>
                            <ActionIcon icon={Launch} size={10} className="opacity-0 group-hover/id:opacity-60 transition-opacity text-blue-400 mt-0.5" />
                        </div>
                    )
                },
                {
                    header: 'Device Information',
                    sortable: true,
                    accessorKey: 'vendor',
                    cell: (n) => (
                        <div className="flex items-center gap-2">
                            <BareMetalServer size={14} className="opacity-60" />
                            <div className="flex flex-col">
                                <span className="text-zinc-400 font-medium tabular-nums text-[11px]">
                                    {n.vendor || n.type || 'Generic'} {n.model ? `/ ${n.model}` : ''}
                                </span>
                                <span className="text-[10px] text-zinc-400 font-medium tabular-nums">
                                    MAC: {n.management_mac || '---'}
                                </span>
                            </div>
                        </div>
                    )
                }
            ]
        },
        {
            header: 'RADIUS Configuration',
            columns: [
                {
                    header: 'Connectivity',
                    sortable: true,
                    accessorKey: 'ports',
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
                    header: 'Status',
                    sortable: true,
                    accessorKey: 'is_online',
                    cell: (n) => {
                        const status = deriveStandardStatus(n);
                        const isUnreachable = n.is_enabled && !n.is_online;

                        return (
                            <StatusIcon
                                status={status as StatusVariant}
                                pulse={isUnreachable}
                                showLabel
                                customLabel={isUnreachable ? "Ping Failed" : undefined}
                            />
                        );
                    }
                }
            ]
        },
        {
            header: 'Monitoring (24h)',
            columns: [
                {
                    header: 'Sessions',
                    align: 'right',
                    sortable: true,
                    accessorKey: 'active_sessions',
                    cell: (n) => {
                        const sessions = n.active_sessions ?? 0;
                        const isHigh = sessions > 800;
                        return (
                            <div className="flex flex-col items-end gap-1">
                                <span className={cn(
                                    "font-bold tabular-nums text-[12px] leading-none",
                                    !n.is_enabled ? "text-zinc-600 font-medium" : isHigh ? "text-amber-400" : "text-blue-400"
                                )}>
                                    {!n.is_enabled ? '--' : sessions.toLocaleString()}
                                </span>
                                <div className="h-1 w-12 bg-zinc-800 rounded-full overflow-hidden">
                                    <div
                                        className={cn("h-full transition-all duration-500", !n.is_enabled ? "bg-zinc-800" : isHigh ? "bg-amber-500/60" : "bg-blue-500/60")}
                                        style={{ width: `${!n.is_enabled ? 0 : Math.min(100, (sessions / 1000) * 100)}%` }}
                                    />
                                </div>
                            </div>
                        );
                    }
                },
                {
                    header: 'Traffic (Ingress/Egress)',
                    align: 'right',
                    sortable: true,
                    accessorKey: 'traffic_out_bps',
                    cell: (n) => {
                        const formatBandwidth = (bps: number) => {
                            if (!n.is_enabled) return '--';
                            const mbps = bps / 1000000;
                            return mbps >= 1000
                                ? `${(mbps / 1000).toFixed(2)} Gbps`
                                : `${mbps.toFixed(1)} Mbps`;
                        };

                        // [2026-05-17] engineer@sistem.id
                        // CHANGE  : Replaced loose 'any' cast with type-safe 'unknown' in interface_info parsing.
                        // REASON  : Eliminate 'any' type to satisfy strict Zero-Warning Standard (Rule 11 & 12).
                        // IMPACT  : NasTable.tsx traffic cell parsing
                        const info = n.interface_info as Record<string, unknown> | undefined;
                        const tagsRegistry = (info?.interface_tags as Record<string, string[]>) || {};
                        const wanList = Object.entries(tagsRegistry)
                            .filter(([_, tags]) => tags.includes('WAN'))
                            .map(([name]) => name);

                        const finalWanList = wanList.length > 0
                            ? wanList
                            : (Array.isArray(info?.wan_interfaces) ? (info.wan_interfaces as string[]) : []);

                        let rxBps = n.traffic_in_bps || 0;
                        let txBps = n.traffic_out_bps || 0;
                        let isWanAggregated = false;

                        if (finalWanList.length > 0 && Array.isArray(n.interfaces)) {
                            const filteredIfaces = n.interfaces.filter(i => i && finalWanList.includes(i.name));
                            if (filteredIfaces.length > 0) {
                                rxBps = filteredIfaces.reduce((acc, i) => acc + (i.traffic_in_bps || 0), 0);
                                txBps = filteredIfaces.reduce((acc, i) => acc + (i.traffic_out_bps || 0), 0);
                                isWanAggregated = true;
                            }
                        }

                        return (
                            <div className="flex items-center gap-3 tabular-nums text-[11px] font-black justify-end">
                                {isWanAggregated && (
                                    <span className="text-[7px] font-bold text-sky-400 px-1 py-0.2 bg-sky-950/40 border border-sky-800/20 rounded-[2px]" title="WAN Integrated Uplink">
                                        WAN
                                    </span>
                                )}
                                <div className="flex items-center gap-2.5">
                                    <div className="flex flex-col items-end leading-none">
                                        <span className="text-emerald-500/65 text-[7px] font-black pb-0.5">Ingress</span>
                                        <span className={cn(!n.is_enabled ? "text-zinc-600" : "text-emerald-500")}>{formatBandwidth(rxBps)}</span>
                                    </div>
                                    <div className="flex flex-col items-end leading-none border-l border-zinc-800 pl-2">
                                        <span className="text-blue-500/65 text-[7px] font-black pb-0.5">Egress</span>
                                        <span className={cn(!n.is_enabled ? "text-zinc-600" : "text-blue-500")}>{formatBandwidth(txBps)}</span>
                                    </div>
                                </div>
                            </div>
                        );
                    }
                },
                {
                    header: 'Latency',
                    align: 'center',
                    sortable: true,
                    accessorKey: 'latency_ms',
                    cell: (n) => {
                        const lat = typeof n.latency_ms === 'number' ? n.latency_ms : 0;
                        const hasLat = typeof n.latency_ms === 'number' && n.is_enabled;
                        return (
                            <span className={cn(
                                "font-black tabular-nums text-[12px]",
                                !n.is_enabled ? 'text-zinc-500' : lat > 100 ? 'text-rose-400' : lat > 50 ? 'text-amber-400' : 'text-emerald-400'
                            )}>
                                {hasLat ? `${lat.toFixed(1)} ms` : '--'}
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
                    // [2026-05-17] engineer@sistem.id
                    // CHANGE  : Renamed 'Health' column header to 'Telemetry'.
                    // REASON  : The cell contents represent the active telemetry poller ('Rust Engine' or 'None'), making 'Telemetry' a much more accurate and professional column header than 'Health'.
                    // IMPACT  : NasTable.tsx column header rendering
                    // REF     : none
                    header: 'Telemetry',
                    sortable: true,
                    accessorKey: 'is_monitored',
                    cell: (n) => (
                        <div className="flex items-center gap-2">
                            <div className={cn("w-1.5 h-1.5 rounded-full", n.is_monitored ? "bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.4)]" : "bg-zinc-700")} />
                            <span className={cn(
                                "text-[11px] font-semibold",
                                n.is_monitored ? "text-zinc-300" : "text-zinc-500 font-medium"
                            )}>
                                {/* [2026-05-17] engineer@sistem.id
                                    CHANGE  : Changed monitoring indicator label from 'Rust Engine' to 'Live'.
                                    REASON  : Using 'Live' and 'None' is visually cleaner and avoids redundant service engine names in UI cells.
                                    IMPACT  : NasTable.tsx Telemetry column label representation
                                    REF     : none */}
                                {n.is_monitored ? 'Live' : 'None'}
                            </span>
                        </div>
                    )
                },
                {
                    header: 'Hardware',
                    align: 'center',
                    sortable: true,
                    accessorKey: 'cpu_temperature',
                    cell: (n) => {
                        const temp = n.cpu_temperature;
                        const cpu = n.cpu_percent;
                        const hasTemp = typeof temp === 'number' && n.is_enabled;
                        const hasCpu = typeof cpu === 'number' && n.is_enabled;

                        return (
                            <div className="flex flex-col items-center gap-0.5 justify-center">
                                <span className={cn(
                                    "font-black tabular-nums text-[11px]",
                                    !n.is_enabled ? 'text-zinc-500' : cpu && cpu > 80 ? 'text-rose-400' : cpu && cpu > 50 ? 'text-amber-400' : 'text-zinc-300'
                                )}>
                                    {hasCpu ? `CPU: ${cpu.toFixed(0)}%` : '--'}
                                </span>
                                {hasTemp ? (
                                    <span className={cn(
                                        "text-[9px] px-1 py-0.2 font-bold rounded-[2px]",
                                        temp > 70
                                            ? "text-rose-400 bg-rose-950/30 border border-rose-500/20"
                                            : temp > 55
                                                ? "text-amber-400 bg-amber-950/30 border border-amber-500/20"
                                                : "text-emerald-400 bg-emerald-950/30 border border-emerald-500/15"
                                    )}>
                                        {temp.toFixed(1)} °C
                                    </span>
                                ) : (
                                    <span className="text-[9px] text-zinc-500 font-medium">-- °C</span>
                                )}
                            </div>
                        );
                    }
                }
            ]
        },
    ], [sites, onAnalytics]);

    return (
        <div className="relative bg-[#0c0c0e]">

            <DataTable<NasRow>
                data={data}
                columns={columns}
                loading={loading}
                actions={(row: NasRow) => (
                    <div className="flex items-center gap-1 opacity-40 group-hover:opacity-100 transition-all duration-200" role="toolbar" aria-label={`Actions for ${row.shortname || row.nasname}`}>
                        <button
                            onClick={() => onDelete(row)}
                            className="p-1.5 text-zinc-500 hover:text-rose-400 hover:bg-zinc-800 transition-all"
                            aria-label={`Delete ${row.shortname || row.nasname}`}
                            title="Delete"
                        >
                            <TrashCan size={14} aria-hidden="true" />
                        </button>
                        <button
                            onClick={() => onAnalytics(row)}
                            className="p-1.5 text-zinc-500 hover:text-emerald-400 hover:bg-emerald-500/10 transition-all border border-transparent hover:border-emerald-500/20 rounded-sm"
                            title="Open Operational Diagnostics"
                        >
                            <Launch size={14} />
                        </button>
                        <button
                            onClick={() => onEdit(row)}
                            className="p-1.5 text-zinc-500 hover:text-blue-400 hover:bg-blue-500/10 transition-all border border-transparent hover:border-blue-500/20 rounded-sm"
                            title="Edit RADIUS Configuration"
                        >
                            <Settings size={14} />
                        </button>
                    </div>
                )}
                enableRowSelection
                _selectedRows={selectedNas}
                onSelectionChange={onSelectionChange}
                density="compact"
                hidePagination={hidePagination}
                borderless
                rowClassName={cn("group transition-all duration-200", data.length === 0 && hasActiveFilters ? "opacity-40" : "")}
                minRows={minRowsValue}
                emptyAction={data.length === 0 ? (
                    hasActiveFilters ? (
                        <button
                            onClick={onClearFilters}
                            className="mt-2 h-9 px-6 bg-zinc-200 hover:bg-white text-zinc-950 text-[11px] font-bold rounded-sm transition-all shadow-lg"
                            aria-label="Clear active NAS inventory filters"
                        >
                            Clear Filters
                        </button>
                    ) : (
                        <button
                            onClick={() => onAddNas?.()}
                            className="mt-2 h-9 px-6 bg-zinc-200 hover:bg-white text-zinc-950 text-[11px] font-bold rounded-sm transition-all shadow-lg"
                            aria-label="Register new NAS device"
                        >
                            Add NAS
                        </button>
                    )
                ) : null}
                emptyIcon={hasActiveFilters ? <ActionIcon icon={Filter} size={28} className="text-zinc-700" /> : <ActionIcon icon={Activity} size={28} className="text-zinc-700" />}
                emptyTitle={hasActiveFilters ? "No NAS matches current filters" : "No NAS registered"}
                emptyDescription={hasActiveFilters ? "Try adjusting or clearing your active filters" : "Infrastructure registry is currently empty"}
                footer={(table) => (
                    <td colSpan={11} className="px-4 py-3 bg-[#0f0f11] border-t border-zinc-800/50">
                        {data.length > 0 && (
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2 text-[10px] font-bold text-zinc-500 tracking-tight">
                                    <span>Registry navigation</span>
                                    <div className="w-1 h-1 rounded-full bg-zinc-800" />
                                    <span className="text-zinc-300 font-mono">
                                        {table.getPageCount() > 1
                                            ? `Page ${table.getState().pagination.pageIndex + 1} / ${table.getPageCount()}`
                                            : `${data.length} assets synchronized`
                                        }
                                    </span>
                                </div>

                                <div className="flex items-center gap-6">
                                    {!hidePagination && (
                                        <>
                                            <div className="flex items-center gap-2">
                                                <span className="text-[10px] font-bold text-zinc-500 tracking-tight">Rows per page</span>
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
                                                            aria-label={`Set rows per page to ${size}`}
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
                                                        className="p-1 hover:bg-zinc-800 text-zinc-500 hover:text-zinc-200 disabled:opacity-20 transition-all border border-zinc-800 rounded-[2px]"
                                                        aria-label="Go to previous page"
                                                    >
                                                        <ActionIcon icon={ChevronLeft} size={14} aria-hidden="true" />
                                                    </button>
                                                    <button
                                                        onClick={() => table.nextPage()}
                                                        disabled={!table.getCanNextPage()}
                                                        className="p-1 hover:bg-zinc-800 text-zinc-500 hover:text-zinc-200 disabled:opacity-20 transition-all border border-zinc-800 rounded-[2px]"
                                                        aria-label="Go to next page"
                                                    >
                                                        <ActionIcon icon={ChevronRight} size={14} aria-hidden="true" />
                                                    </button>
                                                </div>
                                            )}
                                        </>
                                    )}
                                </div>
                            </div>
                        )}
                    </td>
                )}
            />
        </div>
    );
}
