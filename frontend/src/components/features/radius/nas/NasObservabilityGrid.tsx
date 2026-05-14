// [2026-05-14] Antigravity
// CHANGE  : Modernized NasObservabilityGrid with high-fidelity "Industrial Stealth" tokens
// REASON  : Implement infrastructure-grade trend visualization and observability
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
    negativeIsBad?: boolean;
    icon: React.ReactNode;
    color: 'success' | 'info' | 'live' | 'warning' | 'danger' | 'neutral';
    sparklineData?: number[];
    subInfo?: string;
}

function TrendWidget({ title, value, change, negativeIsBad = false, icon, color, sparklineData, subInfo }: TrendWidgetProps) {
    const colors = {
        success: 'text-emerald-500',
        info: 'text-primary',
        live: 'text-emerald-500',
        warning: 'text-amber-500',
        danger: 'text-rose-500',
        neutral: 'text-zinc-100'
    };

    const getChangeBadgeClass = (changeVal: string) => {
        const num = parseFloat(changeVal);
        if (num === 0) return "text-zinc-500 bg-zinc-950/40 border-zinc-800/40";
        if (num > 0) return "text-emerald-500 bg-emerald-500/10 border-emerald-500/20 shadow-[0_0_10px_rgba(16,185,129,0.15)]";
        if (negativeIsBad) return "text-rose-500 bg-rose-500/10 border-rose-500/20 shadow-[0_0_10px_rgba(244,63,94,0.15)]";
        return "text-amber-500 bg-amber-500/10 border-amber-500/20 shadow-[0_0_10px_rgba(245,158,11,0.15)]";
    };

    return (
        <div className={cn(
            "relative p-6 flex flex-col gap-10 transition-all duration-500 group overflow-hidden",
            "bg-surface-0 border-r border-border-strong last:border-r-0 hover:bg-surface-highlight/5",
            "before:absolute before:inset-0 before:bg-gradient-to-br before:from-white/5 before:to-transparent before:opacity-0 hover:before:opacity-100 before:transition-opacity before:duration-700"
        )}>
            {/* Background Accent */}
            <div className={cn(
                "absolute -right-6 -top-6 w-32 h-32 blur-[80px] opacity-10 group-hover:opacity-25 transition-opacity duration-700 pointer-events-none rounded-full",
                colors[color].replace('text-', 'bg-')
            )} />

            <div className="relative z-10 flex items-center justify-between">
                <div className="flex items-center gap-3.5">
                    <div className={cn(
                        "w-9 h-9 rounded-sm flex items-center justify-center border transition-all duration-300",
                        color === 'success' || color === 'live' ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.1)]" : 
                        color === 'info' ? "bg-primary/10 border-primary/20 text-primary shadow-[0_0_12px_rgba(0,111,255,0.1)]" : 
                        color === 'warning' ? "bg-amber-500/10 border-amber-500/20 text-amber-400 shadow-[0_0_12px_rgba(245,158,11,0.1)]" : 
                        color === 'danger' ? "bg-rose-500/10 border-rose-500/20 text-rose-400 shadow-[0_0_12px_rgba(244,63,94,0.1)]" : 
                        "bg-surface-highlight border-border-strong text-zinc-500 group-hover:text-zinc-300"
                    )}>
                        {React.cloneElement(icon as React.ReactElement<{ size?: number; strokeWidth?: number }>, { size: 18, strokeWidth: 2.5 })}
                    </div>
                    <span className="text-[10px] font-black text-zinc-500 uppercase tracking-widest group-hover:text-zinc-400 transition-colors">
                        {title}
                    </span>
                </div>
                {change && (
                    <div className={cn(
                        "text-[9px] font-black tabular-nums px-2 py-0.5 rounded-[2px] border transition-all uppercase tracking-widest",
                        getChangeBadgeClass(change)
                    )}>
                        {parseFloat(change) > 0 ? '+' : ''}{change}%
                    </div>
                )}
            </div>

            <div className="relative z-10 flex items-end justify-between gap-6">
                <div className="flex flex-col gap-2">
                    <span className={cn(
                        "text-[32px] font-black tabular-nums leading-none tracking-tighter transition-all",
                        color === 'neutral' ? 'text-zinc-100' : colors[color],
                        "group-hover:scale-[1.05] origin-left"
                    )}>
                        {value}
                    </span>
                    {subInfo && (
                        <span className="text-[10px] font-black text-zinc-600 tracking-widest tabular-nums group-hover:text-zinc-500 transition-colors uppercase">
                            {subInfo}
                        </span>
                    )}
                </div>

                {sparklineData && sparklineData.length > 1 && (
                    <div className="flex-1 h-10 max-w-[120px] relative opacity-40 group-hover:opacity-100 transition-opacity duration-500">
                        {(() => {
                            const data = sparklineData!;
                            const maxVal = Math.max(...data) || 1;
                            const allZero = data.every(v => v === 0);
                            const points = data.map((d, i) => {
                                const x = (i / (data.length - 1)) * 100;
                                const y = allZero ? 40 : 40 - (d / maxVal) * 35;
                                return `${x} ${y}`;
                            }).join(' L ');

                            return (
                                <svg className="w-full h-full overflow-visible" viewBox="0 0 100 40" preserveAspectRatio="none">
                                    <defs>
                                        <linearGradient id={`spark-grad-${title}`} x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="0%" stopColor="currentColor" stopOpacity="0.25" />
                                            <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
                                        </linearGradient>
                                    </defs>
                                    <path
                                        d={`M 0 40 L ${points} L 100 40 Z`}
                                        fill={`url(#spark-grad-${title})`}
                                        className={cn(colors[color])}
                                    />
                                    <path
                                        d={`M ${points}`}
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="3"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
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
    trafficChange?: string;
    sessionsChange?: string;
}

export function NasObservabilityGrid({ stats, telemetryTrend, trafficChange = "0.0", sessionsChange = "0.0" }: NasObservabilityGridProps) {
    // Dynamic logic for color signaling
    const slaColor: 'success' | 'warning' | 'danger' =
        stats.availability >= 99.9 ? 'success' :
            stats.availability >= 98.0 ? 'warning' : 'danger';

    const alertColor: 'danger' | 'neutral' = stats.degraded > 0 ? 'danger' : 'neutral';

    return (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 bg-surface-0 border-b border-border-strong shadow-panel-soft">
            <TrendWidget
                title="Infrastructure_Inventory"
                value={stats.total.toLocaleString()}
                icon={<Activity />}
                color="neutral"
                subInfo={`${stats.online}/${stats.total} LIVE_NODES`}
            />
            <TrendWidget
                title="Telemetry_Throughput"
                value={stats.throughput}
                change={trafficChange}
                icon={<ArrowUpRight />}
                color="live"
                sparklineData={telemetryTrend?.traffic || [0, 0, 0, 0, 0]}
                subInfo="Aggregate_Bandwidth"
            />
            <TrendWidget
                title="Active_Concurrency"
                value={stats.sessions.toLocaleString()}
                change={sessionsChange}
                icon={<Users />}
                color="success"
                sparklineData={telemetryTrend?.sessions || [0, 0, 0, 0, 0]}
                subInfo="Live_Sessions"
            />
            <TrendWidget
                title="Operational_Degradation"
                value={stats.degraded.toString()}
                icon={<AlertCircle />}
                color={alertColor}
                subInfo="Incident_Reports"
            />
            <TrendWidget
                title="SLA_Integrity (24H)"
                value={`${stats.availability.toFixed(2)}%`}
                icon={<WaveSine />}
                color={slaColor}
                subInfo="Uptime_Compliance"
            />
        </div>
    );
}
