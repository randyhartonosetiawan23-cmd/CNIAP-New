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
    change: string;
    isPositive: boolean;
    icon: React.ReactNode;
    color: 'success' | 'primary' | 'warning' | 'danger' | 'neutral';
    sparklineData: number[];
}

function TrendWidget({ title, value, change, isPositive, icon, color, sparklineData }: TrendWidgetProps) {
    const colors = {
        success: 'text-emerald-500',
        primary: 'text-emerald-500',
        warning: 'text-amber-500',
        danger: 'text-rose-500',
        neutral: 'text-zinc-500'
    };

    return (
        <div className="bg-zinc-900 border-r border-zinc-800 p-7 flex flex-col gap-5 hover:bg-zinc-800/50 transition-all last:border-r-0">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <span className={cn("text-zinc-400 opacity-80")}>
                        {React.cloneElement(icon as React.ReactElement, { size: 18 } as any)}
                    </span>
                    <span className="text-[13px] font-bold text-zinc-300 tracking-tight">
                        {title}
                    </span>
                </div>
                {change !== undefined && (
                    <div className={cn(
                        "text-[10px] font-bold tabular-nums px-1.5 py-0.5 rounded-sm border",
                        parseFloat(change) === 0 ? "text-zinc-500 bg-zinc-900/50 border-zinc-800/50" : 
                        isPositive ? "text-emerald-500 bg-emerald-500/10 border-emerald-500/20" : "text-rose-500 bg-rose-500/10 border-rose-500/20"
                    )}>
                        {parseFloat(change) > 0 ? '+' : ''}{change}%
                    </div>
                )}
            </div>

            <div className="flex items-end justify-between gap-6">
                <span className="text-[24px] font-bold tabular-nums text-zinc-200 leading-none tracking-tight">
                    {value}
                </span>
                
                <div className="flex-1 h-8 max-w-[100px] relative opacity-40">
                    <svg className="w-full h-full overflow-visible" viewBox="0 0 100 40" preserveAspectRatio="none">
                        <path
                            d={sparklineData.length > 1 
                                ? `M ${sparklineData.map((d, i) => `${(i / (sparklineData.length - 1)) * 100} ${40 - (d * 40)}`).join(' L ')}`
                                : `M 0 38 L 100 38`}
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            className={cn(colors[color])}
                        />
                    </svg>
                </div>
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
    return (
        <div className="grid grid-cols-2 lg:grid-cols-5 bg-zinc-900 border-b border-zinc-800">
            <TrendWidget 
                title="Registered Assets" 
                value={stats.total.toLocaleString()} 
                change="0.0" 
                isPositive={true} 
                icon={<Activity />} 
                color="neutral"
                sparklineData={telemetryTrend?.auth || [0, 0, 0, 0, 0]}
            />
            <TrendWidget 
                title="Current Load" 
                value={`${stats.throughput} Mbps`}
                change="0.0" 
                isPositive={true} 
                icon={<ArrowUpRight />} 
                color="success"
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
                title="System Alerts" 
                value={stats.degraded.toString()} 
                change="0.0" 
                isPositive={false} 
                icon={<AlertCircle />} 
                color="danger"
                sparklineData={telemetryTrend?.incidents || [0, 0, 0, 0, 0]}
            />
            <TrendWidget 
                title="SLA Availability" 
                value={`${stats.availability}%`} 
                change="0.0" 
                isPositive={true} 
                icon={<WaveSine />} 
                color="warning"
                sparklineData={telemetryTrend?.loss || [0.99, 0.99, 0.99, 0.99, 0.99]}
            />
        </div>
    );
}
