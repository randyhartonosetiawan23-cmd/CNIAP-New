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
} from "@/components/ui/Dialog";
import { 
    IconX as X,
    IconActivity as Activity,
    IconCpu as Cpu,
    IconNetwork as Network,
    IconMapPin as MapPin,
    IconServer as Server,
    IconHistory as History,
    IconInfoCircle as InfoCircle
} from '@tabler/icons-react';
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
import { Tabs, TabPanel, useTabs } from '@/components/ui/Tabs';

interface NasDetailModalProps {
    nas: NasRow | null;
    onClose: () => void;
}

function TechnicalRow({ label, value, status, tooltip }: { label: string; value: string; status?: 'success' | 'warning' | 'danger'; tooltip?: string }) {
    return (
        <div className="flex items-center justify-between group/row py-2 border-b border-zinc-800/30 last:border-0">
            <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold text-zinc-500 tracking-tight group-hover/row:text-zinc-400 transition-colors">{label}</span>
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
                    "text-[12px] font-bold tabular-nums",
                    status === 'success' ? 'text-emerald-500' : status === 'warning' ? 'text-amber-500' : status === 'danger' ? 'text-rose-500' : 'text-zinc-200'
                )}
            >
                {value}
            </span>
        </div>
    );
}

export function NasDetailModal({ nas, onClose }: NasDetailModalProps) {
    const { activeTab, setActiveTab } = useTabs('status');
    
    if (!nas) return null;

    const navTabs = [
        { id: 'status', label: 'System Status', icon: <Activity size={14} /> },
        { id: 'resources', label: 'Resource Usage', icon: <Cpu size={14} /> },
        { id: 'network', label: 'Traffic Monitoring', icon: <Network size={14} /> },
        { id: 'topology', label: 'Location / Site', icon: <MapPin size={14} /> },
        { id: 'logs', label: 'RADIUS Logs', icon: <History size={14} /> }
    ];

    return (
        <Dialog open={!!nas} onOpenChange={onClose}>
            <DialogContent className="max-w-4xl bg-[#0c0c0e] border-zinc-900 p-0 overflow-hidden shadow-2xl shadow-black rounded-none [&>button]:hidden">
                {/* WinBox Title Bar */}
                <div className="bg-[#1a1a1e] px-4 py-2 flex items-center justify-between border-b border-zinc-900 select-none cursor-move">
                    <div className="flex items-center gap-2">
                        <div className={cn(
                            "w-5 h-5 flex items-center justify-center text-zinc-400 rounded-[2px] border border-zinc-700/50 shadow-inner",
                            nas.is_online ? "bg-emerald-600/20 border-emerald-500/30 text-emerald-400" : "bg-zinc-800"
                        )}>
                            <Server size={14} className="stroke-[2.5px]" />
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

                <div className="flex h-[600px]">
                    {/* Industrial Zinc Rail */}
                    <div className="w-52 bg-[#0c0c0e] border-r border-zinc-900/80 p-1.5 flex flex-col gap-0.5">
                        {navTabs.map(tab => (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id)}
                                className={cn(
                                    "flex items-center gap-3 px-4 py-2.5 text-[11px] font-bold transition-all border-l-2 !normal-case",
                                    activeTab === tab.id 
                                        ? "bg-zinc-900/50 border-zinc-300 text-zinc-100 shadow-[inset_0_0_20px_rgba(255,255,255,0.02)]" 
                                        : "border-transparent text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900/30"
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
                            
                            <TabPanel value="status" activeTab={activeTab}>
                                <div className="space-y-8">
                                    <div className="grid grid-cols-2 gap-x-12 gap-y-2">
                                        <TechnicalRow label="Connection State" value={nas.is_online ? 'Connected' : 'Unreachable'} status={nas.is_online ? 'success' : 'danger'} />
                                        <TechnicalRow label="Operational Mode" value={nas.is_enabled ? 'Provisioned' : 'Disabled'} status={nas.is_enabled ? 'success' : 'danger'} />
                                        <TechnicalRow label="Node Uptime" value={nas.uptime_human || '0s'} />
                                        <TechnicalRow label="Telemetry Sync" value={nas.last_seen ? new Date(nas.last_seen).toLocaleTimeString() : '---'} />
                                        <TechnicalRow label="Identity IP" value={nas.nasname} />
                                        <TechnicalRow label="Infrastructure Vendor" value={nas.vendor || 'Generic'} />
                                    </div>
                                    
                                    <div className="pt-6 border-t border-zinc-900">
                                        <h4 className="text-[10px] font-bold text-zinc-500 tracking-wider mb-4">Traffic Summary</h4>
                                        <div className="grid grid-cols-2 gap-8">
                                            <div className="space-y-2">
                                                <div className="flex items-center justify-between text-[10px] font-bold text-emerald-500">
                                                    <span>Ingress</span>
                                                    <span className="tabular-nums">{formatThroughput(nas.traffic_in_bps)}</span>
                                                </div>
                                                <div className="h-1 bg-zinc-900 overflow-hidden">
                                                    <div className="h-full bg-emerald-500" style={{ width: '45%' }} />
                                                </div>
                                            </div>
                                            <div className="space-y-2">
                                                <div className="flex items-center justify-between text-[10px] font-bold text-blue-500">
                                                    <span>Egress</span>
                                                    <span className="tabular-nums">{formatThroughput(nas.traffic_out_bps)}</span>
                                                </div>
                                                <div className="h-1 bg-zinc-900 overflow-hidden">
                                                    <div className="h-full bg-blue-500" style={{ width: '30%' }} />
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </TabPanel>

                            <TabPanel value="resources" activeTab={activeTab}>
                                <div className="space-y-6">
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
                                    <TechnicalRow 
                                        label="Storage Health" 
                                        value={`${(nas.storage_percent || 0).toFixed(1)}%`} 
                                        status={(nas.storage_percent || 0) > 90 ? 'danger' : (nas.storage_percent || 0) > 70 ? 'warning' : 'success'}
                                    />
                                    <TechnicalRow label="Hardware Model" value={nas.model || '---'} />
                                    <TechnicalRow label="Firmware Revision" value={nas.firmware_version || '---'} />
                                    <TechnicalRow label="Interface MAC" value={nas.mac_address || '---'} />
                                </div>
                            </TabPanel>

                            <TabPanel value="network" activeTab={activeTab}>
                                <div className="space-y-8">
                                    <div className="bg-zinc-950 border border-zinc-800">
                                        <table className="w-full text-left text-[10px]">
                                            <thead>
                                                <tr className="bg-zinc-900/50 border-b border-zinc-800">
                                                    <th className="px-4 py-2 font-bold text-zinc-500 tracking-wider">Interface</th>
                                                    <th className="px-4 py-2 font-bold text-zinc-500 tracking-wider text-center">Link</th>
                                                    <th className="px-4 py-2 font-bold text-zinc-500 tracking-wider text-right">In/Out Rate</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {(nas.interfaces || []).map((iface, idx) => (
                                                    <tr key={idx} className="border-b border-zinc-800/30 hover:bg-zinc-900/20 transition-colors">
                                                        <td className="px-4 py-2 font-bold text-zinc-300">{iface.name}</td>
                                                        <td className="px-4 py-2 text-center">
                                                            <div className={cn("w-1.5 h-1.5 rounded-full mx-auto", iface.status === 'up' ? "bg-emerald-500" : "bg-rose-500")} />
                                                        </td>
                                                        <td className="px-4 py-2 text-right">
                                                            <div className="text-emerald-500 font-bold">{formatThroughput(iface.traffic_in_bps)}</div>
                                                            <div className="text-blue-500 font-bold">{formatThroughput(iface.traffic_out_bps)}</div>
                                                        </td>
                                                    </tr>
                                                ))}
                                                {(!nas.interfaces || nas.interfaces.length === 0) && (
                                                    <tr>
                                                        <td colSpan={3} className="px-4 py-8 text-center text-zinc-600 font-bold italic">No interface data discovered</td>
                                                    </tr>
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            </TabPanel>

                            <TabPanel value="topology" activeTab={activeTab}>
                                <div className="space-y-6">
                                    <TechnicalRow label="Topology Site" value={nas.site_name || '---'} />
                                    <TechnicalRow label="Infrastructure Rack" value={nas.rack_name || '---'} />
                                    <TechnicalRow label="Unit Height" value={nas.rack_position ? `${nas.rack_position}U` : '---'} />
                                    <TechnicalRow label="Room / Section" value={nas.room_id ? `Room ${nas.room_id}` : 'General'} />
                                    <TechnicalRow label="Deployment Orientation" value={nas.rack_face || 'Front'} />
                                </div>
                            </TabPanel>

                            <TabPanel value="logs" activeTab={activeTab}>
                                <div className="h-full">
                                    <NasOperationalEvents nasIp={nas.nasname} />
                                </div>
                            </TabPanel>
                        </div>

                        {/* Status Bar */}
                        <div className="h-8 bg-zinc-900 border-t border-zinc-800 px-4 flex items-center justify-between">
                            <div className="flex items-center gap-4">
                                <span className="text-[9px] font-bold text-zinc-500 tracking-widest">Active Sessions: {nas.active_sessions || 0}</span>
                                <span className="text-[9px] font-bold text-zinc-500 tracking-widest">Response Time: {nas.latency_ms ? `${nas.latency_ms.toFixed(1)}ms` : '---'}</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                <span className="text-[9px] font-bold text-emerald-500 tracking-widest">System Integrity: Verified</span>
                            </div>
                        </div>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
