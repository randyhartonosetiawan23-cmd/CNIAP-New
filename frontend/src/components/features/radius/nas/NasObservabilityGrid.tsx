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
        monitored: number;
        online: number;
        offline: number;
        reachable: number;
        unreachable: number;
        unknown: number;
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
    slaSummary?: {
        total_nas: number;
        monitored_nas: number;
        within_sla_24h: number;
        within_sla_7d: number;
        within_sla_30d: number;
        breached_24h: number;
        breached_7d: number;
        breached_30d: number;
        overall_uptime_24h: number;
        overall_uptime_7d: number;
        overall_uptime_30d: number;
        sla_target_pct: number;
    } | null;
}

export function NasObservabilityGrid({ stats, telemetryTrend, trafficChange = "0.0", sessionsChange = "0.0", slaSummary = null }: NasObservabilityGridProps) {
    const safeStats = {
        total: stats.total ?? 0,
        monitored: stats.monitored ?? 0,
        online: stats.online ?? 0,
        offline: stats.offline ?? 0,
        reachable: stats.reachable ?? 0,
        unreachable: stats.unreachable ?? 0,
        unknown: stats.unknown ?? 0,
        degraded: stats.degraded ?? 0,
        sessions: stats.sessions ?? 0,
        throughput: stats.throughput ?? '0 bps',
        failedAuth: stats.failedAuth ?? 0,
        availability: stats.availability ?? 0,
    };

    // Dynamic logic for color signaling
    const slaColor: 'success' | 'warning' | 'danger' =
        safeStats.availability >= 99.9 ? 'success' :
            safeStats.availability >= 98.0 ? 'warning' : 'danger';

    // [2026-06-01] Codex
    // CHANGE  : Reframed the fourth KPI card around explicit unreachable nodes, with unknown counts kept secondary.
    // REASON  : Operators need the summary strip to reflect actual reachability failures without conflating them with degraded latency.
    // IMPACT  : NAS observability cards, severity color mapping, and screenshot-level semantic accuracy.
    // REF     : frontend/src/app/radius/nas/page.tsx
    const alertColor: 'danger' | 'warning' | 'neutral' =
        safeStats.unreachable > 0 ? 'danger' :
            safeStats.unknown > 0 ? 'warning' : 'neutral';

    // Dynamic sessions color depending on active sessions count and trend drops
    const sessionsChangeNum = parseFloat(sessionsChange);
    const sessionsColor: 'success' | 'warning' | 'danger' | 'neutral' =
        safeStats.sessions === 0 && sessionsChangeNum < 0 ? 'danger' :
            sessionsChangeNum < 0 ? 'warning' :
                safeStats.sessions > 0 ? 'success' : 'neutral';

    // Dynamic traffic color depending on current throughput and trend drops
    const trafficChangeNum = parseFloat(trafficChange);
    const hasNoTraffic = safeStats.throughput.startsWith('0.0') || safeStats.throughput === '0 bps';
    const trafficColor: 'live' | 'warning' | 'danger' | 'neutral' =
        hasNoTraffic && trafficChangeNum < 0 ? 'danger' :
            trafficChangeNum < 0 ? 'warning' :
                !hasNoTraffic ? 'live' : 'neutral';

    // Derive overall SLA badge for summary display
    const overallSlaPct = stats.availability ?? null;
    const slaBadge = overallSlaPct !== null
        ? (overallSlaPct >= 99.9 ? { label: 'Met', color: 'success' as const } : overallSlaPct >= 98.0 ? { label: 'At Risk', color: 'warning' as const } : { label: 'Violated', color: 'danger' as const })
        : { label: 'N/A', color: 'neutral' as const };

    const slaColorMap = {
        success: { text: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/20', bar: 'bg-emerald-500' },
        warning: { text: 'text-amber-400', bg: 'bg-amber-500/10', border: 'border-amber-500/20', bar: 'bg-amber-500' },
        danger: { text: 'text-rose-400', bg: 'bg-rose-500/10', border: 'border-rose-500/20', bar: 'bg-rose-500' },
        neutral: { text: 'text-zinc-400', bg: 'bg-zinc-800/40', border: 'border-zinc-800/20', bar: 'bg-zinc-600' },
    }[slaBadge.color];

    return (
        <>
        <div className="grid grid-cols-2 gap-2 bg-zinc-950 p-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 sm:gap-2">
            <TrendWidget
                title="Total NAS Assets"
                value={safeStats.total.toLocaleString()}
                icon={<BareMetalServer />}
                color="neutral"
                subInfo={`${safeStats.online}/${safeStats.monitored || 0} monitored online`}
            />
            <TrendWidget
                title="Network Traffic"
                value={safeStats.throughput}
                change={trafficChange}
                negativeIsBad={true}
                icon={<ArrowUpRight />}
                color={trafficColor}
                sparklineData={telemetryTrend?.traffic || [0, 0, 0, 0, 0]}
            />
            <TrendWidget
                title="Active Sessions"
                value={safeStats.sessions.toLocaleString()}
                change={sessionsChange}
                negativeIsBad={true}
                icon={<Users />}
                color={sessionsColor}
                sparklineData={telemetryTrend?.sessions || [0, 0, 0, 0, 0]}
            />
            <TrendWidget
                title="Unreachable Nodes"
                value={safeStats.unreachable.toString()}
                icon={<AlertCircle />}
                color={alertColor}
                subInfo={safeStats.unknown > 0 ? `${safeStats.unknown} unknown` : undefined}
            />
            <TrendWidget
                title="Current Reachability"
                value={`${safeStats.availability.toFixed(2)}%`}
                icon={<Time />}
                color={slaColor}
                subInfo={`${safeStats.reachable}/${safeStats.monitored || 0} monitored reachable`}
            />
        </div>
        {/* SLA Summary Row */}
        <div className="grid grid-cols-3 gap-2 bg-zinc-950 p-2 border-t border-zinc-900 sm:gap-2">
            <div className={cn("flex flex-col gap-1 rounded border p-3", slaColorMap.bg, slaColorMap.border)}>
                <span className="text-[9px] font-black uppercase tracking-wider text-zinc-400">SLA 24h</span>
                <span className={cn("text-[18px] font-black tabular-nums leading-none", slaColorMap.text)}>
                    {slaSummary?.overall_uptime_24h !== null && slaSummary?.overall_uptime_24h !== undefined ? `${slaSummary.overall_uptime_24h.toFixed(2)}%` : overallSlaPct !== null ? `${overallSlaPct.toFixed(2)}%` : 'N/A'}
                </span>
                <span className="text-[9px] text-zinc-500">
                    {slaSummary ? `${slaSummary.within_sla_24h}/${slaSummary.monitored_nas} within SLA` : '---'}
                </span>
            </div>
            <div className={cn("flex flex-col gap-1 rounded border p-3", slaColorMap.bg, slaColorMap.border)}>
                <span className="text-[9px] font-black uppercase tracking-wider text-zinc-400">SLA 7d</span>
                <span className={cn("text-[18px] font-black tabular-nums leading-none", slaColorMap.text)}>
                    {slaSummary?.overall_uptime_7d !== null && slaSummary?.overall_uptime_7d !== undefined ? `${slaSummary.overall_uptime_7d.toFixed(2)}%` : overallSlaPct !== null ? `${overallSlaPct.toFixed(2)}%` : 'N/A'}
                </span>
                <span className="text-[9px] text-zinc-500">
                    {slaSummary ? `${slaSummary.within_sla_7d}/${slaSummary.monitored_nas} within SLA` : '---'}
                </span>
            </div>
            <div className={cn("flex flex-col gap-1 rounded border p-3", slaColorMap.bg, slaColorMap.border)}>
                <span className="text-[9px] font-black uppercase tracking-wider text-zinc-400">SLA 30d</span>
                <span className={cn("text-[18px] font-black tabular-nums leading-none", slaColorMap.text)}>
                    {slaSummary?.overall_uptime_30d !== null && slaSummary?.overall_uptime_30d !== undefined ? `${slaSummary.overall_uptime_30d.toFixed(2)}%` : overallSlaPct !== null ? `${overallSlaPct.toFixed(2)}%` : 'N/A'}
                </span>
                <span className="text-[9px] text-zinc-500">
                    {slaSummary ? `${slaSummary.within_sla_30d}/${slaSummary.monitored_nas} within SLA` : '---'}
                </span>
            </div>
        </div>
        </>
    );
}
