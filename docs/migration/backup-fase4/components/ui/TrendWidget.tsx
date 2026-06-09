// [2026-05-14] Antigravity
// CHANGE  : Created reusable TrendWidget for high-density NOC telemetry
// REASON  : Consistency and anti-redundancy across operational dashboards
// IMPACT  : All observability grids (NAS, RADIUS, Policy)
// REF     : NOC-OPERATIONAL-REDSIGN, WINBOX-UX-REDESIGN

"use client";

import React from 'react';
import { cn } from '@/lib/utils';

export interface TrendWidgetProps {
    title: string;
    value: string | number;
    unit?: string;
    trend?: number;
    negativeIsBad?: boolean;
    icon: React.ReactNode;
    loading?: boolean;
    data?: number[];
    description?: string;
    color?: 'success' | 'info' | 'live' | 'warning' | 'danger' | 'neutral';
}

export function TrendWidget({ 
    title, 
    value, 
    unit,
    trend, 
    negativeIsBad = true, 
    icon, 
    loading,
    data, 
    description,
    color = 'neutral'
}: TrendWidgetProps) {
    const colors = {
        success: 'text-emerald-400',
        info: 'text-blue-400',
        live: 'text-emerald-400',
        warning: 'text-amber-400',
        danger: 'text-rose-400',
        neutral: 'text-zinc-100'
    };

    const iconColors = {
        success: 'text-emerald-400/70',
        info: 'text-blue-400/70',
        live: 'text-emerald-400/70',
        warning: 'text-amber-400/70',
        danger: 'text-rose-400/70',
        neutral: 'text-zinc-500/70'
    };

    const getTrendClass = (t: number) => {
        if (t === 0) return "text-zinc-600 bg-zinc-950/30 border-zinc-800/20";
        if (t > 0) return "text-emerald-500 bg-emerald-500/5 border-emerald-500/10";
        if (negativeIsBad) return "text-rose-500 bg-rose-500/5 border-rose-500/10";
        return "text-amber-500 bg-amber-500/5 border-amber-500/10";
    };

    // [2026-05-17] engineer@sistem.id
    // CHANGE  : Restored contiguous high-density structure to TrendWidget cells without standalone borders.
    //           Internal indicators like the trend badge now use rounded-[2px] for micro-precision.
    // REASON  : User requested no gap separations to preserve the solid, dense, unified console bar.
    // IMPACT  : All telemetry dashboards utilizing the TrendWidget component.
    if (loading) {
        return (
            <div className="bg-[#111113] p-4 flex flex-col gap-8 animate-pulse border border-zinc-800/50 rounded-[4px] shadow-md">
                <div className="flex items-center justify-between">
                    <div className="h-4 w-24 bg-zinc-800 rounded-[2px]" />
                </div>
                <div className="flex items-end justify-between">
                    <div className="h-8 w-16 bg-zinc-800 rounded-[2px]" />
                    <div className="h-6 w-16 bg-zinc-800 rounded-[2px]" />
                </div>
            </div>
        );
    }

    return (
        <div className="bg-[#111113] p-4 flex flex-col gap-8 border border-zinc-800/50 rounded-[4px] shadow-md hover:bg-[#151517] hover:border-zinc-700/60 hover:shadow-lg transition-all duration-300">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <span className={cn(iconColors[color])}>
                        {icon}
                    </span>
                    <span className="text-[11px] font-black text-zinc-400 tracking-tight">
                        {title}
                    </span>
                </div>
                {trend !== undefined && (
                    <div className={cn(
                        "text-[9px] font-bold tabular-nums px-1.5 py-0.5 rounded-[2px] border",
                        getTrendClass(trend)
                    )}>
                        {trend > 0 ? '+' : ''}{trend}%
                    </div>
                )}
            </div>

            <div className="flex items-end justify-between gap-6">
                <div className="flex flex-col gap-0.5">
                    <div className="flex items-baseline gap-1.5">
                        <span className={cn("text-[26px] font-black tabular-nums leading-none tracking-tighter", color === 'neutral' ? 'text-zinc-100' : colors[color])}>
                            {value}
                        </span>
                        {unit && (
                            <span className="text-[10px] font-bold text-zinc-600 tracking-tight">
                                {unit}
                            </span>
                        )}
                    </div>
                    {description && (
                        <span className="text-[10px] text-zinc-500 tabular-nums font-bold tracking-tight mt-1">
                            {description}
                        </span>
                    )}
                </div>

                {data && data.length > 1 && (
                    <div className="flex-1 h-8 max-w-[100px] relative opacity-40">
                        {(() => {
                            const rawMax = Math.max(...data);
                            // Minimum scale floor of 5 to prevent tiny noise from looking like peaks
                            const scaleMax = Math.max(rawMax, 5); 
                            const allZero = data.every(v => v === 0);
                            
                            const points = data.map((d, i) => {
                                const x = (i / (data.length - 1)) * 100;
                                // If all zero, stay at bottom (40). Otherwise, scale relative to scaleMax.
                                const y = allZero ? 40 : 40 - (d / scaleMax) * 35;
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
