"use client";

import React from "react";
import { 
    Activity, 
    Zap, 
    Server, 
    Shield, 
    Database,
    Network
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { IndustrialMetricCard } from "@/components/ui/IndustrialMetricCard";
import { TrafficTrendChart } from "@/components/widgets/analytics/TrafficTrendChart";

// [2026-05-07] Antigravity
// CHANGE  : Cleaned up NasMonitoringPanel and fixed types (null safety)
// REASON  : Resolve lint errors and improve type safety
// IMPACT  : NAS Detail view
// REF     : LINT-FIX-2026

interface NasMonitoringPanelProps {
    nas: {
        id?: number;
        nasname: string;
        shortname?: string | null;
        type?: string | null;
        ports?: number | null;
        snmp_version?: string | null;
        has_secret?: boolean | null;
        health?: {
            latency_ms?: number | null;
        } | null;
        extra_data?: Record<string, number> | null;
    };
}

export function NasMonitoringPanel({ nas }: NasMonitoringPanelProps) {
    if (!nas) return null;

    // Helper to extract metrics similar to NasPage modal
    const extractSnmpMetric = (data: Record<string, number> | undefined | null, key: string) => {
        return data?.[key] || 0;
    };

    const cpuUsage = extractSnmpMetric(nas.extra_data, 'cpu_usage');
    const memUsage = extractSnmpMetric(nas.extra_data, 'memory_usage');
    const latency = nas.health?.latency_ms || 0;

    return (
        <div className="space-y-8">
            {/* 1. Hardware Resource Plane */}
            <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
                    <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                        <Activity size={14} className="text-rose-500" />
                        Hardware Resource Plane
                    </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <IndustrialMetricCard
                        title="CPU Compute"
                        value={`${cpuUsage.toFixed(1)}%`}
                        subValue="System Load"
                        icon={<Activity size={16} />}
                        color={cpuUsage > 80 ? "danger" : cpuUsage > 60 ? "warning" : "neutral"}
                    />
                    <IndustrialMetricCard
                        title="Memory Heap"
                        value={`${memUsage.toFixed(1)}%`}
                        subValue="RAM Usage"
                        icon={<Database size={16} />}
                        color={memUsage > 90 ? "danger" : memUsage > 75 ? "warning" : "info"}
                    />
                    <IndustrialMetricCard
                        title="Network Delay"
                        value={`${latency.toFixed(1)}ms`}
                        subValue="MS Latency"
                        icon={<Zap size={16} />}
                        color={latency > 100 ? "warning" : "success"}
                    />
                </div>
            </div>

            {/* 2. Traffic Analytics */}
            <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
                    <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                        <Network size={14} className="text-blue-500" />
                        Throughput Trend Analysis
                    </div>
                </div>
                <Card className="p-6 bg-zinc-950 border-zinc-800">
                    <TrafficTrendChart
                        nasIp={nas.nasname}
                        title="Interface Velocity"
                        height={400}
                    />
                </Card>
            </div>

            {/* 3. Infrastructure Context */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Card className="p-6 bg-zinc-950 border-zinc-800">
                    <div className="flex items-center gap-3 mb-6">
                        <Server size={14} className="text-zinc-500" />
                        <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Infrastructure Context</span>
                    </div>
                    <div className="grid grid-cols-2 gap-y-6">
                        <div className="flex flex-col gap-1">
                            <span className="text-[9px] font-bold text-zinc-500 uppercase">Architecture</span>
                            <span className="text-xs font-bold text-zinc-200 uppercase">{nas.type || 'Generic'}</span>
                        </div>
                        <div className="flex flex-col gap-1 text-right">
                            <span className="text-[9px] font-bold text-zinc-500 uppercase">Registry ID</span>
                            <span className="text-xs font-mono font-bold text-zinc-200">#{nas.id || 'N/A'}</span>
                        </div>
                        <div className="flex flex-col gap-1">
                            <span className="text-[9px] font-bold text-zinc-500 uppercase">Radius Port</span>
                            <span className="text-xs font-bold text-zinc-200">{nas.ports || 1812}</span>
                        </div>
                        <div className="flex flex-col gap-1 text-right">
                            <span className="text-[9px] font-bold text-zinc-500 uppercase">SNMP Version</span>
                            <span className="text-xs font-bold text-zinc-200 uppercase">{nas.snmp_version || 'v2c'}</span>
                        </div>
                    </div>
                </Card>

                <Card className="p-6 bg-zinc-950 border-zinc-800 flex flex-col justify-center items-center text-center">
                    <div className="p-4 rounded-full bg-emerald-500/5 border border-emerald-500/10 mb-4">
                        <Shield size={32} className="text-emerald-500/40" />
                    </div>
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Security State</h4>
                    <p className="text-lg font-black text-zinc-100 uppercase tracking-tighter mt-1">
                        {nas.has_secret ? "Compliant" : "Risk Detected"}
                    </p>
                    <p className="text-[10px] text-zinc-500 mt-2">
                        {nas.has_secret 
                            ? "Shared secret is configured and encrypted." 
                            : "Shared secret is missing or insecure."}
                    </p>
                </Card>
            </div>
        </div>
    );
}
