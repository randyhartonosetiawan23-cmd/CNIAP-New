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
    onToggleEnable,
    onAnalytics,
    loading,
    onRefresh,
    selectedNas: _selectedNas = [],
    onSelectionChange = () => { }
}: NasTableProps): React.ReactElement {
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
                <div className="flex items-center gap-4 group/identity min-w-[220px] py-2.5">
                    <div className="w-11 h-11 rounded-none bg-surface-2 border border-border-strong flex items-center justify-center transition-all duration-300 group-hover/identity:border-primary/40 shrink-0 shadow-none">
                        {React.isValidElement(VENDOR_ICONS[n.type]) 
                            ? React.cloneElement(VENDOR_ICONS[n.type] as React.ReactElement<{ className?: string }>, { className: "w-5 h-5 text-foreground-secondary" }) 
                            : VENDOR_ICONS.other}
                    </div>
                    <div className="flex flex-col gap-1.5 overflow-hidden">
                        <div className="flex items-center gap-2">
                            <span className={cn(
                                "text-[13.5px] font-bold uppercase tracking-wide transition-colors leading-none truncate",
                                n.is_enabled !== false ? "text-foreground group-hover/identity:text-primary" : "text-destructive"
                            )}>
                                {n.shortname || n.nasname}
                            </span>
                            {n.description && (
                                <InfoCircle className="w-3.5 h-3.5 text-foreground-muted hover:text-foreground transition-colors cursor-help shrink-0" title={n.description} />
                            )}
                        </div>
                        <div className="flex items-center gap-2 text-foreground-muted">
                            <span className="text-[10px] font-mono tracking-widest text-foreground-secondary font-bold tabular-nums">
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
                    <div className="px-3 py-1.5 rounded-none bg-surface-2 text-[10px] font-bold uppercase tracking-[0.2em] text-foreground-secondary transition-colors group-hover:text-foreground">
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
                    <div className="flex flex-col gap-2.5 min-w-[160px] border-l border-border pl-6 group/health">
                        <div className="flex items-center gap-2">
                            <div className={cn("h-1.5 w-1.5 rounded-full", isOnline ? "bg-success" : "bg-destructive")} />
                            <span className={cn(
                                "text-[10px] font-bold uppercase tracking-[0.1em] leading-none",
                                isOnline ? "text-success" : "text-destructive"
                            )}>
                                {isOnline ? 'Operational' : 'Critical Fault'}
                            </span>
                        </div>
                        {isOnline && health.latency_ms !== null && (
                            <div className="flex items-center gap-2 px-0.5">
                                <span className={cn(
                                    "text-[10px] font-mono font-bold uppercase tracking-widest tabular-nums leading-none",
                                    health.latency_ms > 100 ? "text-warning" : "text-foreground-secondary"
                                )}>
                                    {health.latency_ms < 1
                                        ? `${health.latency_ms.toFixed(2)}ms`
                                        : `${health.latency_ms.toFixed(0)}ms`}
                                    <span className="text-[8px] opacity-40 ml-1.5 font-bold tracking-[0.2em]">RTT</span>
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
                    <div className="flex flex-col gap-4 min-w-[160px] border-l border-border pl-6">
                        <div className="flex flex-col gap-1.5">
                            <div className="flex items-center justify-between">
                                <span className="text-[8px] font-bold text-foreground-muted uppercase tracking-widest leading-none">CPU Load</span>
                                <span className="text-[10px] font-mono font-bold text-foreground-secondary tabular-nums leading-none">
                                    {Math.round(cpu)}%
                                </span>
                            </div>
                            <div className="w-full h-1 bg-surface-2 rounded-none overflow-hidden">
                                <div className={cn("h-full transition-all duration-700", cpu > 80 ? "bg-destructive" : "bg-foreground-secondary")} style={{ width: `${cpu}%` }} />
                            </div>
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <div className="flex items-center justify-between">
                                <span className="text-[8px] font-bold text-foreground-muted uppercase tracking-widest leading-none">Memory</span>
                                <span className="text-[10px] font-mono font-bold text-foreground-secondary tabular-nums leading-none">
                                    {Math.round(ram)}%
                                </span>
                            </div>
                            <div className="w-full h-1 bg-surface-2 rounded-none overflow-hidden">
                                <div className={cn("h-full transition-all duration-700", ram > 90 ? "bg-destructive" : "bg-foreground-secondary")} style={{ width: `${ram}%` }} />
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
                    <div className="flex flex-col gap-3 min-w-[180px] pl-6 border-l border-border">
                        <div className="flex items-center gap-3">
                            <Globe size={13} className="text-foreground-muted" />
                            <span className="text-[11px] font-bold text-foreground uppercase tracking-[0.1em] leading-none">
                                {site ? site.name : 'Core Infrastructure'}
                            </span>
                        </div>

                        {(n.rack_id || n.room_id) ? (
                            <div className="flex items-center gap-3 text-foreground-muted">
                                <BoxModel size={12} className="opacity-50" />
                                <div className="flex flex-col gap-1">
                                    {n.rack_id && (
                                        <span className="text-[9px] font-bold uppercase tracking-widest leading-none">
                                            Rack {n.rack_id} {n.rack_position ? `[Pos ${n.rack_position}U]` : ''}
                                        </span>
                                    )}
                                </div>
                            </div>
                        ) : (
                            <span className="text-[9px] font-bold uppercase tracking-widest text-foreground-muted/40 ml-6">
                                Unassigned Rack
                            </span>
                        )}
                    </div>
                );
            }
        }
    ];

    return (
        <div className="rounded-none bg-surface-1 overflow-hidden">
            <div className="p-8">
                <DataTable<NasRow>
                    title={(
                        <div className="flex flex-col gap-6 mb-4">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-6">
                                    <div className="p-3.5 rounded-none bg-surface-2 flex items-center justify-center">
                                        <ShieldCheck className="w-6 h-6 text-foreground-muted" />
                                    </div>
                                    <div className="flex flex-col gap-1.5">
                                        <h2 className="text-lg font-bold tracking-wider uppercase text-foreground leading-none">
                                            Asset Registry
                                        </h2>
                                        <div className="flex items-center gap-4">
                                            <div className="flex items-center gap-2">
                                                <div className="h-1.5 w-1.5 rounded-none bg-success" />
                                                <span className="text-[10px] text-success tracking-widest font-bold uppercase">
                                                    {operationalCount} / {data.length} Nodes Operational
                                                </span>
                                            </div>
                                            <div className="w-px h-3 bg-border-strong" />
                                            <span className="text-[9px] text-foreground-muted tracking-widest font-semibold uppercase">
                                                Synchronized with Core Management Plane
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
