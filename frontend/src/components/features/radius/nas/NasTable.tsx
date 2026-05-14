// [2026-05-14] Antigravity
// CHANGE  : Modernized NasTable with high-fidelity "Industrial Stealth" tokens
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
            header: 'Infrastructure_Identity',
            columns: [
                {
                    header: 'Registry_ID',
                    sortable: true,
                    cell: (n) => (
                        <div className="flex items-center gap-4 py-2 group/id cursor-pointer" onClick={() => onAnalytics(n)}>
                            <div className={cn(
                                "w-1.5 h-6 rounded-full transition-all duration-500 shadow-sm",
                                n.is_enabled && !n.is_online ? "bg-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.5)] animate-pulse" : n.is_enabled ? "bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.5)]" : "bg-zinc-700 shadow-inner"
                            )} />
                            <div className="flex flex-col">
                                <span className="font-black text-zinc-100 group-hover/id:text-primary active:scale-[0.98] transition-all tracking-widest text-[12px] uppercase">
                                    {n.shortname || n.nasname}
                                </span>
                                <span className="text-[10px] text-zinc-500 font-black tabular-nums tracking-tighter mt-0.5">
                                    {n.nasname}
                                </span>
                            </div>
                            <ExternalLink size={14} strokeWidth={2.5} className="opacity-0 group-hover/id:opacity-100 transition-all text-primary -translate-x-1 group-hover/id:translate-x-0" />
                        </div>
                    )
                },
                {
                    header: 'Hardware_Profile',
                    cell: (n) => (
                        <div className="flex flex-col">
                            <span className="text-zinc-200 font-black tabular-nums text-[11px] uppercase tracking-widest">
                                {n.vendor || n.type || 'Generic'} {n.model ? `/ ${n.model}` : ''}
                            </span>
                            <span className="text-[10px] text-zinc-600 font-black tabular-nums tracking-widest mt-0.5">
                                {n.management_mac || 'NO_IDENTIFIER_MAC'}
                            </span>
                        </div>
                    )
                }
            ]
        },
        {
            header: 'Operational_Topology',
            columns: [
                {
                    header: 'Gateway_Config',
                    cell: (n) => (
                        <div className="flex flex-col">
                            <span className="text-zinc-300 font-black tabular-nums text-[11px] tracking-widest uppercase">
                                PORT_{n.ports || 1812} • SNMP_{n.snmp_version?.startsWith('v') ? n.snmp_version : `v${n.snmp_version || '2C'}`}
                            </span>
                            <div className="flex items-center gap-1.5 mt-1">
                                <span className="text-[9px] text-zinc-500 font-black uppercase tracking-widest">
                                    LOC_{sites.find(s => s.id === n.site_id)?.name || 'CENTRAL_HUB'}
                                </span>
                            </div>
                        </div>
                    )
                },
                {
                    header: 'Operational_State',
                    align: 'center',
                    cell: (n) => {
                        const status = deriveStandardStatus(n);

                        const config: Record<NasInventoryStatus, { color: string; bg: string; label: string }> = {
                            operational: { color: 'text-emerald-500', bg: 'bg-emerald-500/10', label: 'OPERATIONAL_ACTIVE' },
                            warning: { color: 'text-amber-500', bg: 'bg-amber-500/10', label: 'DEGRADED_STATE' },
                            critical: { color: 'text-rose-500', bg: 'bg-rose-500/10', label: 'CRITICAL_FAILURE' },
                            offline: { color: 'text-rose-500', bg: 'bg-rose-500/10', label: 'OFFLINE_REGISTRY' },
                            maintenance: { color: 'text-purple-500', bg: 'bg-purple-500/10', label: 'MAINTENANCE_MODE' },
                            unmanaged: { color: 'text-zinc-500', bg: 'bg-surface-highlight', label: 'ADMIN_DISABLED' }
                        };

                        const { color, bg, label } = config[status] || config.operational;
                        const isUnreachable = n.is_enabled && !n.is_online;
                        const displayLabel = isUnreachable ? 'PING_TIMEOUT_ERR' : label;
                        const displayBg = isUnreachable ? 'bg-rose-500/10 border-rose-500/20 shadow-[0_0_15px_rgba(244,63,94,0.1)]' : bg;
                        const displayColor = isUnreachable ? 'text-rose-500 font-black' : color;

                        return (
                            <div className={cn(
                                "inline-flex items-center gap-2.5 px-3 py-1.5 rounded-sm text-[10px] font-black border border-border-strong/50 tracking-widest transition-all hover:bg-surface-highlight cursor-default uppercase",
                                displayBg, displayColor
                            )}>
                                <div className={cn(
                                    "w-2 h-2 rounded-full shadow-[0_0_10px_currentColor]",
                                    isUnreachable ? "bg-rose-500 animate-ping" : color.replace('text-', 'bg-')
                                )} />
                                {displayLabel}
                            </div>
                        );
                    }
                }
            ]
        },
        {
            header: 'Telemetry_Intelligence',
            columns: [
                {
                    header: 'Active_Concurrency',
                    align: 'right',
                    cell: (n) => {
                        const sessions = n.active_sessions ?? 0;
                        const isHigh = sessions > 800;
                        return (
                            <div className="flex flex-col items-end gap-2">
                                <div className="flex items-center gap-2">
                                    <span className={cn(
                                        "font-black tabular-nums text-[14px] leading-none tracking-tighter",
                                        !n.is_enabled ? "text-zinc-700" : isHigh ? "text-amber-500" : "text-primary"
                                    )}>
                                        {!n.is_enabled ? '--' : sessions.toLocaleString()}
                                    </span>
                                    <span className="text-[9px] font-black text-zinc-600 tracking-widest uppercase">Sessions</span>
                                </div>
                                <div className="h-1.5 w-20 bg-surface-1 border border-border-strong/50 rounded-full overflow-hidden shadow-inner">
                                    <div
                                        className={cn(
                                            "h-full transition-all duration-700 relative", 
                                            !n.is_enabled ? "bg-zinc-800" : isHigh ? "bg-amber-500 shadow-[0_0_12px_rgba(245,158,11,0.5)]" : "bg-primary shadow-[0_0_12px_rgba(0,111,255,0.5)]"
                                        )}
                                        style={{ width: `${!n.is_enabled ? 0 : Math.min(100, (sessions / 1000) * 100)}%` }}
                                    >
                                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent animate-shimmer" />
                                    </div>
                                </div>
                            </div>
                        );
                    }
                },
                {
                    header: 'Throughput_Bitrate',
                    align: 'right',
                    cell: (n) => {
                        const formatBandwidth = (bps: number) => {
                            if (!n.is_enabled) return '--';
                            const mbps = bps / 1000000;
                            return mbps >= 1000
                                ? `${(mbps / 1000).toFixed(2)} GBPS`
                                : `${mbps.toFixed(1)} MBPS`;
                        };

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
                            <div className="flex items-center gap-4 tabular-nums text-[11px] font-black justify-end">
                                {isWanAggregated && (
                                    <span className="text-[8px] font-black text-cyan-400 px-2 py-0.5 bg-cyan-500/10 border border-cyan-500/30 rounded-sm tracking-widest shadow-[0_0_10px_rgba(6,182,212,0.15)] uppercase" title="WAN Aggregated Telemetry">
                                        WAN_AGG
                                    </span>
                                )}
                                <div className="flex items-center gap-6">
                                    <div className="flex flex-col items-end">
                                        <span className="text-zinc-600 text-[8px] font-black tracking-widest uppercase mb-1">Ingress</span>
                                        <span className={cn("leading-none tracking-tighter", !n.is_enabled ? "text-zinc-700" : "text-emerald-500")}>{formatBandwidth(rxBps)}</span>
                                    </div>
                                    <div className="flex flex-col items-end">
                                        <span className="text-zinc-600 text-[8px] font-black tracking-widest uppercase mb-1">Egress</span>
                                        <span className={cn("leading-none tracking-tighter", !n.is_enabled ? "text-zinc-700" : "text-primary")}>{formatBandwidth(txBps)}</span>
                                    </div>
                                </div>
                            </div>
                        );
                    }
                },
                {
                    header: 'Node_Latency',
                    align: 'center',
                    cell: (n) => {
                        const lat = typeof n.latency_ms === 'number' ? n.latency_ms : 0;
                        const hasLat = typeof n.latency_ms === 'number' && n.is_enabled;
                        return (
                            <span className={cn(
                                "font-black tabular-nums text-[14px] tracking-tighter transition-colors uppercase",
                                !n.is_enabled ? 'text-zinc-700' : lat > 100 ? 'text-rose-500' : lat > 50 ? 'text-amber-500' : 'text-emerald-500'
                            )}>
                                {hasLat ? `${lat.toFixed(1)}MS` : '--'}
                            </span>
                        );
                    }
                }
            ]
        },
        {
            header: 'Enforcement_Audit',
            columns: [
                {
                    header: 'Stream_State',
                    cell: (n) => (
                        <div className="flex items-center gap-3">
                            <div className={cn(
                                "w-2 h-2 rounded-full shadow-[0_0_8px_currentColor]", 
                                n.is_monitored ? "bg-emerald-500 shadow-emerald-500/20" : "bg-zinc-800"
                            )} />
                            <span className="text-[10px] font-black text-zinc-500 tracking-widest uppercase">
                                {n.is_monitored ? 'SYNCHRONIZED' : 'MUTED_ARCHIVE'}
                            </span>
                        </div>
                    )
                },
                {
                    header: 'Policy_Tag',
                    align: 'center',
                    cell: (n) => (
                        <div className={cn(
                            "px-3 py-1 rounded-sm text-[10px] font-black tracking-widest uppercase border border-transparent transition-all",
                            n.is_enabled ? "text-emerald-500 bg-emerald-500/10 hover:border-emerald-500/20" : "text-rose-500 bg-rose-500/10 hover:border-rose-500/20"
                        )}>
                            {n.is_enabled ? 'PROV_ENABLE' : 'SEC_LOCKED'}
                        </div>
                    )
                }
            ]
        },
    ], [sites, onAnalytics]);

    return (
        <div className="relative bg-surface-0">

            <DataTable<NasRow>
                data={data}
                columns={columns}
                loading={loading}
                actions={(n: NasRow) => (
                    <div className="flex items-center gap-2 opacity-20 group-hover:opacity-100 transition-all duration-300" role="toolbar" aria-label={`Actions for ${n.shortname || n.nasname}`}>
                        <button
                            onClick={() => onEdit(n)}
                            className="w-9 h-9 flex items-center justify-center text-zinc-500 hover:text-zinc-100 hover:bg-surface-highlight transition-all rounded-sm border border-transparent hover:border-border-strong active:scale-95"
                            aria-label={`Edit ${n.shortname || n.nasname}`}
                            title="Edit Provisioning"
                        >
                            <Edit size={16} strokeWidth={2.5} aria-hidden="true" />
                        </button>
                        <button
                            onClick={() => onAnalytics(n)}
                            className="w-9 h-9 flex items-center justify-center text-zinc-500 hover:text-primary hover:bg-primary/10 transition-all rounded-sm border border-transparent hover:border-primary/30 active:scale-95"
                            aria-label={`View analytics for ${n.shortname || n.nasname}`}
                            title="Operational Analytics"
                        >
                            <ExternalLink size={16} strokeWidth={2.5} aria-hidden="true" />
                        </button>
                        <button
                            onClick={() => onDelete(n)}
                            className="w-9 h-9 flex items-center justify-center text-zinc-500 hover:text-rose-500 hover:bg-rose-500/10 transition-all rounded-sm border border-transparent hover:border-rose-500/30 active:scale-95"
                            aria-label={`Delete ${n.shortname || n.nasname}`}
                            title="Decommission Node"
                        >
                            <Trash size={16} strokeWidth={2.5} aria-hidden="true" />
                        </button>
                    </div>
                )}
                enableRowSelection
                _selectedRows={selectedNas}
                onSelectionChange={onSelectionChange}
                density="compact"
                hidePagination={hidePagination}
                borderless
                rowClassName={cn("group transition-all duration-200 border-b border-border-strong/30 hover:bg-surface-highlight/10", data.length === 0 && hasActiveFilters ? "opacity-40" : "")}
                minRows={minRowsValue}
                emptyAction={data.length === 0 ? (
                    hasActiveFilters ? (
                        <button
                            onClick={onClearFilters}
                            className="mt-4 h-10 px-8 bg-zinc-100 hover:bg-white text-zinc-950 text-[11px] font-black rounded-sm transition-all shadow-xl uppercase tracking-widest"
                            aria-label="Clear active NAS inventory filters"
                        >
                            Clear_Active_Filters
                        </button>
                    ) : (
                        <button
                            onClick={() => onAddNas?.()}
                            className="mt-4 h-10 px-8 bg-primary hover:bg-primary-hover text-white text-[11px] font-black rounded-sm transition-all shadow-xl uppercase tracking-widest"
                            aria-label="Register new NAS device"
                        >
                            Provision_New_Asset
                        </button>
                    )
                ) : null}
                emptyIcon={hasActiveFilters ? <IconFilter size={32} className="text-zinc-800" strokeWidth={1.5} /> : <IconActivity size={32} className="text-zinc-800" strokeWidth={1.5} />}
                emptyTitle={hasActiveFilters ? "NO_FILTER_MATCHES" : "REGISTRY_EMPTY"}
                emptyDescription={hasActiveFilters ? "Adjust search criteria or reset global filters." : "Infrastructure registry is currently offline or empty."}
                footer={(table) => (
                    <td colSpan={11} className="px-6 py-4 bg-surface-1 border-t border-border-strong">
                        {data.length > 0 && (
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-3 text-[10px] font-black text-zinc-500 tracking-widest uppercase">
                                    <span>Registry_Context</span>
                                    <div className="w-1.5 h-1.5 rounded-full bg-border-strong shadow-inner" />
                                    <span className="text-zinc-300 font-mono tracking-tight">
                                        {table.getPageCount() > 1
                                            ? `Page ${table.getState().pagination.pageIndex + 1} / ${table.getPageCount()}`
                                            : `${data.length} Assets_Synchronized`
                                        }
                                    </span>
                                </div>

                                <div className="flex items-center gap-8">
                                    {!hidePagination && (
                                        <div className="flex items-center gap-3">
                                            <span className="text-[10px] font-black text-zinc-500 tracking-widest uppercase">Density_Scale</span>
                                            <div className="flex items-center bg-surface-0 border border-border-strong rounded-sm overflow-hidden shadow-inner">
                                                {[10, 20, 50, 100].map((size) => (
                                                    <button
                                                        key={size}
                                                        onClick={() => table.setPageSize(size)}
                                                        className={cn(
                                                            "px-4 py-1 text-[10px] font-black transition-all border-r last:border-0 border-border-strong tabular-nums",
                                                            table.getState().pagination.pageSize === size
                                                                ? "bg-primary text-white"
                                                                : "text-zinc-500 hover:text-zinc-200 hover:bg-surface-highlight"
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
                                        <div className="flex items-center gap-2 border-l border-border-strong pl-8">
                                            <button
                                                onClick={() => table.previousPage()}
                                                disabled={!table.getCanPreviousPage()}
                                                className="p-1.5 hover:bg-surface-highlight text-zinc-500 hover:text-zinc-100 disabled:opacity-20 transition-all border border-border-strong rounded-sm active:scale-95"
                                                aria-label="Go to previous page"
                                            >
                                                <ChevronLeft size={16} strokeWidth={2.5} aria-hidden="true" />
                                            </button>
                                            <button
                                                onClick={() => table.nextPage()}
                                                disabled={!table.getCanNextPage()}
                                                className="p-1.5 hover:bg-surface-highlight text-zinc-500 hover:text-zinc-100 disabled:opacity-20 transition-all border border-border-strong rounded-sm active:scale-95"
                                                aria-label="Go to next page"
                                            >
                                                <ChevronRight size={16} strokeWidth={2.5} aria-hidden="true" />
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
