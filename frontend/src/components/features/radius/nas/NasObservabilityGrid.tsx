// [2026-05-09] Antigravity
// CHANGE  : Created NasObservabilityGrid (Splunk-inspired event monitoring)
// REASON  : Implement high-density trend visualization for real-time infrastructure observability
// IMPACT  : NAS operational monitoring UX
// REF     : NOC-OPERATIONAL-REDSIGN

"use client";

import React from 'react';
import { cn } from '@/lib/utils';
import {
    IconActivity as Activity,
    IconUsers as Users,
    IconArrowUpRight as ArrowUpRight,
    IconAlertCircle as AlertCircle,
    IconWaveSine as WaveSine
} from '@tabler/icons-react';

interface TrendWidgetProps {
    title: string;
    value: string;
    change?: string;
    isPositive?: boolean;
    icon: React.ReactNode;
    color: 'success' | 'info' | 'live' | 'warning' | 'danger' | 'neutral';
    sparklineData?: number[];
}

function TrendWidget({ title, value, change, isPositive, icon, color, sparklineData }: TrendWidgetProps) {
    const colors = {
        success: 'text-emerald-400', // Emerald: Healthy/Sessions
        info: 'text-blue-400',       // Blue: Metrics/Info
        live: 'text-emerald-400',    // Unified with health for positive throughput
        warning: 'text-amber-400',   // Amber: Warning
        danger: 'text-rose-400',     // Rose: Critical
        neutral: 'text-zinc-100'     // White/Zinc: Primary Info
    };

    const iconColors = {
        success: 'text-emerald-400/70',
        info: 'text-blue-400/70',
        live: 'text-emerald-400/70',
        warning: 'text-amber-400/70',
        danger: 'text-rose-400/70',
        neutral: 'text-zinc-500/70'
    };

    return (
        <div className="bg-zinc-900 border-r border-zinc-800 p-3 flex flex-col gap-8 hover:bg-zinc-800/50 transition-all last:border-r-0">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <span className={cn(iconColors[color])}>
                        {React.cloneElement(icon as React.ReactElement, { size: 16 } as any)}
                    </span>
                    <span className="text-[11px] font-black text-zinc-400 tracking-wider">
                        {title}
                    </span>
                </div>
                {change && (
                    <div className={cn(
                        "text-[9px] font-bold tabular-nums px-1.5 py-0.5 rounded-sm border",
                        parseFloat(change) === 0 ? "text-zinc-600 bg-zinc-950/50 border-zinc-800/50" :
                            isPositive ? "text-emerald-500 bg-emerald-500/10 border-emerald-500/20" : "text-rose-500 bg-rose-500/10 border-rose-500/20"
                    )}>
                        {parseFloat(change) > 0 ? '+' : ''}{change}%
                    </div>
                )}
            </div>

            <div className="flex items-end justify-between gap-6">
                <span className={cn("text-[24px] font-black tabular-nums leading-none tracking-tighter", color === 'neutral' ? 'text-zinc-100' : colors[color])}>
                    {value}
                </span>

                {sparklineData && sparklineData.some(v => v !== 0) && (
                    <div className="flex-1 h-7 max-w-[80px] relative opacity-40">
                        {(() => {
                            const maxVal = Math.max(...sparklineData) || 1;
                            const points = sparklineData.map((d, i) => {
                                const x = (i / (sparklineData.length - 1)) * 100;
                                const y = 40 - (d / maxVal) * 35; // Leave 5px padding
                                return `${x} ${y}`;
                            }).join(' L ');

                            return (
                                <svg className="w-full h-full overflow-visible" viewBox="0 0 100 40" preserveAspectRatio="none">
                                    <path
                                        d={`M ${points}`}
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="2.5"
                                        strokeLinecap="round"
                                        className={cn(colors[color])}
                                    />
                                </svg>
                            );
                        })()}
                    </div>
                )}
            </div>
        </div>
    );
}

interface NasObservabilityGridProps {
    stats: {
        total: number;
        online: number;
        offline: number;
        degraded: number;
        sessions: number;
        throughput: string;
        failedAuth: number;
        availability: number;
    };
    telemetryTrend?: {
        auth?: number[];
        traffic?: number[];
        sessions?: number[];
        incidents?: number[];
        loss?: number[];
    };
}

export function NasObservabilityGrid({ stats, telemetryTrend }: NasObservabilityGridProps) {
    // Dynamic logic for color signaling
    const slaColor: 'success' | 'warning' | 'danger' =
        stats.availability >= 99.9 ? 'success' :
            stats.availability >= 98.0 ? 'warning' : 'danger';

    const alertColor: 'danger' | 'neutral' = stats.degraded > 0 ? 'danger' : 'neutral';

    return (
        <div className="grid grid-cols-2 lg:grid-cols-5 bg-zinc-900 border-b border-zinc-800">
            <TrendWidget
                title="Infrastructure Inventory"
                value={stats.total.toLocaleString()}
                icon={<Activity />}
                color="neutral"
            />
            <TrendWidget
                title="Network Throughput"
                value={stats.throughput}
                change="0.0"
                isPositive={true}
                icon={<ArrowUpRight />}
                color="live"
                sparklineData={telemetryTrend?.traffic || [0, 0, 0, 0, 0]}
            />
            <TrendWidget
                title="Active Sessions"
                value={stats.sessions.toLocaleString()}
                change="0.0"
                isPositive={true}
                icon={<Users />}
                color="success"
                sparklineData={telemetryTrend?.sessions || [0, 0, 0, 0, 0]}
            />
            <TrendWidget
                title="Operational Health Alerts"
                value={stats.degraded.toString()}
                icon={<AlertCircle />}
                color={alertColor}
            />
            <TrendWidget
                title="Service Availability SLA"
                value={`${stats.availability.toFixed(2)}%`}
                icon={<WaveSine />}
                color={slaColor}
            />
        </div>
    );
}
