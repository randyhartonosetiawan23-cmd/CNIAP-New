// [2026-05-25] Codex
// CHANGE  : Tightened observability card geometry and spacing so the summary row reads as one coherent operational surface.
// REASON  : Make the KPI strip easier to scan without adding visual noise or decorative motion.
// IMPACT  : NasObservabilityGrid and TrendWidget card presentation.
// REF     : NAS-OBSERVABILITY-POLISH-2026-05-25

"use client";

import React from 'react';
import { cn } from '@/lib/utils';
import {
    BareMetalServer,
    UserMultiple as Users,
    ArrowUpRight,
    Warning as AlertCircle,
    Time
} from '@carbon/icons-react';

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

    const getChangeBadgeClass = (changeVal: string) => {
        const num = parseFloat(changeVal);
        if (num === 0) return "text-zinc-600 bg-zinc-950/30 border-zinc-800/20";
        if (num > 0) return "text-emerald-500 bg-emerald-500/5 border-emerald-500/10";
        // num < 0
        if (negativeIsBad) return "text-rose-500 bg-rose-500/5 border-rose-500/10";
        return "text-amber-500 bg-amber-500/5 border-amber-500/10";
    };

    return (
        <div className="flex min-h-[118px] flex-col gap-5 rounded border border-zinc-800/60 bg-zinc-900/80 p-3 transition-colors hover:border-zinc-700/80">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <span className={cn(
                        iconColors[color],
                        color === 'live' && "animate-heartbeat"
                    )}>
                        {React.cloneElement(icon as React.ReactElement, { size: 16 } as React.SVGProps<SVGSVGElement>)}
                    </span>
                    <span className="text-[10px] font-black uppercase tracking-[0.08em] text-zinc-400">
                        {title}
                    </span>
                </div>
                {change && (
                    <div className={cn(
                        "text-[9px] font-bold tabular-nums px-1.5 py-0.5 rounded border",
                        getChangeBadgeClass(change)
                    )}>
                        {parseFloat(change) > 0 ? '+' : ''}{change}%
                    </div>
                )}
            </div>

            <div className="flex items-end justify-between gap-5">
                <div className="flex flex-col gap-0.5">
                    <span className={cn("text-[22px] font-black tabular-nums leading-none tracking-tighter", color === 'neutral' ? 'text-zinc-100' : colors[color])}>
                        {value}
                    </span>
                    {subInfo && (
                        <span className="text-[9px] text-zinc-500 tabular-nums">
                            {subInfo}
                        </span>
                    )}
                </div>

                {sparklineData && sparklineData.length > 1 && (
                    <div className="flex-1 h-8 max-w-[88px] relative opacity-45">
                        {(() => {
                            const data = sparklineData!;
                            const maxVal = Math.max(...data) || 1;
                            const allZero = data.every(v => v === 0);
                            const points = data.map((d, i) => {
                                const x = (i / (data.length - 1)) * 100;
                                const y = allZero ? 36 : 36 - (d / maxVal) * 32; // safe 4px margins to prevent line clipping at top/bottom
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

    // Dynamic sessions color depending on active sessions count and trend drops
    const sessionsChangeNum = parseFloat(sessionsChange);
    const sessionsColor: 'success' | 'warning' | 'danger' | 'neutral' =
        stats.sessions === 0 && sessionsChangeNum < 0 ? 'danger' :
            sessionsChangeNum < 0 ? 'warning' :
                stats.sessions > 0 ? 'success' : 'neutral';

    // Dynamic traffic color depending on current throughput and trend drops
    const trafficChangeNum = parseFloat(trafficChange);
    const hasNoTraffic = stats.throughput.startsWith('0.0') || stats.throughput === '0 bps';
    const trafficColor: 'live' | 'warning' | 'danger' | 'neutral' =
        hasNoTraffic && trafficChangeNum < 0 ? 'danger' :
            trafficChangeNum < 0 ? 'warning' :
                !hasNoTraffic ? 'live' : 'neutral';

    return (
        <div className="grid grid-cols-2 gap-2 bg-zinc-950 p-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 sm:gap-2">
            <TrendWidget
                title="Total NAS Assets"
                value={stats.total.toLocaleString()}
                icon={<BareMetalServer />}
                color="neutral"
                subInfo={`${stats.online}/${stats.total} online`}
            />
            <TrendWidget
                title="Network Traffic"
                value={stats.throughput}
                change={trafficChange}
                negativeIsBad={true}
                icon={<ArrowUpRight />}
                color={trafficColor}
                sparklineData={telemetryTrend?.traffic || [0, 0, 0, 0, 0]}
            />
            <TrendWidget
                title="Active Sessions"
                value={stats.sessions.toLocaleString()}
                change={sessionsChange}
                negativeIsBad={true}
                icon={<Users />}
                color={sessionsColor}
                sparklineData={telemetryTrend?.sessions || [0, 0, 0, 0, 0]}
            />
            <TrendWidget
                title="Degraded Nodes"
                value={stats.degraded.toString()}
                icon={<AlertCircle />}
                color={alertColor}
            />
            <TrendWidget
                title="Current Reachability"
                value={`${stats.availability.toFixed(2)}%`}
                icon={<Time />}
                color={slaColor}
            />
        </div>
    );
}
