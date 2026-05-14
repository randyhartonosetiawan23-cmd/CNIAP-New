// [2026-05-14] Antigravity
// CHANGE  : Modernized NasMonitoringPanel with high-fidelity "Industrial Stealth" tokens
// REASON  : Align with NOC-grade visual standards and improve operational density
// IMPACT  : NAS operational monitoring UX
// REF     : NOC-OPERATIONAL-REDSIGN

"use client";

import React from "react";
import {
  IconActivity,
  IconBolt,
  IconServer,
  IconShield,
  IconDatabase,
  IconNetwork,
} from '@tabler/icons-react';
import { Card } from "@/components/ui/Card";
import { IndustrialMetricCard } from "@/components/ui/IndustrialMetricCard";
import { TrafficTrendChart } from "@/components/widgets/analytics/TrafficTrendChart";

interface NasMonitoringPanelProps {
    nas: {
        id?: number;
        nasname: string;
        shortname?: string | null;
        type?: string | null;
        ports?: number | null;
        snmp_version?: string | null;
        has_secret?: boolean | null;
        mac_address?: string | null;
        management_mac?: string | null;
        vendor?: string | null;
        model?: string | null;
        firmware_version?: string | null;
        cpu_percent?: number | null;
        memory_percent?: number | null;
        latency_ms?: number | null;
        uptime_human?: string | null;
        traffic_in_bps?: number | null;
        traffic_out_bps?: number | null;
    };
}

export function NasMonitoringPanel({ nas }: NasMonitoringPanelProps) {
    if (!nas) return null;

    const cpuUsage = nas.cpu_percent || 0;
    const memUsage = nas.memory_percent || 0;
    const latency = nas.latency_ms || 0;
    const uptime = nas.uptime_human || "N/A";

    return (
        <div className="space-y-10">
            {/* 1. Hardware Resource Plane */}
            <div className="space-y-5">
                <div className="flex items-center justify-between border-b border-border-strong pb-3">
                    <div className="flex items-center gap-3 text-[11px] font-black uppercase tracking-widest text-zinc-400">
                        <IconActivity size={16} className="text-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.3)]" />
                        Hardware_Resource_Plane
                    </div>
                    <div className="text-[10px] font-black font-mono text-zinc-400 bg-surface-highlight px-2.5 py-1 rounded-sm border border-border-strong shadow-inner uppercase tracking-widest">
                        UPTIME: {uptime}
                    </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                    <IndustrialMetricCard
                        title="CPU_COMPUTE"
                        value={`${cpuUsage.toFixed(1)}%`}
                        subValue="System_Load"
                        icon={<IconActivity size={18} />}
                        color={cpuUsage > 80 ? "danger" : cpuUsage > 60 ? "warning" : "neutral"}
                    />
                    <IndustrialMetricCard
                        title="MEMORY_HEAP"
                        value={`${memUsage.toFixed(1)}%`}
                        subValue="RAM_Utilization"
                        icon={<IconDatabase size={18} />}
                        color={memUsage > 90 ? "danger" : memUsage > 75 ? "warning" : "info"}
                    />
                    <IndustrialMetricCard
                        title="NETWORK_DELAY"
                        value={`${latency.toFixed(1)}MS`}
                        subValue="Round_Trip_Latency"
                        icon={<IconBolt size={18} />}
                        color={latency > 100 ? "warning" : "success"}
                    />
                </div>
            </div>

            {/* 2. Traffic Analytics */}
            <div className="space-y-5">
                <div className="flex items-center justify-between border-b border-border-strong pb-3">
                    <div className="flex items-center gap-3 text-[11px] font-black uppercase tracking-widest text-zinc-400">
                        <IconNetwork size={16} className="text-primary shadow-[0_0_10px_rgba(0,111,255,0.3)]" />
                        Throughput_Trend_Analysis
                    </div>
                </div>
                <Card className="p-8 bg-surface-1 border-border-strong shadow-panel-soft">
                    <TrafficTrendChart
                        nasIp={nas.nasname}
                        title="INTERFACE_VELOCITY"
                        height={400}
                    />
                </Card>
            </div>

            {/* 3. Infrastructure Context */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <Card className="p-8 bg-surface-1 border-border-strong shadow-panel-soft">
                    <div className="flex items-center gap-3 mb-8 border-b border-border-strong/50 pb-4">
                        <IconServer size={16} className="text-zinc-500" />
                        <span className="text-[11px] font-black uppercase tracking-widest text-zinc-400">Infrastructure_Context</span>
                    </div>
                    <div className="grid grid-cols-2 gap-y-8">
                        <div className="flex flex-col gap-1.5">
                            <span className="text-[9px] font-black text-zinc-600 uppercase tracking-widest">Vendor_Brand</span>
                            <span className="text-[13px] font-black text-zinc-100 uppercase tracking-tight">{nas.vendor || nas.type || 'Generic'}</span>
                        </div>
                        <div className="flex flex-col gap-1.5 text-right">
                            <span className="text-[9px] font-black text-zinc-600 uppercase tracking-widest">Model_SKU</span>
                            <span className="text-[13px] font-black text-zinc-100 uppercase tracking-tight">{nas.model || 'Unknown_Model'}</span>
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <span className="text-[9px] font-black text-zinc-600 uppercase tracking-widest">Firmware_Ver</span>
                            <span className="text-[13px] font-black text-zinc-100 uppercase tracking-tight">{nas.firmware_version || 'N/A'}</span>
                        </div>
                        <div className="flex flex-col gap-1.5 text-right">
                            <span className="text-[9px] font-black text-zinc-600 uppercase tracking-widest">Management_MAC</span>
                            <span className="text-[13px] font-mono font-black text-primary uppercase tracking-tighter">{nas.management_mac || '---'}</span>
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <span className="text-[9px] font-black text-zinc-600 uppercase tracking-widest">Registry_ID</span>
                            <span className="text-[13px] font-mono font-black text-zinc-400">#{nas.id || 'N/A'}</span>
                        </div>
                        <div className="flex flex-col gap-1.5 text-right">
                            <span className="text-[9px] font-black text-zinc-600 uppercase tracking-widest">RADIUS_Port</span>
                            <span className="text-[13px] font-black text-zinc-100 tabular-nums">{nas.ports || 1812}</span>
                        </div>
                    </div>
                </Card>

                <Card className="p-8 bg-surface-1 border-border-strong shadow-panel-soft flex flex-col justify-center items-center text-center group">
                    <div className="p-6 rounded-full bg-emerald-500/5 border border-emerald-500/10 mb-6 group-hover:bg-emerald-500/10 group-hover:border-emerald-500/20 transition-all duration-500">
                        <IconShield size={40} className="text-emerald-500/40 group-hover:text-emerald-500 transition-colors duration-500" />
                    </div>
                    <h4 className="text-[11px] font-black uppercase tracking-widest text-zinc-500 group-hover:text-zinc-400 transition-colors">Security_State</h4>
                    <p className="text-[20px] font-black text-zinc-100 tracking-tight mt-2 uppercase">
                        {nas.has_secret ? "Compliant" : "Risk_Detected"}
                    </p>
                    <p className="text-[10px] font-black text-zinc-600 mt-4 uppercase tracking-widest leading-relaxed">
                        {nas.has_secret 
                            ? "Shared secret is configured and encrypted within secure storage." 
                            : "Shared secret is missing or insecurely provisioned."}
                    </p>
                </Card>
            </div>
        </div>
    );
}
