// [2026-05-10] Antigravity
// CHANGE  : Redesigned Node Diagnostics into a centered 'WinBox-style' Modal
// REASON  : User feedback: Sidebar was restrictive; Centered WinBox layout improves density and readability
// IMPACT  : NAS Operational Diagnostics; enhanced NOC visibility
// REF     : WINBOX-UX-REDESIGN, NOC-OPERATIONAL-STABILIZATION

"use client";

import React from 'react';
import { cn } from '@/lib/utils';
import {
    Dialog,
    DialogContent,
    DialogClose,
    DialogTitle,
} from "@/components/ui/Dialog";
import { 
    IconX as X,
    IconInfoCircle as InfoCircle,
    IconNetwork as Network,
    IconDatabase as Database,
    IconChartLine,
    IconClipboardList,
    IconWorld as World,
} from '@tabler/icons-react';
import { NasDnsForensics } from './NasDnsForensics';
import { type NasRow } from '../nas-inventory.types';
import { NasOperationalEvents } from './NasOperationalEvents';
import { 
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/Tooltip";
import { 
    formatThroughput, 
} from './nas-inventory.utils';
import { formatTime } from '@/lib/formatters';
import { TabPanel, useTabs } from '@/components/ui/Tabs';
import { useNasAnalytics, useCoAMetrics } from '@/hooks/useRadiusData';
import { TrafficTrendChart } from '@/components/widgets/analytics/TrafficTrendChart';

interface NasDetailModalProps {
    nas: NasRow | null;
    onClose: () => void;
}

function TechnicalRow({ label, value, status, tooltip }: { label: string; value: string; status?: 'success' | 'warning' | 'danger'; tooltip?: string }) {
    return (
        <div className="flex items-start justify-between group/row py-3 border-b border-zinc-900/50 last:border-0 min-h-[48px]">
            <div className="flex items-center gap-1.5 mt-[2px]">
                <span className="text-[11px] font-bold text-zinc-500 tracking-tight group-hover/row:text-zinc-400 transition-colors !normal-case">{label}</span>
                {tooltip && (
                    <TooltipProvider delayDuration={100}>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <button type="button" className="text-zinc-600 hover:text-primary cursor-help">
                                    <InfoCircle className="w-2.5 h-2.5" />
                                </button>
                            </TooltipTrigger>
                            <TooltipContent side="top" className="bg-zinc-900 border-zinc-800 text-[9px] font-bold tracking-tight text-zinc-100 max-w-[200px]">
                                {tooltip}
                            </TooltipContent>
                        </Tooltip>
                    </TooltipProvider>
                )}
            </div>
            <span 
                className={cn(
                    "text-[11px] font-bold tabular-nums text-right max-w-[65%] leading-relaxed",
                    status === 'success' ? 'text-emerald-500' : status === 'warning' ? 'text-amber-500' : status === 'danger' ? 'text-rose-500' : 'text-zinc-200'
                )}
            >
                {value}
            </span>
        </div>
    );
}

export function NasDetailModal({ nas, onClose }: NasDetailModalProps) {
    const { activeTab, setActiveTab } = useTabs('overview');
    const { data: analytics } = useNasAnalytics(nas?.id && nas.id > 0 ? nas.id : 0);
    const { data: coaMetrics } = useCoAMetrics(24);
    
    if (!nas) return null;

    const navTabs = [
        { id: 'overview', label: 'Operational Overview', icon: <InfoCircle size={14} /> },
        { id: 'network', label: 'Interface Registry', icon: <Network size={14} /> },
        { id: 'intelligence', label: 'Network Analytics', icon: <IconChartLine size={14} /> },
        { id: 'dns', label: 'DNS Forensics', icon: <World size={14} /> },
        { id: 'inventory', label: 'Asset Inventory', icon: <Database size={14} /> },
        { id: 'logs', label: 'Operational Logs', icon: <IconClipboardList size={14} /> }
    ];

    return (
        <Dialog open={!!nas} onOpenChange={onClose}>
            <DialogContent className="max-w-4xl max-h-[90vh] bg-[#0c0c0e] border-zinc-900 p-0 overflow-hidden shadow-2xl shadow-black rounded-none [&>button]:hidden">
                <DialogTitle className="sr-only">NAS Details: {nas.shortname || nas.nasname}</DialogTitle>
                {/* WinBox Title Bar */}
                <div className="bg-[#1a1a1e] px-4 py-2 flex items-center justify-between border-b border-zinc-900 select-none">
                    <div className="flex items-center gap-2">
                        <div className={cn(
                            "w-5 h-5 flex items-center justify-center text-zinc-400 rounded-[2px] border border-zinc-700/50 shadow-inner",
                            nas.is_online ? "bg-emerald-600/20 border-emerald-500/30 text-emerald-400" : "bg-zinc-800"
                        )}>
                            <InfoCircle size={14} className="stroke-[2.5px]" />
                        </div>
                        <span className="text-[11px] font-bold text-zinc-300 tracking-tight !normal-case">
                            NAS Details: {nas.shortname || nas.nasname} {nas.is_online ? '(Connected)' : '(Offline)'}
                        </span>
                    </div>
                    <div className="flex items-center gap-1">
                        <DialogClose className="hover:bg-rose-500/20 p-1 transition-colors group">
                            <X size={14} className="text-zinc-400 group-hover:text-rose-500" />
                        </DialogClose>
                    </div>
                </div>

                <div className="flex h-[600px] max-h-[calc(90vh-40px)]">
                    {/* Industrial Zinc Rail */}
                    <div className="w-52 bg-[#0c0c0e] border-r border-zinc-900/80 p-1.5 flex flex-col gap-0.5">
                        {navTabs.map(tab => (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id)}
                                className={cn(
                                    "flex items-center gap-3 px-4 py-3 text-[11px] font-bold transition-all border-l-[3px] !normal-case active:scale-[0.98]",
                                    activeTab === tab.id 
                                        ? "bg-zinc-900/60 border-zinc-300 text-zinc-100 shadow-[inset_0_0_20px_rgba(255,255,255,0.02)]" 
                                        : "border-transparent text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900/20"
                                )}
                            >
                                <span className={cn("transition-colors", activeTab === tab.id ? "text-zinc-100" : "text-zinc-600")}>
                                    {React.cloneElement(tab.icon as React.ReactElement<{ size?: number; stroke?: number }>, { size: 14, stroke: 2.5 })}
                                </span>
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    {/* Content Section */}
                    <div className="flex-1 bg-zinc-950 flex flex-col overflow-hidden">
                        <div className="flex-1 overflow-y-auto p-8 custom-scrollbar">
                            
                            <TabPanel value="overview" activeTab={activeTab}>
                                <div className="space-y-8">
                                    <div className="grid grid-cols-2 gap-x-12 gap-y-2">
                                        <TechnicalRow label="Connection State" value={nas.is_online ? 'Connected' : 'Unreachable'} status={nas.is_online ? 'success' : 'danger'} />
                                        <TechnicalRow label="Operational Mode" value={nas.is_enabled ? 'Provisioned' : 'Disabled'} status={nas.is_enabled ? 'success' : 'danger'} />
                                        <TechnicalRow label="Node Uptime" value={nas.uptime_human || '0s'} />
                                        <TechnicalRow label="Telemetry Sync" value={nas.last_seen ? formatTime(nas.last_seen) : '---'} />
                                        <TechnicalRow label="Identity IP" value={nas.nasname} />
                                        <TechnicalRow label="Infrastructure Vendor" value={nas.vendor || 'Generic'} />
                                    </div>

                                    <div className="grid grid-cols-2 gap-x-12 gap-y-6 pt-6 border-t border-zinc-900">
                                        <TechnicalRow 
                                            label="CPU Usage" 
                                            value={`${(nas.cpu_percent || 0).toFixed(1)}%`} 
                                            status={(nas.cpu_percent || 0) > 80 ? 'danger' : (nas.cpu_percent || 0) > 50 ? 'warning' : 'success'} 
                                        />
                                        <TechnicalRow 
                                            label="Memory Commitment" 
                                            value={`${(nas.memory_percent || 0).toFixed(1)}%`} 
                                            status={(nas.memory_percent || 0) > 90 ? 'danger' : (nas.memory_percent || 0) > 70 ? 'warning' : 'success'}
                                        />
                                        <div className="space-y-3">
                                            <div className="flex items-center justify-between text-[11px] font-bold text-emerald-500 tracking-tight">
                                                <span>Ingress Throughput</span>
                                                <span className="tabular-nums">{formatThroughput(nas.traffic_in_bps)}</span>
                                            </div>
                                            <div className="h-2 bg-zinc-900/50 border border-zinc-900/50 overflow-hidden shadow-inner flex items-center">
                                                <div className="h-full bg-emerald-500/80 transition-all duration-1000 relative" style={{ width: `${Math.min(100, (nas.traffic_in_bps / 1000000000) * 100)}%` }}>
                                                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent animate-shimmer" />
                                                </div>
                                            </div>
                                        </div>
                                        <div className="space-y-3">
                                            <div className="flex items-center justify-between text-[11px] font-bold text-blue-500 tracking-tight">
                                                <span>Egress Throughput</span>
                                                <span className="tabular-nums">{formatThroughput(nas.traffic_out_bps)}</span>
                                            </div>
                                            <div className="h-2 bg-zinc-900/50 border border-zinc-900/50 overflow-hidden shadow-inner flex items-center">
                                                <div className="h-full bg-blue-500/80 transition-all duration-1000 relative" style={{ width: `${Math.min(100, (nas.traffic_out_bps / 1000000000) * 100)}%` }}>
                                                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent animate-shimmer" />
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-x-12 pt-4 border-t border-zinc-900">
                                        <TechnicalRow label="Active Sessions" value={String(nas.active_sessions || 0)} />
                                        <TechnicalRow label="Network Latency" value={nas.latency_ms ? `${nas.latency_ms.toFixed(1)}ms` : '---'} />
                                    </div>
                                </div>
                            </TabPanel>

                            <TabPanel value="network" activeTab={activeTab}>
                                <div className="space-y-8">
                                    <div className="space-y-4">
                                        <h4 className="text-[11px] font-bold text-zinc-600 tracking-tight border-b border-zinc-900 pb-2">Interface Connectivity</h4>
                                        <div className="bg-zinc-950 border border-zinc-900 shadow-inner">
                                            <table className="w-full text-left text-[11px]">
                                                <thead>
                                                    <tr className="bg-zinc-900/50 border-b border-zinc-800">
                                                        <th className="px-4 py-2.5 font-bold text-zinc-500">Interface Identifier</th>
                                                        <th className="px-4 py-2.5 font-bold text-zinc-500 text-center">Link State</th>
                                                        <th className="px-4 py-2.5 font-bold text-zinc-500 text-right">Throughput Rate</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {(nas.interfaces || []).map((iface, idx) => (
                                                        <tr key={idx} className="border-b border-zinc-900/30 hover:bg-zinc-900/20 transition-colors">
                                                            <td className="px-4 py-3 font-bold text-zinc-300">{iface.name}</td>
                                                            <td className="px-4 py-3 text-center">
                                                                <div className={cn("w-1.5 h-1.5 rounded-full mx-auto shadow-sm", iface.status === 'up' ? "bg-emerald-500 animate-heartbeat" : "bg-rose-500")} />
                                                            </td>
                                                            <td className="px-4 py-3 text-right tabular-nums">
                                                                <div className="text-emerald-500 font-bold">{formatThroughput(iface.traffic_in_bps)}</div>
                                                                <div className="text-blue-500 font-bold">{formatThroughput(iface.traffic_out_bps)}</div>
                                                            </td>
                                                        </tr>
                                                    ))}
                                                    {(!nas.interfaces || nas.interfaces.length === 0) && (
                                                        <tr>
                                                            <td colSpan={3} className="px-4 py-12 text-center text-zinc-600 font-bold italic">No physical interface telemetry discovered</td>
                                                        </tr>
                                                    )}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>

                                    <div className="space-y-4 pt-4">
                                        <h4 className="text-[11px] font-bold text-zinc-600 tracking-tight border-b border-zinc-900 pb-2">Operational Parameters</h4>
                                        <div className="grid grid-cols-2 gap-x-12">
                                            <TechnicalRow label="Network Aliases" value={nas.aliases && nas.aliases.length > 0 ? nas.aliases.join(', ') : '---'} />
                                            <TechnicalRow label="RADIUS Auth Port" value={String(nas.ports || 1812)} />
                                            <TechnicalRow label="SNMP Integration" value={String(nas.snmp_version || 'v2c')} />
                                            <TechnicalRow label="SNMP Telemetry Port" value={String(nas.snmp_port || 161)} />
                                        </div>
                                    </div>
                                </div>
                            </TabPanel>

                            <TabPanel value="intelligence" activeTab={activeTab}>
                                <div className="space-y-8">
                                    {/* Intelligence Header Row */}
                                    <div className="grid grid-cols-4 gap-4 p-4 bg-zinc-900/10 border border-zinc-900/80 shadow-[inset_0_0_20px_rgba(0,0,0,0.2)]">
                                        <div className="space-y-1">
                                            <span className="text-[9px] font-black text-zinc-500 tracking-tight block">Total Auth Sessions</span>
                                            <span className="text-sm font-black text-zinc-200 tabular-nums">{analytics?.total_sessions?.toLocaleString() || '---'}</span>
                                        </div>
                                        <div className="space-y-1">
                                            <span className="text-[9px] font-black text-zinc-500 tracking-tight block">Cumulative Identities</span>
                                            <span className="text-sm font-black text-zinc-200 tabular-nums">{analytics?.unique_users?.toLocaleString() || '---'}</span>
                                        </div>
                                        <div className="space-y-1">
                                            <span className="text-[9px] font-black text-zinc-500 tracking-tight block">Policy Enforcement Rate</span>
                                            <div className="flex items-center gap-2">
                                                <span className={cn(
                                                    "text-sm font-black tabular-nums",
                                                    (coaMetrics?.success_rate || 0) >= 95 ? "text-emerald-500" : 
                                                    (coaMetrics?.success_rate || 0) >= 70 ? "text-amber-500" : "text-rose-500"
                                                )}>
                                                    {coaMetrics ? `${coaMetrics.success_rate.toFixed(1)}%` : '---'}
                                                </span>
                                            </div>
                                        </div>
                                        <div className="space-y-1">
                                            <span className="text-[9px] font-black text-zinc-500 tracking-tight block">CoA Execution Latency</span>
                                            <span className="text-sm font-black text-zinc-300 tabular-nums">{coaMetrics ? `${coaMetrics.avg_latency_ms.toFixed(0)}ms` : '---'}</span>
                                        </div>
                                    </div>

                                    {/* Big Dashboard Section */}
                                    <div className="space-y-4">
                                        <div className="flex items-center justify-between pl-1">
                                            <h4 className="text-[10px] font-black text-zinc-500 tracking-tight opacity-80">Throughput & SLA Analytics</h4>
                                            <div className="flex items-center gap-2 px-2 py-0.5 bg-emerald-500/5 border border-emerald-500/10 rounded-sm">
                                                <div className="w-1 h-1 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.4)]" />
                                                <span className="text-[9px] font-black text-emerald-500/80 tracking-tight">Live telemetry</span>
                                            </div>
                                        </div>
                                        <div className="bg-zinc-900/10 border border-zinc-900/80 p-6 shadow-[inset_0_0_40px_rgba(0,0,0,0.3)] overflow-hidden relative group/chart">
                                            <TrafficTrendChart 
                                                nasIp={nas.nasname} 
                                                showControls={true} 
                                                height={280} 
                                            />
                                        </div>
                                    </div>
                                </div>
                            </TabPanel>

                            <TabPanel value="dns" activeTab={activeTab}>
                                <div className="h-full min-h-[400px]">
                                    <NasDnsForensics nasIp={nas.nasname} />
                                </div>
                            </TabPanel>

                            <TabPanel value="inventory" activeTab={activeTab}>
                                <div className="space-y-12">
                                    <div className="space-y-1">
                                        <h4 className="text-[10px] font-black text-zinc-500 tracking-tight opacity-80 pl-1">Location & Placement</h4>
                                        <div className="grid grid-cols-2 gap-x-12 border-t border-zinc-900/80 pt-1">
                                            <TechnicalRow label="Deployment Site" value={nas.site_name || 'Unassigned'} />
                                            <TechnicalRow label="Rack Location" value={nas.rack_name || 'Unassigned'} />
                                            <TechnicalRow label="Unit Height" value={nas.rack_position ? `${nas.rack_position}U` : '---'} />
                                            <TechnicalRow label="Room / Section" value={nas.room_id ? `Room ${nas.room_id}` : 'General'} />
                                        </div>
                                    </div>

                                    <div className="space-y-1">
                                        <h4 className="text-[10px] font-black text-zinc-500 tracking-tight opacity-80 pl-1">Hardware Identity</h4>
                                        <div className="grid grid-cols-2 gap-x-12 border-t border-zinc-900/80 pt-1">
                                            <TechnicalRow label="Hardware Model" value={nas.model || '---'} />
                                            <TechnicalRow label="Firmware Version" value={nas.firmware_version || '---'} />
                                            <TechnicalRow label="Interface MAC" value={nas.mac_address || '---'} />
                                            <TechnicalRow label="Storage Health" value={`${(nas.storage_percent || 0).toFixed(1)}%`} status={(nas.storage_percent || 0) > 90 ? 'danger' : 'success'} />
                                        </div>
                                    </div>

                                    <div className="space-y-4">
                                        <h4 className="text-[10px] font-black text-zinc-500 tracking-tight opacity-80 pl-1">Administrative Notes</h4>
                                        <div className="bg-zinc-900/20 border border-zinc-900/80 p-6 shadow-[inset_0_0_30px_rgba(0,0,0,0.2)]">
                                            <p className="text-[11px] text-zinc-500 leading-relaxed italic font-medium">
                                                {nas.comment || 'No operational notes documented for this infrastructure node.'}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            </TabPanel>

                            <TabPanel value="logs" activeTab={activeTab}>
                                <div className="h-full min-h-[400px]">
                                    {/* TODO: Add skeleton loader when NasOperationalEvents exposes a loading prop */}
                                    <NasOperationalEvents nasIp={nas.nasname} />
                                </div>
                            </TabPanel>
                        </div>

                        {/* Status Bar */}
                        <div className="h-8 bg-[#0c0c0e] border-t border-zinc-900 flex items-center justify-between px-6">
                            <div className="flex items-center gap-4">
                                <span className="text-[10px] font-bold text-zinc-500 tracking-tight">Active Sessions: <span className="text-zinc-300 font-black">{nas.active_sessions || 0}</span></span>
                                <span className="text-zinc-800 font-light opacity-50">|</span>
                                <span className="text-[10px] font-bold text-zinc-500 tracking-tight">Response Time: <span className="text-zinc-300 font-black">{nas.latency_ms ? `${nas.latency_ms.toFixed(1)}ms` : '---'}</span></span>
                            </div>
                            <div className="flex items-center gap-2">
                                <div className={cn("w-1.5 h-1.5 rounded-full", nas.is_online ? "bg-emerald-500 animate-heartbeat shadow-[0_0_8px_rgba(16,185,129,0.3)]" : "bg-zinc-600")} />
                                <span className={cn("text-[10px] font-black tracking-tight opacity-90", nas.is_online ? "text-emerald-500" : "text-zinc-500")}>
                                    Registry state: {nas.is_online ? "Synchronized" : "Offline"}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
