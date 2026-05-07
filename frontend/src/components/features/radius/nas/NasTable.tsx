// [2026-05-02] Antigravity
// CHANGE  : Final validation and integrity sweep for NasTable; optimized operational count logic and field fallbacks
// REASON  : User requested re-validation; ensuring accurate data representation and FreeRADIUS schema resilience
// IMPACT  : NAS Inventory table (Infrastructure Registry)
// REF     : UI-UX-PROFESSIONALIZATION, DATA-INTEGRITY-AUDIT

"use client";

import React, { useMemo } from 'react';
import { Button } from '@/components/ui/Button';
import { DataTable, type Column } from '@/components/ui/DataTable';
import {
    IconRouter as Router,
    IconServer as Server,
    IconRadio as Radio,
    IconActivity as Activity,
    IconGlobe as Globe,
    IconChartLine as ChartLine,
    IconNetwork as Network,
    IconDatabase as Database,
    IconTrash as Trash,
    IconInfoCircle as InfoCircle,
    IconBoxModel as BoxModel
} from '@tabler/icons-react';
import { cn } from '@/lib/utils';
import type { NasRow, NasHealthResult } from '../nas-inventory.types';

const VENDOR_ICONS: Record<string, React.ReactNode> = {
    mikrotik: <Router className="w-4 h-4 text-zinc-500" />,
    cisco: <Server className="w-4 h-4 text-zinc-500" />,
    ubiquiti: <Radio className="w-4 h-4 text-zinc-500" />,
    other: <Router className="w-4 h-4 text-zinc-500" />
};

interface NasTableProps {
    data: NasRow[];
    healthMap: Record<number, NasHealthResult>;
    sites: { id: number; name: string; code: string }[];
    onEdit: (nas: NasRow) => void;
    onDelete: (nas: NasRow) => void;
    onAnalytics: (nas: NasRow) => void;
    loading: boolean;
    onRefresh: () => void;
    selectedNas?: NasRow[];
    onSelectionChange?: (selected: NasRow[]) => void;
}

import { IndustrialRegistry, RegistryHeader } from '@/components/ui/IndustrialRegistry';

export function NasTable({
    data,
    healthMap,
    sites,
    onEdit,
    onDelete,
    onAnalytics,
    loading,
    onRefresh,
    selectedNas = [],
    onSelectionChange = () => { }
}: NasTableProps): React.ReactElement {
    // [VALIDATION] Calculate actual operational status for title summary
    const operationalCount = useMemo(() =>
        data.filter(n => healthMap[n.id]?.status === 'online').length
        , [data, healthMap]);

    const columns: Column<NasRow>[] = [
// ... (columns logic remains same)
        {
            header: 'Identity',
            sortable: true,
            accessorKey: 'shortname',
            cell: (n) => (
                <div className="flex items-center gap-4 group/identity min-w-[240px] py-1.5">
                    <div className="w-11 h-11 rounded-none bg-zinc-800 border border-zinc-800 flex items-center justify-center transition-all duration-300 group-hover/identity:border-primary/40 shrink-0 shadow-none">
                        {React.isValidElement(VENDOR_ICONS[n.type])
                            ? React.cloneElement(VENDOR_ICONS[n.type] as React.ReactElement<{ className?: string }>, { className: "w-5 h-5 text-zinc-400 group-hover/identity:text-zinc-100 transition-colors" })
                            : VENDOR_ICONS.other}
                    </div>
                    <div className="flex flex-col gap-1 overflow-hidden">
                        <div className="flex items-center gap-2">
                            <span className={cn(
                                "text-[13px] font-bold transition-colors leading-none truncate",
                                n.is_enabled !== false ? "text-zinc-100 group-hover/identity:text-primary" : "text-destructive"
                            )}>
                                {n.shortname || n.nasname}
                            </span>
                            {n.description && (
                                <InfoCircle className="w-3.5 h-3.5 text-zinc-600 hover:text-zinc-300 transition-colors cursor-help shrink-0" title={n.description} />
                            )}
                        </div>
                        <div className="flex flex-col gap-0.5">
                            <span className="text-[10px] font-mono tracking-tight text-zinc-500 font-medium tabular-nums leading-none">
                                {n.nasname}
                            </span>
                            {n.aliases && n.aliases.length > 0 && (
                                <div className="flex flex-wrap gap-1 mt-1">
                                    {n.aliases.map((alias, idx) => (
                                        <span key={idx} className="text-[9px] font-mono text-zinc-500 bg-zinc-900/50 px-1.5 py-0.5 border border-zinc-800/40 rounded-none leading-tight">
                                            {alias}
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )
        },
        {
            header: 'Operational Info',
            className: "border-l border-zinc-800/60 pl-8",
            cell: (n) => (
                <div className="flex flex-col gap-3 min-w-[200px]">
                    {n.tags && n.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                            {n.tags.map((tag) => (
                                <span key={tag} className="text-[9px] font-bold px-2 py-0.5 rounded-none bg-purple-500/5 border border-purple-500/10 text-purple-400/80">
                                    {tag}
                                </span>
                            ))}
                        </div>
                    )}
                    {n.comment && (
                        <div className="flex items-start gap-2">
                            <span className="text-zinc-500 mt-0.5">📝</span>
                            <div className="flex-1">
                                <p className="text-[10px] text-zinc-400 font-medium leading-tight line-clamp-2">
                                    {n.comment}
                                </p>
                            </div>
                        </div>
                    )}
                    {!n.tags?.length && !n.comment && (
                        <span className="text-[9px] text-zinc-500 font-medium italic">No notes</span>
                    )}
                </div>
            )
        },
        {
            header: 'Architecture',
            accessorKey: 'type',
            sortable: true,
            className: "border-l border-zinc-800/60 pl-8",
            cell: (n) => (
                <div className="flex min-w-[100px] justify-start">
                    <div className="px-3 py-1.5 rounded-none bg-zinc-800/40 border border-zinc-700/30 text-[10px] font-bold text-zinc-400 transition-colors group-hover:text-zinc-200">
                        {n.type || 'Unknown'}
                    </div>
                </div>
            )
        },
        {
            header: 'Access control',
            className: "border-l border-zinc-800/60 pl-8",
            cell: (n) => (
                <div className="flex flex-col gap-3 min-w-[160px]">
                    <div className="flex items-center gap-4">
                        <Network className="w-3.5 h-3.5 text-zinc-500/80" />
                        <div className="flex flex-col">
                            <span className="text-[9px] font-bold text-zinc-500/80 leading-none">Radius port</span>
                            <span className="text-[11px] text-zinc-400 tabular-nums font-mono font-bold mt-1">{n.ports || 1812}</span>
                        </div>
                    </div>
                    <div className="flex items-center gap-4">
                        <Database className="w-3.5 h-3.5 text-zinc-500/80" />
                        <div className="flex flex-col">
                            <span className="text-[9px] font-bold text-zinc-500/80 leading-none">SNMP spec</span>
                            <span className="text-[11px] text-zinc-400 tabular-nums font-mono font-bold mt-1">{n.snmp_version || 'v2c'}</span>
                        </div>
                    </div>
                </div>
            )
        },
        {
            header: 'Health state',
            className: "border-l border-zinc-800/60 pl-8",
            cell: (n) => {
                const health = healthMap[n.id];
                if (!n.is_monitored) return (
                    <div className="min-w-[140px] flex items-center h-full">
                        <span className="text-[10px] font-bold text-zinc-500/40 italic">Unmanaged</span>
                    </div>
                );

                if (!health) return (
                    <div className="flex items-center gap-4 text-zinc-500/40 animate-pulse min-w-[140px]">
                        <Activity className="w-3.5 h-3.5" />
                        <span className="text-[9px] font-black uppercase tracking-[0.2em]">Acquiring...</span>
                    </div>
                );

                const isOnline = health.status === 'online';
                return (
                    <div className="flex flex-col gap-2.5 min-w-[160px] group/health">
                        <div className="flex items-center gap-2">
                            <div className={cn("h-1.5 w-1.5 rounded-none", isOnline ? "bg-success" : "bg-destructive")} />
                            <span className={cn(
                                "text-[11px] font-bold leading-none",
                                isOnline ? "text-success" : "text-destructive"
                            )}>
                                {isOnline ? 'Operational' : 'Critical'}
                            </span>
                        </div>
                        {isOnline && health.latency_ms !== null && (
                            <div className="flex items-center gap-2 px-0.5">
                                <span className={cn(
                                    "text-[10px] font-mono font-bold tabular-nums leading-none",
                                    health.latency_ms > 100 ? "text-warning" : "text-zinc-500"
                                )}>
                                    {health.latency_ms < 1
                                        ? `${health.latency_ms.toFixed(2)}ms`
                                        : `${health.latency_ms.toFixed(0)}ms`}
                                    <span className="text-[9px] opacity-40 ml-1.5 font-medium tracking-tight">RTT</span>
                                </span>
                            </div>
                        )}
                        {health.error && !isOnline && (
                            <div className="text-[9px] font-bold text-destructive/60 leading-tight line-clamp-1 max-w-[140px]">
                                {health.error}
                            </div>
                        )}
                    </div>
                );
            }
        },
        {
            header: 'Performance',
            className: "border-l border-zinc-800/60 pl-8",
            cell: (n) => {
                const extra = (n.extra_data as { current_bandwidth_mbps?: number; traffic_usage_mbps?: number; active_sessions?: number }) || {};
                const traffic = extra.current_bandwidth_mbps || extra.traffic_usage_mbps || 0;
                const sessions = extra.active_sessions || 0;

                return (
                    <div className="flex flex-col gap-3 min-w-[160px]">
                        <div className="flex items-center gap-5">
                            <Activity className="w-3.5 h-3.5 text-zinc-500/60" />
                            <div className="flex flex-col">
                                <span className="text-[9px] font-bold text-zinc-500 leading-none">Throughput</span>
                                <span className="text-[12px] font-bold text-zinc-300 font-mono tabular-nums mt-1">
                                    {traffic.toFixed(1)} <span className="text-zinc-500 ml-1 font-medium text-[10px]">Mbps</span>
                                </span>
                            </div>
                        </div>
                        <div className="flex items-center gap-5">
                            <Radio className="w-3.5 h-3.5 text-zinc-500/60" />
                            <div className="flex flex-col">
                                <span className="text-[9px] font-bold text-zinc-500 leading-none">Active flows</span>
                                <span className="text-[12px] font-bold text-zinc-300 font-mono tabular-nums mt-1">
                                    {sessions} <span className="text-zinc-500 ml-1 font-medium text-[10px]">Sessions</span>
                                </span>
                            </div>
                        </div>
                    </div>
                );
            }
        },
        {
            header: 'Resources',
            className: "border-l border-zinc-800/60 pl-8",
            cell: (n) => {
                const extra = (n.extra_data as { cpu_usage?: number; memory_usage?: number }) || {};
                const cpu = extra.cpu_usage || 0;
                const ram = extra.memory_usage || 0;

                return (
                    <div className="flex flex-col gap-4 min-w-[160px]">
                        <div className="flex flex-col gap-1.5">
                            <div className="flex items-center justify-between">
                                <span className="text-[9px] font-bold text-zinc-500 leading-none">CPU load</span>
                                <span className="text-[11px] font-mono font-bold text-zinc-300 tabular-nums leading-none">
                                    {Math.round(cpu)}%
                                </span>
                            </div>
                            <div className="w-full h-1 bg-zinc-900 border border-zinc-800/40">
                                <div className={cn("h-full transition-all duration-700", cpu > 80 ? "bg-destructive" : "bg-primary/40")} style={{ width: `${cpu}%` }} />
                            </div>
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <div className="flex items-center justify-between">
                                <span className="text-[9px] font-bold text-zinc-500 leading-none">Memory</span>
                                <span className="text-[11px] font-mono font-bold text-zinc-300 tabular-nums leading-none">
                                    {Math.round(ram)}%
                                </span>
                            </div>
                            <div className="w-full h-1 bg-zinc-900 border border-zinc-800/40">
                                <div className={cn("h-full transition-all duration-700", ram > 90 ? "bg-destructive" : "bg-primary/40")} style={{ width: `${ram}%` }} />
                            </div>
                        </div>
                    </div>
                );
            }
        },
        {
            header: 'Physical location',
            accessorKey: 'site_id',
            className: "border-l border-zinc-800/60 pl-8",
            cell: (n) => {
                const site = sites.find(s => s.id === n.site_id);
                return (
                    <div className="flex flex-col gap-3 min-w-[180px]">
                        <div className="flex items-center gap-3">
                            <Globe size={13} className="text-zinc-500" />
                            <span className="text-[12px] font-bold text-zinc-300 tracking-tight leading-none">
                                {site ? site.name : 'Core Infrastructure'}
                            </span>
                        </div>
 
                        {(n.rack_id || n.room_id) ? (
                            <div className="flex items-center gap-3 text-zinc-500">
                                <BoxModel size={12} className="opacity-60" />
                                <div className="flex flex-col gap-1">
                                    {n.rack_id && (
                                        <span className="text-[10px] font-semibold tracking-tight leading-none">
                                            Rack {n.rack_id} {n.rack_position ? `[Pos ${n.rack_position}U]` : ''}
                                        </span>
                                    )}
                                </div>
                            </div>
                        ) : (
                            <span className="text-[10px] font-medium text-zinc-500/40 ml-6">
                                Unassigned rack
                            </span>
                        )}
                    </div>
                );
            }
        }
    ];

    return (
        <IndustrialRegistry>
            <DataTable<NasRow>
                title={(
                    <RegistryHeader 
                        title="Asset Registry"
                        description="Synchronized with Core Management Plane"
                        statusLabel="Nodes Operational"
                        statusCount={operationalCount}
                        totalCount={data.length}
                        statusColor={operationalCount === data.length ? 'success' : 'warning'}
                    />
                )}
                data={data}
                columns={columns}
                loading={loading}
                onRefresh={onRefresh}
                actions={(n: NasRow) => (
                    <div className="flex items-center gap-2 px-2">
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => onAnalytics(n)}
                            className="h-8 w-8 text-zinc-500 hover:text-zinc-100 hover:bg-zinc-800 border border-transparent hover:border-zinc-700 rounded-none transition-all"
                            title="Real-time Analytics"
                        >
                            <ChartLine className="w-4 h-4" />
                        </Button>
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => onEdit(n)}
                            className="h-8 w-8 text-zinc-500 hover:text-zinc-100 hover:bg-zinc-800 border border-transparent hover:border-zinc-700 rounded-none transition-all"
                            title="FreeRADIUS Config"
                        >
                            <Server className="w-4 h-4" />
                        </Button>
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => onDelete(n)}
                            className="h-8 w-8 text-zinc-500/60 hover:text-destructive hover:bg-destructive/10 border border-transparent hover:border-destructive/50 rounded-none transition-all"
                            title="Decommission Node"
                        >
                            <Trash className="w-4 h-4" />
                        </Button>
                    </div>
                )}
                enableRowSelection
                _selectedRows={selectedNas}
                onSelectionChange={onSelectionChange}
                density="compact"
            />
        </IndustrialRegistry>
    );
}
