// [2026-05-08] Antigravity
// CHANGE  : Created NasControlCenter for high-density NOC diagnostics
// REASON  : Replace basic monitoring panel with enterprise-grade operational control layer
// IMPACT  : NAS Detail/Diagnostics view
// REF     : NOC-INFRA-REFACTOR

import React from "react";
import { 
    Activity, 
    Zap, 
    Server, 
    Database,
    Network,
    Cpu,
    Clock,
    ExternalLink,
    AlertCircle
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { IndustrialMetricCard } from "@/components/ui/IndustrialMetricCard";
import { Tabs, TabPanel, useTabs } from "@/components/ui/Tabs";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/utils";
import type { Nas } from "@/types";
import Link from "next/link";
import { TrafficIntelligenceChart } from "./TrafficIntelligenceChart";
import { NasOperationalEvents } from "./NasOperationalEvents";

interface NasControlCenterProps {
    nas: Nas; 
}

export function NasControlCenter({ nas }: NasControlCenterProps) {
    const { activeTab, setActiveTab } = useTabs("health");

    if (!nas) return null;

    // Derived Metrics
    const cpu = nas.cpu_percent || 0;
    const mem = nas.memory_percent || 0;
    const latency = nas.latency_ms || 0;
    const loss = nas.packet_loss || 0;
    const availability = nas.availability_pct || 100;
    
    const tabs = [
        { id: "health", label: "Health", icon: <Activity size={14} /> },
        { id: "compute", label: "Compute", icon: <Cpu size={14} /> },
        { id: "interface", label: "Interface", icon: <Network size={14} /> },
        { id: "events", label: "Events", icon: <Clock size={14} /> },
        { id: "identity", label: "Identity", icon: <Server size={14} /> },
    ];

    return (
        <div className="flex flex-col gap-6 p-1">
            {/* 1. OPERATIONAL HEADER STRIP */}
            <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
                <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-none bg-zinc-900 border border-zinc-800 flex items-center justify-center">
                        <Server size={20} className="text-zinc-500" />
                    </div>
                    <div>
                        <h2 className="text-sm font-black text-zinc-100 uppercase tracking-tight leading-none">
                            {nas.shortname || nas.nasname}
                        </h2>
                        <div className="flex items-center gap-2 mt-1.5">
                            <span className="text-[10px] font-mono text-zinc-500 tabular-nums">{nas.nasname}</span>
                            <span className="text-zinc-700">•</span>
                            <Badge className="h-4 px-1.5 text-[8px] font-bold uppercase tracking-widest bg-zinc-900 border-zinc-800 text-zinc-400">
                                {nas.type || 'Generic'}
                            </Badge>
                        </div>
                    </div>
                </div>
                <Link 
                    href={`/radius?nas=${nas.nasname}`}
                    className="flex items-center gap-2 px-3 py-1.5 bg-zinc-900 border border-zinc-800 text-[10px] font-bold text-zinc-400 hover:text-white transition-colors group"
                >
                    Radius Analytics
                    <ExternalLink size={12} className="group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                </Link>
            </div>

            {/* 2. TABBED DIAGNOSTIC SUITE */}
            <Tabs 
                tabs={tabs} 
                defaultTab={activeTab} 
                onChange={setActiveTab} 
                className="w-full"
            />

            <div className="mt-2">
                {/* TABS: HEALTH RADAR */}
                <TabPanel value="health" activeTab={activeTab}>
                    <div className="space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <Card className="p-4 bg-zinc-950/40 border-zinc-800 flex items-center justify-between group">
                                <div className="space-y-1">
                                    <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">SLA Availability</span>
                                    <div className="text-2xl font-black text-emerald-500 tabular-nums">{availability}%</div>
                                </div>
                                <div className="w-12 h-12 rounded-full border-2 border-emerald-500/20 border-t-emerald-500 animate-[spin_3s_linear_infinite]" />
                            </Card>
                            <Card className="p-4 bg-zinc-950/40 border-zinc-800 flex items-center justify-between">
                                <div className="space-y-1">
                                    <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">Packet Loss</span>
                                    <div className={cn("text-2xl font-black tabular-nums", loss > 5 ? "text-rose-500" : "text-zinc-200")}>
                                        {loss}%
                                    </div>
                                </div>
                                <Activity size={24} className={cn("opacity-20", loss > 5 ? "text-rose-500" : "text-zinc-500")} />
                            </Card>
                        </div>
                        <IndustrialMetricCard
                            title="Round-trip Latency"
                            value={`${latency.toFixed(1)}ms`}
                            subValue="Infrastructure Delay"
                            icon={<Zap size={16} />}
                            color={latency > 150 ? "danger" : latency > 80 ? "warning" : "success"}
                        />
                    </div>
                </TabPanel>

                {/* TABS: COMPUTE GRID */}
                <TabPanel value="compute" activeTab={activeTab}>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <IndustrialMetricCard
                            title="CPU Performance"
                            value={`${cpu.toFixed(1)}%`}
                            subValue="Core Load Average"
                            icon={<Cpu size={16} />}
                            color={cpu > 85 ? "danger" : cpu > 65 ? "warning" : "neutral"}
                        />
                        <IndustrialMetricCard
                            title="Memory Utilization"
                            value={`${mem.toFixed(1)}%`}
                            subValue="Resident Set Size"
                            icon={<Database size={16} />}
                            color={mem > 90 ? "danger" : mem > 75 ? "warning" : "neutral"}
                        />
                        <div className="md:col-span-2 p-4 bg-zinc-900/40 border border-zinc-800 flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-zinc-950 border border-zinc-800">
                                    <Clock size={16} className="text-zinc-500" />
                                </div>
                                <div>
                                    <div className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest mb-0.5">Uptime Duration</div>
                                    <div className="text-xs font-bold text-zinc-200 font-mono tracking-tight uppercase">
                                        {nas.uptime_human || 'Calculation in progress...'}
                                    </div>
                                </div>
                            </div>
                            <Badge className="bg-emerald-500/10 text-emerald-500 border-emerald-500/20 text-[9px]">Stable</Badge>
                        </div>
                    </div>
                </TabPanel>

                {/* TABS: INTERFACE VELOCITY */}
                <TabPanel value="interface" activeTab={activeTab}>
                    <div className="space-y-4">
                        <div className="flex items-center justify-between px-1">
                            <div className="flex items-center gap-2">
                                <Network size={14} className="text-zinc-400" />
                                <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Network Logic (Infra vs User)</span>
                            </div>
                        </div>
                        <Card className="p-4 bg-zinc-950 border-zinc-800">
                            <TrafficIntelligenceChart 
                                nasId={nas.id} 
                            />
                        </Card>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="p-3 bg-zinc-900/40 border border-zinc-800 flex flex-col gap-1">
                                <span className="text-[8px] font-bold text-zinc-500 uppercase tracking-tighter">Current Inbound</span>
                                <span className="text-xs font-mono font-black text-blue-400">
                                    {( (nas.traffic_in_bps || 0) / 1000000 ).toFixed(2)} Mbps
                                </span>
                            </div>
                            <div className="p-3 bg-zinc-900/40 border border-zinc-800 flex flex-col gap-1 text-right">
                                <span className="text-[8px] font-bold text-zinc-500 uppercase tracking-tighter">Current Outbound</span>
                                <span className="text-xs font-mono font-black text-cyan-400">
                                    {( (nas.traffic_out_bps || 0) / 1000000 ).toFixed(2)} Mbps
                                </span>
                            </div>
                        </div>
                    </div>
                </TabPanel>

                {/* TABS: OPERATIONAL EVENTS */}
                <TabPanel value="events" activeTab={activeTab}>
                    <div className="border border-zinc-800">
                        <NasOperationalEvents nasIp={nas.nasname} />
                    </div>
                </TabPanel>

                {/* TABS: IDENTITY MATRIX */}
                <TabPanel value="identity" activeTab={activeTab}>
                    <div className="space-y-6">
                        <div className="grid grid-cols-1 gap-1">
                            {[
                                { label: "Vendor Architecture", value: nas.vendor || nas.type || "Generic" },
                                { label: "Hardware Model", value: nas.model || "Core Node" },
                                { label: "Firmware / OS", value: nas.firmware_version || "v1.0.0-LTS" },
                                { label: "Management MAC", value: nas.management_mac || nas.mac_address || "00:00:00:00:00:00" },
                                { label: "Deployment Zone", value: nas.site_name || "Internal" },
                                { label: "RADIUS Port", value: nas.ports || "1812" },
                                { label: "SNMP Protocol", value: `v${nas.snmp_version || '2c'}:${nas.snmp_port || '161'}` },
                            ].map((item, idx) => (
                                <div key={idx} className="flex items-center justify-between py-2 border-b border-zinc-800 last:border-0 group">
                                    <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">{item.label}</span>
                                    <span className="text-[11px] font-black text-zinc-200 uppercase tracking-tight group-hover:text-white transition-colors tabular-nums">
                                        {item.value}
                                    </span>
                                </div>
                            ))}
                        </div>
                        
                        {/* Security State */}
                        <div className="p-4 bg-zinc-950 border border-zinc-800 flex items-center gap-4">
                            <div className={cn(
                                "w-2 h-10 shrink-0",
                                nas.has_secret ? "bg-emerald-500" : "bg-rose-500"
                            )} />
                            <div className="space-y-1">
                                <div className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">Configuration Trust</div>
                                <div className="text-xs font-black text-zinc-100 uppercase">
                                    {nas.has_secret ? "Authenticated & Encrypted" : "Insecure - No Shared Secret"}
                                </div>
                            </div>
                        </div>
                    </div>
                </TabPanel>
            </div>

            {/* 3. OPERATIONAL LINKING */}
            <div className="mt-auto pt-6 border-t border-zinc-800">
                <div className="flex items-center gap-3 p-4 bg-blue-500/[0.03] border border-blue-500/10">
                    <AlertCircle size={16} className="text-blue-500" />
                    <p className="text-[10px] text-zinc-500 leading-relaxed font-medium">
                        Detailed accounting logs and monthly consumption reports are managed within the <Link href="/radius" className="text-blue-400 font-bold hover:underline">Radius Global Dashboard</Link>. 
                        This view is restricted to infrastructure-level operational health.
                    </p>
                </div>
            </div>
        </div>
    );
}
