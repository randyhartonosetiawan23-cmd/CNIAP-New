// [2026-05-11] Antigravity
// CHANGE  : Created UserObservabilityGrid for Identity telemetry
// REASON  : Mirror NAS high-density trend visualization for real-time user monitoring
// IMPACT  : RADIUS Users operational monitoring UX
// REF     : NOC-OPERATIONAL-REDSIGN

"use client";

import React from 'react';
import { cn } from '@/lib/utils';
import {
    IconActivity as Activity,
    IconUsers as Users,
    IconArrowUpRight as ArrowUpRight,
    IconAlertCircle as AlertCircle,
    IconChartBar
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
        success: 'text-emerald-400', // Emerald: Healthy/Active
        info: 'text-blue-400',       // Blue: Metrics/Info
        live: 'text-emerald-400',    // Unified with health
        warning: 'text-amber-400',   // Amber: Warning
        danger: 'text-rose-400',     // Rose: Locked/Critical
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
        if (negativeIsBad) return "text-rose-500 bg-rose-500/5 border-rose-500/10";
        return "text-amber-500 bg-amber-500/5 border-amber-500/10";
    };

    return (
        <div className="bg-[#111113] border-r border-zinc-800/50 p-3 flex flex-col gap-8 hover:bg-zinc-900 transition-all last:border-r-0">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <span className={cn(
                        iconColors[color],
                        color === 'live' && "animate-heartbeat"
                    )}>
                        {React.cloneElement(icon as React.ReactElement, { size: 16 } as React.SVGProps<SVGSVGElement>)}
                    </span>
                    <span className="text-[11px] font-black text-zinc-400 tracking-tight uppercase">
                        {title}
                    </span>
                </div>
                {change && (
                    <div className={cn(
                        "text-[9px] font-bold tabular-nums px-1.5 py-0.5 rounded-sm border",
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
                        <span className="text-[10px] text-zinc-500 tabular-nums uppercase font-bold tracking-tighter">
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
                                const y = allZero ? 40 : 40 - (d / maxVal) * 35;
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

interface UserObservabilityGridProps {
    stats: {
        total: number;
        online: number;
        locked: number;
        active: number;
        authSuccess: number;
        authFailure: number;
        availability: number;
    };
    telemetryTrend?: {
        auth?: number[];
        active?: number[];
        failures?: number[];
    };
    authChange?: string;
    activeChange?: string;
}

export function UserObservabilityGrid({ stats, telemetryTrend, authChange = "0.0", activeChange = "0.0" }: UserObservabilityGridProps) {
    const lockedColor: 'danger' | 'neutral' = stats.locked > 0 ? 'danger' : 'neutral';

    return (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 bg-zinc-900 border-b border-zinc-800">
            <TrendWidget
                title="Identity Vault"
                value={stats.total.toLocaleString()}
                icon={<Activity />}
                color="neutral"
                subInfo={`${stats.active} enabled / ${stats.total} total`}
            />
            <TrendWidget
                title="Auth Success (24h)"
                value={stats.authSuccess.toLocaleString()}
                change={authChange}
                icon={<ArrowUpRight />}
                color="live"
                sparklineData={telemetryTrend?.auth || [0, 0, 0, 0, 0]}
            />
            <TrendWidget
                title="Concurrent Sessions"
                value={stats.online.toLocaleString()}
                change={activeChange}
                icon={<Users />}
                color="success"
                sparklineData={telemetryTrend?.active || [0, 0, 0, 0, 0]}
            />
            <TrendWidget
                title="Security Exceptions"
                value={stats.authFailure.toLocaleString()}
                icon={<AlertCircle />}
                color={stats.authFailure > 50 ? 'danger' : 'warning'}
                sparklineData={telemetryTrend?.failures || [0, 0, 0, 0, 0]}
                subInfo="Failed attempts (24h)"
            />
            <TrendWidget
                title="Locked Accounts"
                value={stats.locked.toString()}
                icon={<IconChartBar />}
                color={lockedColor}
                subInfo="Suspended identities"
            />
        </div>
    );
}
