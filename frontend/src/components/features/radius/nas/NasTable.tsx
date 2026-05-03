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
    IconFingerprint as Fingerprint,
    IconActivity as Activity,
    IconGlobe as Globe,
    IconShieldCheck as ShieldCheck,
    IconChartLine as ChartLine,
    IconNetwork as Network,
    IconDatabase as Database,
    IconTrash as Trash,
    IconInfoCircle as InfoCircle,
    IconShieldLock as ShieldLock,
    IconBoxModel as BoxModel
} from '@tabler/icons-react';
import { cn } from '@/lib/utils';
import type { NasRow, NasHealthResult } from '../nas-inventory.types';

const VENDOR_ICONS: Record<string, React.ReactNode> = {
    mikrotik: <Router className="w-4 h-4 text-zinc-100" />,
    cisco: <Server className="w-4 h-4 text-zinc-100" />,
    ubiquiti: <Radio className="w-4 h-4 text-zinc-100" />,
    other: <Router className="w-4 h-4 text-zinc-100" />
};

interface NasTableProps {
    data: NasRow[];
    healthMap: Record<number, NasHealthResult>;
    sites: { id: number; name: string; code: string }[];
    onEdit: (nas: NasRow) => void;
    onDelete: (nas: NasRow) => void;
    onToggleEnable: (nas: NasRow) => void;
    onCheckHealth: (id: number) => void;
    onAnalytics: (nas: NasRow) => void;
    loading: boolean;
    onRefresh: () => void;
    selectedNas?: NasRow[];
    onSelectionChange?: (selected: NasRow[]) => void;
}

export function NasTable({
    data,
    healthMap,
    sites,
    onEdit,
    onDelete,
    onAnalytics,
    loading,
    onRefresh,
    selectedNas: _selectedNas = [],
    onSelectionChange = () => { }
}: NasTableProps) {
    // [VALIDATION] Calculate actual operational status for title summary
    const operationalCount = useMemo(() =>
        data.filter(n => healthMap[n.id]?.status === 'online').length
        , [data, healthMap]);

    const columns: Column<NasRow>[] = [
        {
            header: 'Identity',
            sortable: true,
            accessorKey: 'shortname',
            cell: (n) => (
                <div className="flex items-center gap-4 group/identity min-w-[200px] py-2">
                    <div className="w-10 h-10 rounded-none bg-zinc-950 border border-zinc-800 flex items-center justify-center transition-all duration-300 group-hover/identity:border-zinc-700 shrink-0">
                        {VENDOR_ICONS[n.type] || VENDOR_ICONS.other}
                    </div>
                    <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                            <span className="text-[13px] font-bold text-zinc-50 uppercase tracking-wide group-hover/identity:text-white transition-colors leading-tight">
                                {n.shortname || n.nasname}
                            </span>
                            {n.description && (
                                <InfoCircle className="w-3.5 h-3.5 text-zinc-400 hover:text-zinc-200 transition-colors cursor-help" title={n.description} />
                            )}
                        </div>
                        <div className="flex items-center gap-2 text-zinc-500">
                            <Fingerprint className="w-3 h-3" />
                            <span className="text-[9px] font-mono tracking-widest uppercase font-bold leading-none">
                                {n.nasname}
                            </span>
                        </div>
                    </div>
                </div>
            )
        },
        {
            header: 'Security',
            accessorKey: 'has_secret',
            cell: (n) => (
                <div className="flex items-center gap-3 min-w-[100px]">
                    <div className={cn(
                        "p-1.5 rounded-none border",
                        n.has_secret
                            ? "bg-emerald-500/5 border-emerald-500/20 text-emerald-500"
                            : "bg-amber-500/5 border-amber-500/20 text-amber-500"
                    )}>
                        {n.has_secret ? <ShieldCheck size={14} /> : <ShieldLock size={14} />}
                    </div>
                    <span className={cn(
                        "text-[9px] font-bold uppercase tracking-widest",
                        n.has_secret ? "text-emerald-500/80" : "text-amber-500/80"
                    )}>
                        {n.has_secret ? 'Secret Set' : 'Unsecured'}
                    </span>
                </div>
            )
        },
        {
            header: 'Architecture',
            accessorKey: 'type',
            sortable: true,
            cell: (n) => (
                <div className="flex min-w-[120px] justify-start">
                    <div className="px-3 py-1.5 rounded-none bg-surface-2 border border-border-strong text-[10px] font-bold uppercase tracking-[0.2em] text-foreground transition-colors group-hover:border-primary/30">
                        {n.type}
                    </div>
                </div>
            )
        },
        {
            header: 'Access Control',
            cell: (n) => (
                <div className="flex flex-col gap-3 min-w-[160px]">
                    <div className="flex items-center gap-4">
                        <Network className="w-4 h-4 text-zinc-300" />
                        <div className="flex flex-col">
                            <span className="text-[8px] font-bold text-zinc-500 uppercase tracking-widest leading-none">Radius Port</span>
                            <span className="text-[11px] text-zinc-50 tabular-nums font-bold mt-1">{n.ports || 1812}</span>
                        </div>
                    </div>
                    <div className="flex items-center gap-4">
                        <Database className="w-4 h-4 text-zinc-300" />
                        <div className="flex flex-col">
                            <span className="text-[8px] font-bold text-zinc-500 uppercase tracking-widest leading-none">SNMP Spec</span>
                            <span className="text-[11px] text-zinc-50 tabular-nums font-bold mt-1">{n.snmp_version || 'v2c'}</span>
                        </div>
                    </div>
                </div>
            )
        },
        {
            header: 'Health State',
            cell: (n) => {
                const health = healthMap[n.id];
                if (!n.is_monitored) return (
                    <div className="min-w-[140px] border-l border-border pl-6 flex items-center h-full">
                        <span className="text-[10px] font-bold text-foreground-muted uppercase tracking-[0.2em] opacity-40 italic">Unmanaged</span>
                    </div>
                );
 
                if (!health) return (
                    <div className="flex items-center gap-4 text-foreground-muted animate-pulse min-w-[140px] border-l border-border pl-6">
                        <Activity className="w-3.5 h-3.5" />
                        <span className="text-[10px] font-bold uppercase tracking-[0.2em]">Acquiring...</span>
                    </div>
                );
 
                const isOnline = health.status === 'online';
                return (
                    <div className="flex flex-col gap-3 min-w-[160px] border-l border-border pl-6 group/health">
                        <div className={cn(
                            "inline-flex items-center gap-2 px-3 py-1 rounded-none border w-fit transition-all duration-300 shadow-none",
                            isOnline
                                ? "bg-success/5 border-success/20 text-success"
                                : "bg-destructive/5 border-destructive/20 text-destructive animate-pulse"
                        )} title={health.error || undefined}>
                            <div className={cn("h-1.5 w-1.5 rounded-none", isOnline ? "bg-success" : "bg-destructive")} />
                            <span className="text-[10px] font-black uppercase tracking-[0.15em] leading-none">
                                {isOnline ? 'Operational' : 'Critical Fault'}
                            </span>
                        </div>
                        {isOnline && health.latency_ms !== null && (
                            <div className="flex items-center gap-2 px-1">
                                <span className={cn(
                                    "text-[10px] font-mono font-bold uppercase tracking-widest tabular-nums leading-none",
                                    health.latency_ms > 100 ? "text-warning" : "text-foreground-secondary"
                                )}>
                                    {health.latency_ms < 1
                                        ? `${health.latency_ms.toFixed(2)}ms`
                                        : `${health.latency_ms.toFixed(0)}ms`}
                                    <span className="text-[8px] opacity-40 ml-2 font-black tracking-[0.2em]">RTT</span>
                                </span>
                            </div>
                        )}
                        {health.error && !isOnline && (
                            <div className="text-[8px] font-bold text-destructive/60 uppercase tracking-widest leading-tight line-clamp-1 max-w-[140px]">
                                {health.error}
                            </div>
                        )}
                    </div>
                );
            }
        },
        {
            header: 'Performance',
            cell: (n) => {
                const extra = (n.extra_data as { current_bandwidth_mbps?: number; traffic_usage_mbps?: number; active_sessions?: number }) || {};
                const traffic = extra.current_bandwidth_mbps || extra.traffic_usage_mbps || 0;
                const sessions = extra.active_sessions || 0;

                return (
                    <div className="flex flex-col gap-3 min-w-[160px]">
                        <div className="flex items-center gap-5">
                            <Activity className="w-4 h-4 text-zinc-200" />
                            <div className="flex flex-col">
                                <span className="text-[8px] font-bold text-zinc-500 uppercase tracking-widest leading-none">Throughput</span>
                                <span className="text-[11px] font-bold text-zinc-50 uppercase tracking-[0.1em] tabular-nums mt-1">
                                    {traffic.toFixed(1)} <span className="text-zinc-400 ml-1 font-medium text-[9px]">Mbps</span>
                                </span>
                            </div>
                        </div>
                        <div className="flex items-center gap-5">
                            <Radio className="w-4 h-4 text-zinc-200" />
                            <div className="flex flex-col">
                                <span className="text-[8px] font-bold text-zinc-500 uppercase tracking-widest leading-none">Active Flows</span>
                                <span className="text-[11px] font-bold text-zinc-50 uppercase tracking-[0.1em] tabular-nums mt-1">
                                    {sessions} <span className="text-zinc-400 ml-1 font-medium text-[9px]">Sessions</span>
                                </span>
                            </div>
                        </div>
                    </div>
                );
            }
        },
        {
            header: 'Resources',
            cell: (n) => {
                const extra = (n.extra_data as { cpu_usage?: number; memory_usage?: number }) || {};
                const cpu = extra.cpu_usage || 0;
                const ram = extra.memory_usage || 0;

                return (
                    <div className="flex flex-col gap-5 min-w-[180px] border-l border-zinc-800 pl-6">
                        <div className="flex flex-col gap-2.5">
                            <div className="flex items-center justify-between">
                                <span className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest leading-none whitespace-nowrap">CPU Load</span>
                                <span className="text-[10px] font-bold text-zinc-200 uppercase tabular-nums leading-none">
                                    {Math.round(cpu)}%
                                </span>
                            </div>
                            <div className="w-full h-1.5 bg-zinc-950 rounded-none overflow-hidden border border-zinc-800">
                                <div className={cn("h-full transition-all duration-700", cpu > 80 ? "bg-rose-500" : "bg-zinc-200")} style={{ width: `${cpu}%` }} />
                            </div>
                        </div>
                        <div className="flex flex-col gap-2.5">
                            <div className="flex items-center justify-between">
                                <span className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest leading-none whitespace-nowrap">Memory</span>
                                <span className="text-[10px] font-bold text-zinc-200 uppercase tabular-nums leading-none">
                                    {Math.round(ram)}%
                                </span>
                            </div>
                            <div className="w-full h-1.5 bg-zinc-950 rounded-none overflow-hidden border border-zinc-800">
                                <div className={cn("h-full transition-all duration-700", ram > 90 ? "bg-rose-500" : "bg-zinc-200")} style={{ width: `${ram}%` }} />
                            </div>
                        </div>
                    </div>
                );
            }
        },
        {
            header: 'Physical Location',
            accessorKey: 'site_id',
            cell: (n) => {
                const site = sites.find(s => s.id === n.site_id);
                return (
                    <div className="flex flex-col gap-3 min-w-[180px] pl-4 border-l border-zinc-800">
                        <div className="flex items-center gap-3">
                            <Globe size={13} className="text-zinc-500" />
                            <span className="text-[11px] font-bold text-zinc-100 uppercase tracking-[0.2em] leading-none">
                                {site ? site.name : 'Core Infrastructure'}
                            </span>
                        </div>

                        {(n.rack_id || n.room_id) ? (
                            <div className="flex items-center gap-3 text-zinc-400">
                                <BoxModel size={12} className="text-zinc-500" />
                                <div className="flex flex-col gap-1">
                                    {n.rack_id && (
                                        <span className="text-[9px] font-bold uppercase tracking-widest text-zinc-500 leading-none">
                                            Rack {n.rack_id} {n.rack_position ? `[Pos ${n.rack_position}U]` : ''}
                                        </span>
                                    )}
                                    {n.room_id && (
                                        <span className="text-[8px] font-bold uppercase tracking-[0.2em] text-zinc-600 leading-none">
                                            {n.rack_face ? `Face: ${n.rack_face}` : ''}
                                        </span>
                                    )}
                                </div>
                            </div>
                        ) : (
                            <span className="text-[9px] font-bold uppercase tracking-widest text-zinc-600 ml-6">
                                Unassigned Rack
                            </span>
                        )}
                    </div>
                );
            }
        }
    ];

    return (
        <div className="rounded-none border border-border bg-surface-1 overflow-hidden shadow-none">
            <div className="p-8">
                <DataTable<NasRow>
                    title={(
                        <div className="flex flex-col gap-6 mb-4">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-6">
                                    <div className="p-3.5 rounded-none bg-surface-2 border border-border-strong shadow-none">
                                        <ShieldCheck className="w-6 h-6 text-foreground" />
                                    </div>
                                    <div className="flex flex-col">
                                        <h2 className="text-xl font-black tracking-[0.4em] uppercase text-foreground leading-none">
                                            Asset Registry
                                        </h2>
                                        <div className="flex items-center gap-4 mt-2">
                                            <div className="flex items-center gap-2">
                                                <div className="h-1.5 w-1.5 rounded-none bg-success shadow-none" />
                                                <span className="text-[10px] text-foreground-secondary tracking-[0.2em] font-black uppercase">
                                                    {operationalCount} / {data.length} Nodes Online
                                                </span>
                                            </div>
                                            <div className="w-px h-3 bg-border" />
                                            <span className="text-[9px] text-foreground-muted tracking-[0.1em] font-bold uppercase italic opacity-60">
                                                Registry synchronized with core plane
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
                    actions={(n: NasRow) => (
                        <div className="flex items-center gap-2 px-2">
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => onAnalytics(n)}
                                className="h-8 w-8 text-zinc-400 hover:text-white hover:bg-zinc-800 border border-transparent hover:border-zinc-500 rounded-none transition-all"
                                title="Real-time Analytics"
                            >
                                <ChartLine className="w-4 h-4" />
                            </Button>
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => onEdit(n)}
                                className="h-8 w-8 text-zinc-400 hover:text-white hover:bg-zinc-800 border border-transparent hover:border-zinc-500 rounded-none transition-all"
                                title="FreeRADIUS Config"
                            >
                                <Server className="w-4 h-4" />
                            </Button>
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => onDelete(n)}
                                className="h-8 w-8 text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 border border-transparent hover:border-rose-500/50 rounded-none transition-all"
                                title="Decommission Node"
                            >
                                <Trash className="w-4 h-4" />
                            </Button>
                        </div>
                    )}
                    enableRowSelection
                    onSelectionChange={onSelectionChange}
                    enableSearch
                    searchPlaceholder="Search Infrastructure Registry..."
                    density="compact"
                />
            </div>
        </div>
    );
}
