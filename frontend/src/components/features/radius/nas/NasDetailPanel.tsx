// [2026-05-09] Antigravity
// CHANGE  : Created NasDetailPanel (UniFi-inspired operational side panel)
// REASON  : Implement deep observability for specific NAS nodes with high-density technical data
// IMPACT  : NAS operational diagnostics UX
// REF     : NOC-OPERATIONAL-REDSIGN

"use client";

import React from 'react';
import { cn } from '@/lib/utils';
import { 
    IconX as X,
    IconActivity as Activity,
    IconCpu as Cpu,
    IconDatabase as Database,
    IconNetwork as Network,
    IconUsers as Users,
    IconMapPin as MapPin,
    IconGlobe as Globe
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
    deriveHealthBucket, 
    formatLatency, 
    formatThroughput, 
    formatActiveSessions 
} from './nas-inventory.utils';
import { IconInfoCircle as InfoCircle } from '@tabler/icons-react';

interface NasDetailPanelProps {
    nas: NasRow | null;
    onClose: () => void;
}

function DetailSection({ title, children, icon, color = "text-zinc-400" }: { title: string; children: React.ReactNode; icon: React.ReactNode; color?: string }) {
    return (
        <div className="group/section space-y-5 p-7 border-b border-zinc-800/30 hover:bg-white/[0.01] transition-colors relative">
            <div className="absolute left-0 top-1/4 bottom-1/4 w-[1px] bg-primary opacity-0 group-hover/section:opacity-100 transition-opacity" />
            <div className="flex items-center gap-3">
                <div className={cn("flex-none p-1.5 bg-zinc-900 border border-zinc-800 group-hover/section:border-zinc-700 transition-colors", color)}>
                    {icon}
                </div>
                <h3 className="text-[10px] font-bold tracking-[0.2em] text-zinc-400 uppercase">{title}</h3>
            </div>
            <div className="space-y-2.5 px-0.5">
                {children}
            </div>
        </div>
    );
}

function TechnicalRow({ label, value, status, tooltip }: { label: string; value: string; status?: 'success' | 'warning' | 'danger'; tooltip?: string }) {
    return (
        <div className="flex items-center justify-between group/row">
            <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-tight group-hover/row:text-zinc-400 transition-colors">{label}</span>
                {tooltip && (
                    <TooltipProvider delayDuration={100}>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <button type="button" className="text-zinc-600 hover:text-primary transition-colors cursor-help opacity-0 group-hover/row:opacity-100 transition-opacity">
                                    <InfoCircle className="w-2.5 h-2.5" />
                                </button>
                            </TooltipTrigger>
                            <TooltipContent side="left" className="bg-zinc-900 border-zinc-800 text-[9px] font-bold tracking-tight text-zinc-100 max-w-[200px]">
                                {tooltip}
                            </TooltipContent>
                        </Tooltip>
                    </TooltipProvider>
                )}
            </div>
            <span 
                className={cn(
                    "text-[12px] font-bold tabular-nums truncate max-w-[280px] px-2 py-0.5 bg-zinc-900/30 border border-transparent group-hover/row:border-zinc-800/50 transition-all",
                    status === 'success' ? 'text-emerald-500' : status === 'warning' ? 'text-amber-500' : status === 'danger' ? 'text-rose-500' : 'text-zinc-300 group-hover/row:text-zinc-100'
                )}
                title={value}
            >
                {value}
            </span>
        </div>
    );
}

export function NasDetailPanel({ nas, onClose }: NasDetailPanelProps) {
    if (!nas) return null;

    return (
        <div className="fixed inset-y-0 right-0 w-[500px] bg-zinc-950/95 backdrop-blur-xl border-l border-zinc-800/60 shadow-[0_0_50px_rgba(0,0,0,0.8)] z-[100] flex flex-col animate-in slide-in-from-right duration-300">
            {/* Header with Industrial Accent */}
            <div className="p-6 border-b border-zinc-800/40 flex items-center justify-between bg-zinc-950/40 relative">
                <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-zinc-700/30 to-transparent" />
                
                <div className="flex flex-col">
                    <div className="flex items-center gap-2.5">
                        <div className={cn(
                            "w-2 h-2 rounded-full shadow-[0_0_8px_rgba(16,185,129,0.4)] animate-pulse", 
                            nas.is_online ? "bg-emerald-500" : "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.4)]"
                        )} />
                        <h2 className="text-[15px] font-bold text-zinc-100 tracking-tight">{nas.shortname || nas.nasname}</h2>
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                        <span className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest bg-zinc-900 px-1.5 py-0.5 rounded border border-zinc-800/50">
                            {nas.vendor || 'Generic'}
                        </span>
                        <span className="text-[9px] font-medium text-zinc-500 uppercase tracking-widest opacity-60">
                            Operational Diagnostics
                        </span>
                    </div>
                </div>
                <button 
                    onClick={onClose} 
                    className="p-2.5 rounded-none text-zinc-500 hover:text-zinc-100 hover:bg-zinc-800/50 border border-transparent hover:border-zinc-700/50 transition-all"
                >
                    <X size={16} />
                </button>
            </div>

            {/* Content Scroll Area */}
            <div className="flex-1 overflow-y-auto custom-scrollbar">
                
                {/* 1. Operational Topology */}
                <DetailSection title="Operational Topology" icon={<Globe size={14} />}>
                    <TechnicalRow label="Node Uptime" value={nas.uptime_human || '0s'} />
                    <TechnicalRow label="Telemetry Sync" value={nas.last_seen ? new Date(nas.last_seen).toLocaleString() : 'No data'} />
                    <TechnicalRow label="Management IP" value={nas.nasname} />
                    <TechnicalRow label="Registry Status" value={nas.is_enabled ? 'PROVISIONED' : 'DISABLED'} status={nas.is_enabled ? 'success' : 'danger'} />
                </DetailSection>

                {/* 2. Hardware & Resource Health */}
                <DetailSection title="Hardware & Resource Health" icon={<Cpu size={14} />}>
                    <TechnicalRow 
                        label="Infrastructure Vendor" 
                        value={nas.vendor || '---'} 
                    />
                    <TechnicalRow 
                        label="Hardware Model" 
                        value={nas.model || '---'} 
                    />
                    <TechnicalRow 
                        label="CPU Utilization" 
                        value={`${(nas.cpu_percent || 0).toFixed(1)}%`} 
                        status={(nas.cpu_percent || 0) > 80 ? 'danger' : (nas.cpu_percent || 0) > 50 ? 'warning' : 'success'} 
                        tooltip="Aggregate processor load across all cores."
                    />
                    <TechnicalRow 
                        label="Memory Commitment" 
                        value={`${(nas.memory_percent || 0).toFixed(1)}%`} 
                        status={(nas.memory_percent || 0) > 90 ? 'danger' : (nas.memory_percent || 0) > 70 ? 'warning' : 'success'}
                        tooltip="Physical RAM usage. Critical levels (>90%) indicate system pressure."
                    />
                    <TechnicalRow 
                        label="Storage Health" 
                        value={`${(nas.storage_percent || 0).toFixed(1)}%`} 
                        status={(nas.storage_percent || 0) > 90 ? 'danger' : (nas.storage_percent || 0) > 70 ? 'warning' : 'success'}
                        tooltip="Persistence layer utilization."
                    />
                    <TechnicalRow 
                        label="Firmware Revision" 
                        value={nas.firmware_version || '---'} 
                    />
                    <TechnicalRow 
                        label="Interface MAC" 
                        value={nas.mac_address || nas.management_mac || '---'} 
                    />
                </DetailSection>

                {/* 3. Network Throughput Analytics */}
                <DetailSection title="Network Throughput Analytics" icon={<Network size={14} />}>
                    <div className="space-y-4 pt-1">
                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-emerald-500">
                                <span>Ingress Throughput</span>
                                <span className="tabular-nums">{formatThroughput(nas.traffic_in_bps)}</span>
                            </div>
                            <div className="h-1 w-full bg-zinc-900 border border-zinc-800/50">
                                <div 
                                    className="h-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.3)] transition-all duration-500" 
                                    style={{ width: `${Math.min(((nas.traffic_in_bps || 0) / 1000000000) * 100, 100)}%` }} 
                                />
                            </div>
                        </div>
                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-primary">
                                <span>Egress Throughput</span>
                                <span className="tabular-nums">{formatThroughput(nas.traffic_out_bps)}</span>
                            </div>
                            <div className="h-1 w-full bg-zinc-900 border border-zinc-800/50">
                                <div 
                                    className="h-full bg-primary shadow-[0_0_8px_rgba(0,149,255,0.3)] transition-all duration-500" 
                                    style={{ width: `${Math.min(((nas.traffic_out_bps || 0) / 1000000000) * 100, 100)}%` }} 
                                />
                            </div>
                        </div>
                    </div>
                </DetailSection>

                {/* 4. RADIUS Protocol Plane */}
                <DetailSection title="RADIUS Protocol Plane" icon={<Users size={14} />}>
                    <TechnicalRow label="Session Concurrency" value={formatActiveSessions(nas.active_sessions)} status="success" />
                    <TechnicalRow label="Protocol Logic" value={nas.type === 'mikrotik' ? 'CoA-Native' : 'Standard'} status={nas.type === 'mikrotik' ? 'success' : 'warning'} />
                    <TechnicalRow label="SNMP Channel" value={nas.snmp_version?.startsWith('v') ? nas.snmp_version : `v${nas.snmp_version || '2c'}`} />
                    <TechnicalRow label="Control Port" value={(nas.ports || 1812).toString()} />
                </DetailSection>

                {/* 5. Infrastructure Placement */}
                <DetailSection title="Infrastructure Placement" icon={<MapPin size={14} />}>
                    <TechnicalRow label="Topology Zone" value={nas.site_name || '---'} />
                    <TechnicalRow label="Rack Identity" value={nas.rack_name || '---'} />
                    <TechnicalRow label="Operational Unit" value={nas.room_id ? `Unit ID: ${nas.room_id}` : 'General Floor'} />
                    <TechnicalRow label="Unit Height" value={nas.rack_position ? `${nas.rack_position}U` : '---'} />
                    <TechnicalRow label="Deployment Orientation" value={nas.rack_face || 'Front'} />
                </DetailSection>

                {/* 6. Live Activity Logs (Contextual) */}
                <div className="p-6 space-y-4">
                    <div className="flex items-center gap-2 text-zinc-400 px-1">
                        <Activity size={14} />
                        <h3 className="text-[12px] font-semibold tracking-tight">Recent Activity Log</h3>
                    </div>
                    <NasOperationalEvents nasIp={nas.nasname} />
                </div>

            </div>
        </div>
    );
}
