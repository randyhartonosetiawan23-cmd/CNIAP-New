// [2026-05-09] Antigravity
// CHANGE  : Overhauled NasTable for maximum operational density (WinBox 4.0 style)
// REASON  : Implement infrastructure-grade table density and semantic status visualization
// IMPACT  : NAS Inventory table
// REF     : NOC-OPERATIONAL-REDSIGN

"use client";

import React, { useMemo, useEffect, useRef } from 'react';
import { DataTable, type Column } from '@/components/ui/DataTable';
import {
    IconEdit as Edit,
    IconTrash as Trash,
    IconExternalLink as ExternalLink,
    IconChevronLeft as ChevronLeft,
    IconChevronRight as ChevronRight,
    IconFilter,
    IconActivity,
} from '@tabler/icons-react';
import { cn } from '@/lib/utils';
import type { NasRow, NasInventoryStatus } from '../nas-inventory.types';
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

    // Dynamic minRows: show 8 empty rows when filtered but no results, helps maintain visual structure
    const minRowsValue = useMemo(
        () => data.length === 0 && hasActiveFilters ? 8 : 0,
        [data.length, hasActiveFilters]
    );

    const clearBtnRef = useRef<HTMLButtonElement | null>(null);

    useEffect(() => {
        if (data.length === 0 && hasActiveFilters) {
            // Focus the Clear Filters CTA for keyboard users
            clearBtnRef.current?.focus();
        }
    }, [data.length, hasActiveFilters]);

    const columns = useMemo((): Column<NasRow>[] => [
        {
            header: 'NAS Information',
            columns: [
                {
                    header: 'Identity',
                    sortable: true,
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
                            <ExternalLink size={10} className="opacity-0 group-hover/id:opacity-60 transition-opacity text-blue-400 mt-0.5" />
                        </div>
                    )
                },
                {
                    header: 'Device Information',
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
            header: 'RADIUS Configuration',
            columns: [
                {
                    header: 'Connectivity',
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
                    align: 'center',
                    cell: (n) => {
                        const status = deriveStandardStatus(n);

                        const config: Record<NasInventoryStatus, { color: string; bg: string; label: string }> = {
                            operational: { color: 'text-emerald-400', bg: 'bg-emerald-500/10', label: 'Active' },
                            warning: { color: 'text-amber-400', bg: 'bg-amber-500/10', label: 'Degraded' },
                            critical: { color: 'text-rose-400', bg: 'bg-rose-500/10', label: 'Critical' },
                            offline: { color: 'text-rose-400', bg: 'bg-rose-500/10', label: 'Offline' },
                            maintenance: { color: 'text-purple-400', bg: 'bg-purple-500/10', label: 'Maintenance' },
                            unmanaged: { color: 'text-zinc-500', bg: 'bg-zinc-900', label: 'Disabled' }
                        };

                        const { color, bg, label } = config[status] || config.operational;
                        const isUnreachable = n.is_enabled && !n.is_online;
                        const displayLabel = isUnreachable ? 'Ping Failed' : label;
                        const displayBg = isUnreachable ? 'bg-rose-500/20 border-rose-500/40 animate-pulse' : bg;
                        const displayColor = isUnreachable ? 'text-rose-400 font-bold' : color;

                        return (
                            <div className={cn(
                                "inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium border border-zinc-800/50",
                                displayBg, displayColor
                            )}>
                                <div className={cn("w-1 h-1 rounded-full", isUnreachable ? "bg-rose-400 animate-ping" : color.replace('text-', 'bg-'))} />
                                {displayLabel}
                            </div>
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
                    header: 'Traffic (In/Out)',
                    align: 'right',
                    cell: (n) => {
                        const formatBandwidth = (bps: number) => {
                            if (!n.is_enabled) return '--';
                            const mbps = bps / 1000000;
                            return mbps >= 1000
                                ? `${(mbps / 1000).toFixed(2)} Gbps`
                                : `${mbps.toFixed(1)} Mbps`;
                        };

                        // [2026-05-13] Antigravity
                        // CHANGE  : Derive throughput aggregate directly from tagged WAN interfaces array.
                        // REASON  : Fulfill Request 8 instruction to display active multi-port WAN summation inside inventory table rows.
                        const wanList = Array.isArray((n.interface_info as Record<string, unknown> | undefined)?.wan_interfaces)
                            ? ((n.interface_info as Record<string, unknown>).wan_interfaces as string[])
                            : [];

                        let rxBps = n.traffic_in_bps || 0;
                        let txBps = n.traffic_out_bps || 0;
                        let isWanAggregated = false;

                        if (wanList.length > 0 && Array.isArray(n.interfaces)) {
                            const filteredIfaces = n.interfaces.filter(i => i && wanList.includes(i.name));
                            if (filteredIfaces.length > 0) {
                                rxBps = filteredIfaces.reduce((acc, i) => acc + (i.traffic_in_bps || 0), 0);
                                txBps = filteredIfaces.reduce((acc, i) => acc + (i.traffic_out_bps || 0), 0);
                                isWanAggregated = true;
                            }
                        }

                        return (
                            <div className="flex items-center gap-2 tabular-nums text-[11px] font-black justify-end">
                                {isWanAggregated && (
                                    <span className="text-[8px] font-bold text-cyan-400 px-1 py-0.2 bg-cyan-950/60 border border-cyan-800/40 rounded tracking-tighter" title="Sum of tagged WAN uplink interfaces">
                                        WAN
                                    </span>
                                )}
                                <div className="flex items-center gap-3">
                                    <div className="flex flex-col items-end">
                                        <span className="text-zinc-300 text-[8px] font-black tracking-tight opacity-50">Rx</span>
                                        <span className={cn("leading-none", !n.is_enabled ? "text-zinc-600 font-medium" : "text-emerald-400")}>{formatBandwidth(rxBps)}</span>
                                    </div>
                                    <div className="flex flex-col items-end">
                                        <span className="text-zinc-300 text-[8px] font-black tracking-tight opacity-50">Tx</span>
                                        <span className={cn("leading-none", !n.is_enabled ? "text-zinc-600 font-medium" : "text-blue-400")}>{formatBandwidth(txBps)}</span>
                                    </div>
                                </div>
                            </div>
                        );
                    }
                },
                {
                    header: 'Latency',
                    align: 'center',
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
                    header: 'Health',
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
                    header: 'State',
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
        },
    ], [sites, onAnalytics]);

    return (
        <div className="relative bg-[#0c0c0e]">

            <DataTable<NasRow>
                data={data}
                columns={columns}
                loading={loading}
                actions={(n: NasRow) => (
                    <div className="flex items-center gap-1 opacity-40 group-hover:opacity-100 transition-all duration-200" role="toolbar" aria-label={`Actions for ${n.shortname || n.nasname}`}>
                        <button
                            onClick={() => onEdit(n)}
                            className="p-1.5 text-zinc-500 hover:text-zinc-100 hover:bg-zinc-800 transition-all"
                            aria-label={`Edit ${n.shortname || n.nasname}`}
                            title="Edit"
                        >
                            <Edit size={14} aria-hidden="true" />
                        </button>
                        <button
                            onClick={() => onAnalytics(n)}
                            className="p-1.5 text-zinc-500 hover:text-blue-400 hover:bg-zinc-800 transition-all"
                            aria-label={`View analytics for ${n.shortname || n.nasname}`}
                            title="View Analytics"
                        >
                            <ExternalLink size={14} aria-hidden="true" />
                        </button>
                        <button
                            onClick={() => onDelete(n)}
                            className="p-1.5 text-zinc-500 hover:text-rose-400 hover:bg-zinc-800 transition-all"
                            aria-label={`Delete ${n.shortname || n.nasname}`}
                            title="Delete"
                        >
                            <Trash size={14} aria-hidden="true" />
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
                emptyIcon={hasActiveFilters ? <IconFilter size={28} className="text-zinc-700" /> : <IconActivity size={28} className="text-zinc-700" />}
                emptyTitle={hasActiveFilters ? "No NAS matches current filters" : "No NAS registered"}
                emptyDescription={hasActiveFilters ? "Try adjusting or clearing your active filters" : "Infrastructure registry is currently empty"}
                footer={(table) => (
                    <td colSpan={11} className="px-4 py-3 bg-[#0f0f11] border-t border-zinc-800/50">
                        {data.length > 0 && (
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2 text-[10px] font-bold text-zinc-500 tracking-wider">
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
                                        <div className="flex items-center gap-2">
                                            <span className="text-[10px] font-bold text-zinc-500 tracking-wider">Rows per page</span>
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
                                    )}

                                    {table.getPageCount() > 1 && (
                                        <div className="flex items-center gap-1 border-l border-zinc-800/60 pl-6">
                                            <button
                                                onClick={() => table.previousPage()}
                                                disabled={!table.getCanPreviousPage()}
                                                className="p-1 hover:bg-zinc-800 text-zinc-500 hover:text-zinc-200 disabled:opacity-20 transition-all border border-zinc-800 rounded"
                                                aria-label="Go to previous page"
                                            >
                                                <ChevronLeft size={14} aria-hidden="true" />
                                            </button>
                                            <button
                                                onClick={() => table.nextPage()}
                                                disabled={!table.getCanNextPage()}
                                                className="p-1 hover:bg-zinc-800 text-zinc-500 hover:text-zinc-200 disabled:opacity-20 transition-all border border-zinc-800 rounded"
                                                aria-label="Go to next page"
                                            >
                                                <ChevronRight size={14} aria-hidden="true" />
                                            </button>
                                        </div>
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
