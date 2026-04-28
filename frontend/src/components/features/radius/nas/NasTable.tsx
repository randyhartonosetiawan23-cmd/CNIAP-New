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
    IconChartLine as ChartLine
} from '@tabler/icons-react';
import { cn } from '@/lib/utils';
import type { NasRow, NasHealthResult } from '../nas-inventory.types';

const VENDOR_ICONS: Record<string, React.ReactNode> = {
    mikrotik: <Router className="w-4 h-4 text-orange-400/60" />,
    cisco: <Server className="w-4 h-4 text-blue-400/60" />,
    ubiquiti: <Radio className="w-4 h-4 text-cyan-400/60" />,
    other: <Router className="w-4 h-4 text-slate-400/60" />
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
                    <div className="w-11 h-11 rounded-2xl bg-white/[0.02] border border-white/[0.05] flex items-center justify-center group-hover/identity:border-primary/30 transition-all duration-500">
                        {VENDOR_ICONS[n.type] || VENDOR_ICONS.other}
                    </div>
                    <div className="flex flex-col">
                        <span className="text-sm font-bold text-foreground uppercase tracking-tight group-hover/identity:text-primary transition-colors">
                            {n.shortname || n.nasname}
                        </span>
                        <div className="flex items-center gap-1.5 opacity-40">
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
                <Badge variant="outline" className="bg-white/[0.02] border-white/5 text-[9px] font-bold uppercase tracking-wide text-muted-foreground px-2.5 py-1">
                    {n.type}
                </Badge>
            )
        },
        {
            header: 'Health State',
            cell: (n) => {
                const health = healthMap[n.id];
                if (!n.is_monitored) return <span className="text-[9px] font-bold text-muted-foreground/30 uppercase tracking-wider">Unmanaged</span>;
                
                if (!health) return (
                    <div className="flex items-center gap-2 opacity-30 animate-pulse">
                        <Activity className="w-3.5 h-3.5" />
                        <span className="text-[9px] font-bold uppercase tracking-wide">Polling...</span>
                    </div>
                );

                const isOnline = health.status === 'online';
                return (
                    <div className="flex items-center gap-3">
                        <div className="relative flex h-2 w-2">
                            {isOnline && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>}
                            <span className={cn("relative inline-flex rounded-full h-2 w-2 shadow-[0_0_8px_rgba(0,0,0,0.5)]", isOnline ? "bg-emerald-500 shadow-emerald-500/50" : "bg-rose-500 shadow-rose-500/50")}></span>
                        </div>
                        <div className="flex flex-col">
                            <span className={cn("text-[9px] font-bold uppercase tracking-wide", isOnline ? "text-emerald-400" : "text-rose-400")}>
                                {isOnline ? 'Operational' : 'Disconnected'}
                            </span>
                            {isOnline && health.latency_ms !== null && (
                                <span className="text-[8px] text-muted-foreground/40 font-bold uppercase tracking-wider">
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
                            <Activity className="w-3 h-3 text-primary/60" />
                            <span className="text-[10px] font-bold text-foreground uppercase tracking-tight">
                                {traffic.toFixed(1)} <span className="text-muted-foreground/60">Mbps</span>
                            </span>
                        </div>
                        <div className="flex items-center gap-2">
                            <Radio className="w-3 h-3 text-indigo-400/60" />
                            <span className="text-[10px] font-bold text-foreground uppercase tracking-tight">
                                {sessions} <span className="text-muted-foreground/60">Sessions</span>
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
                    <div className="flex flex-col gap-1.5">
                        <div className="flex items-center gap-2">
                            <div className="w-12 h-1 bg-white/5 rounded-full overflow-hidden">
                                <div className="h-full bg-primary" style={{ width: `${cpu}%` }} />
                            </div>
                            <span className="text-[8px] font-bold text-muted-foreground uppercase tracking-wider">
                                CPU {Math.round(cpu)}%
                            </span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-12 h-1 bg-white/5 rounded-full overflow-hidden">
                                <div className="h-full bg-indigo-500" style={{ width: `${ram}%` }} />
                            </div>
                            <span className="text-[8px] font-bold text-muted-foreground uppercase tracking-wider">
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
                        <span className="text-[10px] font-bold text-foreground/80 uppercase tracking-wider">
                            {site ? site.name : 'Core Infra'}
                        </span>
                        <div className="flex items-center gap-1.5 opacity-30 mt-0.5">
                            <Globe size={10} />
                            <span className="text-[8px] font-bold uppercase tracking-wide">
                                {site?.code || 'DC-01'}
                            </span>
                        </div>
                    </div>
                );
            }
        }
    ];

    return (
        <Card className="p-0 overflow-hidden border border-white/[0.03] bg-surface-0/40 backdrop-blur-3xl shadow-2xl rounded-2xl ring-1 ring-white/5">
            <div className="p-6">
                <DataTable<NasRow>
                    title={(
                        <div className="flex items-center gap-4">
                            <div className="p-2.5 rounded-xl bg-primary/10 border border-primary/20 shadow-glow-sm shadow-primary/5">
                                <ShieldCheck className="w-5 h-5 text-primary drop-shadow-glow-primary" />
                            </div>
                            <div className="flex flex-col">
                                <span className="text-lg font-bold tracking-tight uppercase text-foreground">Infrastructure Registry</span>
                                <div className="flex items-center gap-2 mt-0.5">
                                    <div className="h-1 w-1 rounded-full bg-emerald-500 shadow-glow-sm shadow-emerald-500/50" />
                                    <span className="text-[9px] text-white/30 tracking-[0.15em] font-bold uppercase">{data.length} Validated Nodes</span>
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
                                className="h-8 w-8 text-primary hover:bg-primary/10 rounded-lg transition-colors"
                                title="Analytics"
                            >
                                <ChartLine className="w-4 h-4" />
                            </Button>
                            <Button 
                                variant="ghost" 
                                size="icon" 
                                onClick={() => onEdit(n)} 
                                className="h-8 w-8 text-slate-400 hover:text-white hover:bg-white/5 rounded-lg transition-colors"
                                title="Edit"
                            >
                                <Server className="w-4 h-4" />
                            </Button>
                            <Button 
                                variant="ghost" 
                                size="icon" 
                                onClick={() => onDelete(n)} 
                                className="h-8 w-8 text-rose-500/50 hover:text-rose-500 hover:bg-rose-500/10 rounded-lg transition-colors"
                                title="Delete"
                            >
                                <Activity className="w-4 h-4" />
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
