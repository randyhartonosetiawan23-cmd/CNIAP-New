// [2026-05-17] engineer@sistem.id
// CHANGE  : Unified grid background with page background (#0c0c0e) and eliminated bottom padding.
// REASON  : Satisfy user request ("hapus gap kebawah dan ganti warnya") to eliminate vertical page gaps and ensure consistent dashboard panel borders.
// IMPACT  : NAS Observability Grid background and margins.
// REF     : METRICS-GAP-REFINEMENT-FINAL

// [2026-05-17] engineer@sistem.id
// CHANGE  : Standardized border radius of modal dialogs, inputs, checkboxes, panels, buttons, and badges from rounded-sm/rounded-t-sm to rounded/rounded-t.
// REASON  : Satisfy "coba ke 2" (attempt 2 / round 2) design request for 4px level 2 rounding.
// IMPACT  : NAS operational view, forms, detail views, and bulk actions.
// REF     : BORDER-RADIUS-HARMONIZATION-2

// [2026-05-17] engineer@sistem.id
// CHANGE  : Swapped Activity pulse icon for BareMetalServer icon to represent total assets.
// REASON  : Satisfies user request ("kedua jangna pakai icon pulse sama sekali") to eliminate pulse icons.
// IMPACT  : NAS operational observability grid aesthetics.
// REF     : none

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
        <div className="bg-[#111113] border border-zinc-800/40 rounded p-3 flex flex-col gap-8 hover:bg-zinc-900 transition-all">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <span className={cn(
                        iconColors[color],
                        color === 'live' && "animate-heartbeat"
                     )}>
                        {React.cloneElement(icon as React.ReactElement, { size: 16 } as React.SVGProps<SVGSVGElement>)}
                    </span>
                    <span className="text-[11px] font-black text-zinc-400 tracking-tight">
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

            <div className="flex items-end justify-between gap-6">
                <div className="flex flex-col gap-0.5">
                    <span className={cn("text-[24px] font-black tabular-nums leading-none tracking-tighter", color === 'neutral' ? 'text-zinc-100' : colors[color])}>
                        {value}
                    </span>
                    {subInfo && (
                        <span className="text-[10px] text-zinc-500 tabular-nums">
                            {subInfo}
                        </span>
                    )}
                </div>

                {sparklineData && sparklineData.length > 1 && (
                    <div className="flex-1 h-7 max-w-[80px] relative opacity-40">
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
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 bg-[#0c0c0e] gap-2 border-b border-zinc-800/50">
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
                title="Availability (24h)"
                value={`${stats.availability.toFixed(2)}%`}
                icon={<Time />}
                color={slaColor}
            />
        </div>
    );
}
