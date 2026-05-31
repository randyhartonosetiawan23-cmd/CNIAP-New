"use client";

import React from "react";
// [2026-05-17] engineer@sistem.id
// CHANGE  : Removed unused IconTemperature import.
// REASON  : Resolve compiler warning and satisfy strict Zero-Warning Standard.
// IMPACT  : NasMonitoringPanel.tsx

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
import { formatMacAddress } from "@/lib/utils";

// [2026-05-09] Antigravity
// CHANGE  : Synchronized metric keys with backend schema and integrated uptime_human
// REASON  : Eliminate redundancy and fix 0% metric display bug (mismatched keys)
// IMPACT  : NAS Monitoring Dashboard accuracy
// REF     : REDUNDANCY-CLEANUP-2026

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
        // Real-time metrics from NasRead schema
        cpu_percent?: number | null;
        cpu_temperature?: number | null;
        memory_percent?: number | null;
        storage_percent?: number | null;
        storage_size_bytes?: number | null;
        latency_ms?: number | null;
        uptime_human?: string | null;
        traffic_in_bps?: number | null;
        traffic_out_bps?: number | null;
    };
}

export function NasMonitoringPanel({ nas }: NasMonitoringPanelProps) {
    if (!nas) return null;

    // [2026-05-31] Codex
    // CHANGE  : Preserve nullable telemetry instead of coercing missing samples to zero.
    // REASON  : An unavailable SNMP OID or ICMP sample must remain distinguishable from a measured zero.
    // IMPACT  : NAS monitoring panel accuracy.
    // REF     : NAS-TELEMETRY-ACCURACY
    const cpuUsage = nas.cpu_percent;
    const cpuTemp = nas.cpu_temperature;
    const memUsage = nas.memory_percent;
    const storageUsage = nas.storage_percent;
    const latency = nas.latency_ms;
    const uptime = nas.uptime_human || "N/A";

    return (
        <div className="space-y-8">
            {/* 1. Hardware Resource Plane */}
            <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
                    <div className="flex items-center gap-2 text-[11px] font-bold tracking-tight text-zinc-400">
                        <IconActivity size={14} className="text-rose-500" />
                        Hardware Resource Plane
                    </div>
                    <div className="text-[10px] font-mono text-zinc-500 bg-zinc-900/50 px-2 py-0.5 rounded border border-zinc-800/50">
                        Uptime: {uptime}
                    </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <IndustrialMetricCard
                        title="CPU Compute"
                        value={typeof cpuUsage === 'number' ? `${cpuUsage.toFixed(1)}%` : "No Data"}
                        subValue={typeof cpuTemp === 'number' ? `${cpuTemp.toFixed(1)}°C Core Thermal` : "No Thermal Data"}
                        icon={<IconActivity size={16} />}
                        color={(cpuUsage ?? 0) > 80 || (cpuTemp ?? 0) > 75 ? "danger" : (cpuUsage ?? 0) > 60 || (cpuTemp ?? 0) > 65 ? "warning" : "neutral"}
                    />
                    <IndustrialMetricCard
                        title="Memory Heap"
                        value={typeof memUsage === 'number' ? `${memUsage.toFixed(1)}%` : "No Data"}
                        subValue="RAM Usage"
                        icon={<IconDatabase size={16} />}
                        color={(memUsage ?? 0) > 90 ? "danger" : (memUsage ?? 0) > 75 ? "warning" : "info"}
                    />
                    <IndustrialMetricCard
                        title="Storage Disk"
                        value={typeof storageUsage === 'number' ? `${storageUsage.toFixed(1)}%` : "No Data"}
                        subValue={nas.storage_size_bytes ? `${(nas.storage_size_bytes / (1024**3)).toFixed(1)} GB Total` : "Disk Usage"}
                        icon={<IconDatabase size={16} />}
                        color={(storageUsage ?? 0) > 90 ? "danger" : (storageUsage ?? 0) > 75 ? "warning" : "neutral"}
                    />
                    <IndustrialMetricCard
                        title="Network Delay"
                        value={typeof latency === 'number' ? `${latency.toFixed(1)}ms` : "No Data"}
                        subValue="MS Latency"
                        icon={<IconBolt size={16} />}
                        color={(latency ?? 0) > 100 ? "warning" : "success"}
                    />
                </div>
            </div>

            {/* 2. Traffic Analytics */}
            <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
                    <div className="flex items-center gap-2 text-[11px] font-bold tracking-tight text-zinc-400">
                        <IconNetwork size={14} className="text-blue-500" />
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
                        <IconServer size={14} className="text-zinc-500" />
                        <span className="text-[11px] font-bold tracking-tight text-zinc-400">Infrastructure Context</span>
                    </div>
                    <div className="grid grid-cols-2 gap-y-6">
                        <div className="flex flex-col gap-1">
                            <span className="text-[9px] font-bold text-zinc-500 ">Vendor / Brand</span>
                            <span className="text-xs font-bold text-zinc-200">{nas.vendor || nas.type || 'Generic'}</span>
                        </div>
                        <div className="flex flex-col gap-1 text-right">
                            <span className="text-[9px] font-bold text-zinc-500 ">Model / SKU</span>
                            <span className="text-xs font-bold text-zinc-200">{nas.model || 'Unknown Model'}</span>
                        </div>
                        <div className="flex flex-col gap-1">
                            <span className="text-[9px] font-bold text-zinc-500 ">Firmware</span>
                            <span className="text-xs font-bold text-zinc-200">{nas.firmware_version || 'N/A'}</span>
                        </div>
                        <div className="flex flex-col gap-1 text-right">
                            <span className="text-[9px] font-bold text-zinc-500 ">Management MAC</span>
                            <span className="text-xs font-mono font-bold text-blue-400">{formatMacAddress(nas.management_mac)}</span>
                        </div>
                        <div className="flex flex-col gap-1">
                            <span className="text-[9px] font-bold text-zinc-500 ">Registry ID</span>
                            <span className="text-xs font-mono font-bold text-zinc-200">#{nas.id || 'N/A'}</span>
                        </div>
                        <div className="flex flex-col gap-1 text-right">
                            <span className="text-[9px] font-bold text-zinc-500 ">RADIUS Port</span>
                            <span className="text-xs font-bold text-zinc-200">{nas.ports || 1812}</span>
                        </div>
                    </div>
                </Card>

                <Card className="p-6 bg-zinc-950 border-zinc-800 flex flex-col justify-center items-center text-center">
                    <div className="p-4 rounded-full bg-emerald-500/5 border border-emerald-500/10 mb-4">
                        <IconShield size={32} className="text-emerald-500/40" />
                    </div>
                    <h4 className="text-[11px] font-bold tracking-tight text-zinc-400 ">Security State</h4>
                    <p className="text-lg font-bold text-zinc-100 tracking-tight mt-1">
                        {nas.has_secret ? "Compliant" : "Risk Detected"}
                    </p>
                    <p className="text-[10px] text-zinc-500 mt-2">
                        {nas.has_secret 
                            ? "Shared secret is configured."
                            : "Shared secret is missing or insecure."}
                    </p>
                </Card>
            </div>
        </div>
    );
}
