'use client';

/**
 * [NOC] SLA Widget - CNIAP Enterprise
 * 
 * SLA compliance visualization:
 * - Radial gauge with target
 * - Trend indicator
 * - History sparkline
 * 
 * Refactored to use BaseWidget for visual consistency.
 */

import { useMemo } from 'react';
import { BaseWidget } from '@/components/widgets/base/BaseWidget';
import { CheckCircle2, AlertTriangle, XCircle, TrendingUp, TrendingDown } from 'lucide-react';
import type { BaseWidgetProps, WidgetState } from '@/types/widget-base';

interface SLAWidgetProps extends Partial<BaseWidgetProps> {
    title: string;
    current: number; // Current SLA percentage (0-100)
    target: number; // Target SLA percentage
    trend?: number; // Change from last period
    history?: number[]; // Last N periods
    className?: string;
    loading?: boolean;
}

export function SLAWidget({
    title,
    current,
    target,
    trend,
    history = [],
    className = '',
    loading = false,
    ...baseProps
}: SLAWidgetProps) {
    const status = useMemo(() => {
        if (current >= target) return 'met';
        if (current >= target - 2) return 'warning';
        return 'breach';
    }, [current, target]);

    const statusConfig = {
        met: { icon: CheckCircle2, color: 'text-emerald-400', bg: 'bg-[rgba(16,185,129,0.1)]', label: 'SLA Met', scheme: 'success' },
        warning: { icon: AlertTriangle, color: 'text-amber-400', bg: 'bg-amber-500/10', label: 'At Risk', scheme: 'warning' },
        breach: { icon: XCircle, color: 'text-rose-400', bg: 'bg-[rgba(244,63,94,0.1)]', label: 'SLA Breach', scheme: 'danger' },
    };

    const config = statusConfig[status];
    const StatusIcon = config.icon;

    // Calculate gauge arc
    // const radius = 60;
    const strokeWidth = 10;
    // const circumference = 2 * Math.PI * radius;
    // const progress = (current / 100) * circumference;
    // const targetArc = (target / 100) * circumference;

    // Construct a pseudo-state for BaseWidget
    const widgetState: WidgetState = {
        status: loading ? 'loading' : 'idle',
        lastUpdated: new Date()
    };

    return (
        <BaseWidget
            id={`sla-${title.toLowerCase().replace(/\s+/g, '-')}`}
            title={title}
            {...baseProps}
            className={className}
            state={widgetState}
            config={{
                ...baseProps.config,
                category: 'system',
                colorScheme: config.scheme as 'success' | 'warning' | 'danger',
                showFooter: false
            }}
            action={
                <div className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${config.bg} ${config.color} border border-[rgba(255,255,255,0.05)]`}>
                    <StatusIcon className="w-3 h-3" />
                    {config.label}
                </div>
            }
        >
            <div className="flex flex-col h-full justify-between pt-2">
                {/* Gauge */}
                <div className="relative flex justify-center flex-1 items-center">
                    <svg width={160} height={100} viewBox="0 0 160 100">
                        {/* Background Arc */}
                        <path
                            d="M 20 80 A 60 60 0 0 1 140 80"
                            fill="none"
                            stroke="rgba(255,255,255,0.1)"
                            strokeWidth={strokeWidth}
                            strokeLinecap="round"
                        />

                        {/* Target Marker */}
                        <circle
                            cx={80 + Math.cos((Math.PI * (1 - target / 100))) * 60}
                            cy={80 - Math.sin((Math.PI * (target / 100))) * 60}
                            r="4"
                            fill="white"
                            opacity={0.5}
                        />

                        {/* Progress Arc */}
                        <path
                            d="M 20 80 A 60 60 0 0 1 140 80"
                            fill="none"
                            stroke={status === 'met' ? '#34d399' : status === 'warning' ? '#fbbf24' : '#f43f5e'}
                            strokeWidth={strokeWidth}
                            strokeLinecap="round"
                            strokeDasharray={`${(current / 100) * (Math.PI * 60)} ${Math.PI * 60}`}
                        />
                    </svg>

                    {/* Center Value */}
                    <div className="absolute inset-0 flex flex-col items-center justify-center pt-8">
                        <span className={`text-3xl font-black ${config.color}`}>
                            {current.toFixed(1)}%
                        </span>
                        <span className="text-[10px] text-gray-500 uppercase tracking-widest font-semibold opacity-[0.7]">
                            Target: {target}%
                        </span>
                    </div>
                </div>

                {/* Footer with Trend */}
                <div className="flex items-center justify-between pt-4 mt-2 border-t border-[rgba(255,255,255,0.05)]">
                    {trend !== undefined && (
                        <div className={`flex items-center gap-1 text-xs font-medium ${trend >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {trend >= 0 ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                            {trend >= 0 ? '+' : ''}{trend.toFixed(2)}%
                        </div>
                    )}

                    {/* Mini Sparkline */}
                    {history.length > 0 && (
                        <div className="flex items-end gap-0.5 h-5">
                            {history.slice(-10).map((v, i) => (
                                <div
                                    key={i}
                                    className={`w-1 rounded-t-sm ${v >= target ? 'bg-[rgba(16,185,129,0.5)]' : 'bg-[rgba(244,63,94,0.5)]'}`}
                                    style={{ height: `${Math.max(4, ((v - 80) / 20) * 20)}px` }} // Scale focused on 80-100 range
                                />
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </BaseWidget>
    );
}

export default SLAWidget;
