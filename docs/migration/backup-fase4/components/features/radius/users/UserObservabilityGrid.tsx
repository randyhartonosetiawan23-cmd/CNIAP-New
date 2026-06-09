// [2026-05-18] engineer@sistem.id
// CHANGE  : Standardized observability card background (bg-zinc-900), hover state (hover:bg-zinc-800), and grid container gaps with NasObservabilityGrid.
// REASON  : User request: complete visual parity across all RADIUS workspaces.
// IMPACT  : RADIUS Users observability grid card styles and layouts.
// REF     : NOC-OPERATIONAL-REDSIGN, FLAT-CARD-TELEMETRY-PARITY

"use client";

import React from 'react';
import { cn } from '@/lib/utils';
import {
    UserAccess as Identity,
    ArrowUpRight,
    UserMultiple as Users,
    Warning as AlertCircle,
    Locked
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
        success: 'text-emerald-400',
        info: 'text-amber-500',
        live: 'text-emerald-400',
        warning: 'text-amber-400',
        danger: 'text-rose-400',
        neutral: 'text-zinc-100'
    };

    const iconColors = {
        success: 'text-emerald-400/70',
        info: 'text-amber-500/70',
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
        <div className="bg-zinc-900 border border-zinc-800/40 rounded p-3 flex flex-col gap-8 hover:bg-zinc-800 transition-all">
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
                                const y = allZero ? 36 : 36 - (d / maxVal) * 32;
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
    return (
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 bg-zinc-950 gap-1.5 sm:gap-2 p-1.5 sm:p-0">
            <TrendWidget
                title="Identity Vault"
                value={stats.total.toLocaleString()}
                icon={<Identity />}
                color="neutral"
                subInfo={`${stats.active} Enabled / ${stats.total} Total`}
            />
            <TrendWidget
                title="Auth Success (24h)"
                value={stats.authSuccess.toLocaleString()}
                change={authChange}
                icon={<ArrowUpRight />}
                color="success"
                sparklineData={telemetryTrend?.auth || [0, 0, 0, 0, 0]}
            />
            <TrendWidget
                title="Concurrent Sessions"
                value={stats.online.toLocaleString()}
                change={activeChange}
                icon={<Users />}
                color="info"
                sparklineData={telemetryTrend?.active || [0, 0, 0, 0, 0]}
            />
            <TrendWidget
                title="Security Exceptions"
                value={stats.authFailure.toLocaleString()}
                icon={<AlertCircle />}
                color={stats.authFailure > 50 ? 'danger' : 'warning'}
                sparklineData={telemetryTrend?.failures || [0, 0, 0, 0, 0]}
                subInfo="Failed Attempts (24h)"
            />
            <TrendWidget
                title="Locked Accounts"
                value={stats.locked.toString()}
                icon={<Locked />}
                color={stats.locked > 0 ? 'danger' : 'neutral'}
                subInfo="Suspended Identities"
            />
        </div>
    );
}
