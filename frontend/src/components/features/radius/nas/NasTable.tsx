// [2026-05-01] Antigravity
// CHANGE  : Professionalized NasTable by improving WCAG contrast and typography
// REASON  : Meet Enterprise Grade standards and accessibility compliance
// IMPACT  : NasTable readability and UX
// REF     : UI-UX-PROFESSIONALIZATION

"use client";

import React from 'react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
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
    IconInfoCircle as InfoCircle
} from '@tabler/icons-react';
import { cn } from '@/lib/utils';
import type { NasRow, NasHealthResult } from '../nas-inventory.types';

const VENDOR_ICONS: Record<string, React.ReactNode> = {
    mikrotik: <Router className="w-4 h-4 text-zinc-400" />,
    cisco: <Server className="w-4 h-4 text-zinc-400" />,
    ubiquiti: <Radio className="w-4 h-4 text-zinc-400" />,
    other: <Router className="w-4 h-4 text-zinc-400" />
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
    onSelectionChange = () => {}
}: NasTableProps) {
    const columns: Column<NasRow>[] = [
        { 
            header: 'Identity', 
            sortable: true,
            accessorKey: 'shortname',
            cell: (n) => (
                <div className="flex items-center gap-3 group/identity">
                    <div className="w-11 h-11 rounded-xl bg-zinc-800 border border-zinc-700 flex items-center justify-center transition-all duration-300">
                        {VENDOR_ICONS[n.type] || VENDOR_ICONS.other}
                    </div>
                    <div className="flex flex-col">
                        <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-zinc-100 uppercase tracking-tight group-hover/identity:text-primary transition-colors">
                                {n.shortname || n.nasname}
                            </span>
                            {n.description && (
                                <InfoCircle className="w-3.5 h-3.5 text-zinc-600 hover:text-zinc-300 transition-colors cursor-help" title={n.description} />
                            )}
                        </div>
                        <div className="flex items-center gap-1.5 text-zinc-500">
                            <Fingerprint className="w-3 h-3" />
                            <span className="text-[10px] font-mono tracking-widest uppercase">
                                {n.nasname}
                            </span>
                        </div>
                    </div>
                </div>
            )
        },
        { 
            header: 'Architecture', 
            accessorKey: 'type', 
            sortable: true,
            cell: (n) => (
                <div className="flex flex-col gap-1">
                    <Badge variant="outline" className="bg-zinc-800 border-zinc-700 text-[10px] font-bold uppercase tracking-widest text-zinc-400 px-2.5 py-1">
                        {n.type}
                    </Badge>
                </div>
            )
        },
        {
            header: 'Access Control',
            cell: (n) => (
                <div className="flex flex-col gap-1.5">
                    <div className="flex items-center gap-2">
                        <Network className="w-3.5 h-3.5 text-zinc-600" />
                        <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-tight">
                            PORT <span className="text-zinc-300">{n.ports || 1812}</span>
                        </span>
                    </div>
                    <div className="flex items-center gap-2">
                        <Database className="w-3.5 h-3.5 text-zinc-600" />
                        <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-tight">
                            SNMP <span className="text-zinc-300">{n.snmp_version || 'v2c'}</span>
                        </span>
                    </div>
                </div>
            )
        },
        {
            header: 'Health State',
            cell: (n) => {
                const health = healthMap[n.id];
                if (!n.is_monitored) return <span className="text-[10px] font-bold text-zinc-700 uppercase tracking-widest">Unmanaged</span>;
                
                if (!health) return (
                    <div className="flex items-center gap-2 text-zinc-700 animate-pulse">
                        <Activity className="w-4 h-4" />
                        <span className="text-[10px] font-bold uppercase tracking-widest">Polling...</span>
                    </div>
                );

                const isOnline = health.status === 'online';
                return (
                    <div className="flex items-center gap-3">
                        <div className="relative flex h-2 w-2">
                            {isOnline && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400/40 opacity-75"></span>}
                            <span className={cn("relative inline-flex rounded-full h-2 w-2", isOnline ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.4)]" : "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.4)]")}></span>
                        </div>
                        <div className="flex flex-col">
                            <span className={cn("text-[10px] font-bold uppercase tracking-widest", isOnline ? "text-emerald-500" : "text-rose-500")}>
                                {isOnline ? 'Operational' : 'Disconnected'}
                            </span>
                            {isOnline && health.latency_ms !== null && (
                                <span className="text-[10px] text-zinc-600 font-bold uppercase tracking-widest mt-0.5">
                                    {health.latency_ms.toFixed(0)}ms latency
                                </span>
                            )}
                        </div>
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
                    <div className="flex flex-col gap-1.5">
                        <div className="flex items-center gap-2">
                            <Activity className="w-3.5 h-3.5 text-zinc-600" />
                            <span className="text-[10px] font-bold text-zinc-100 uppercase tracking-tight">
                                {traffic.toFixed(1)} <span className="text-zinc-500 ml-1">Mbps</span>
                            </span>
                        </div>
                        <div className="flex items-center gap-2">
                            <Radio className="w-3.5 h-3.5 text-zinc-600" />
                            <span className="text-[10px] font-bold text-zinc-100 uppercase tracking-tight">
                                {sessions} <span className="text-zinc-500 ml-1">Sessions</span>
                            </span>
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
                    <div className="flex flex-col gap-2">
                        <div className="flex items-center gap-2">
                            <div className="w-16 h-1.5 bg-zinc-800 rounded-full overflow-hidden border border-zinc-700/50">
                                <div className="h-full bg-zinc-400" style={{ width: `${cpu}%` }} />
                            </div>
                            <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest w-12">
                                CPU {Math.round(cpu)}%
                            </span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-16 h-1.5 bg-zinc-800 rounded-full overflow-hidden border border-zinc-700/50">
                                <div className="h-full bg-zinc-600" style={{ width: `${ram}%` }} />
                            </div>
                            <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest w-12">
                                RAM {Math.round(ram)}%
                            </span>
                        </div>
                    </div>
                );
            }
        },
        {
            header: 'Zone',
            accessorKey: 'site_id',
            cell: (n) => {
                const site = sites.find(s => s.id === n.site_id);
                return (
                    <div className="flex flex-col">
                        <span className="text-[10px] font-bold text-zinc-300 uppercase tracking-widest">
                            {site ? site.name : 'Core Infra'}
                        </span>
                        <div className="flex items-center gap-1.5 text-zinc-600 mt-1">
                            <Globe size={12} />
                            <span className="text-[10px] font-bold uppercase tracking-widest">
                                {site?.code || 'DC-01'}
                            </span>
                        </div>
                    </div>
                );
            }
        }
    ];

    return (
        <Card className="p-0 overflow-hidden border border-zinc-800 bg-zinc-900/40 backdrop-blur-sm shadow-sm rounded-xl">
            <div className="p-6">
                <DataTable<NasRow>
                    title={(
                        <div className="flex items-center gap-4">
                            <div className="p-2.5 rounded-xl bg-zinc-800 border border-zinc-700 shadow-sm">
                                <ShieldCheck className="w-5 h-5 text-zinc-100" />
                            </div>
                            <div className="flex flex-col">
                                <span className="text-lg font-bold tracking-tight uppercase text-zinc-100">Infrastructure Registry</span>
                                <div className="flex items-center gap-2 mt-1">
                                    <div className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                    <span className="text-[10px] text-zinc-500 tracking-widest font-bold uppercase">{data.length} Validated Nodes</span>
                                </div>
                            </div>
                        </div>
                    )}
                    data={data}
                    columns={columns}
                    loading={loading}
                    onRefresh={onRefresh}
                    actions={(n: NasRow) => (
                        <div className="flex items-center gap-1">
                            <Button 
                                variant="ghost" 
                                size="icon" 
                                onClick={() => onAnalytics(n)} 
                                className="h-8 w-8 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 rounded-lg transition-colors"
                                title="Analytics"
                            >
                                <ChartLine className="w-4 h-4" />
                            </Button>
                            <Button 
                                variant="ghost" 
                                size="icon" 
                                onClick={() => onEdit(n)} 
                                className="h-8 w-8 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 rounded-lg transition-colors"
                                title="Edit"
                            >
                                <Server className="w-4 h-4" />
                            </Button>
                            <Button 
                                variant="ghost" 
                                size="icon" 
                                onClick={() => onDelete(n)} 
                                className="h-8 w-8 text-zinc-500 hover:text-rose-500 hover:bg-rose-500/10 rounded-lg transition-colors"
                                title="Decommission"
                            >
                                <Trash className="w-4 h-4" />
                            </Button>
                        </div>
                    )}
                    enableRowSelection
                    onSelectionChange={onSelectionChange}
                    enableSearch
                    searchPlaceholder="Filter infrastructure..."
                    density="compact"
                />
            </div>
        </Card>
    );
}


