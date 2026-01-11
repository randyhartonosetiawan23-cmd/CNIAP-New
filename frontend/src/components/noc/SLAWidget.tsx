'use client';

/**
 * [NOC] SLA Widget - Campus NMS
 * 
 * SLA compliance visualization:
 * - Radial gauge with target
 * - Trend indicator
 * - History sparkline
 */

import { useMemo } from 'react';
import { GlassCard } from '@/components/ui/GlassCard';
import { CheckCircle2, AlertTriangle, XCircle, TrendingUp, TrendingDown } from 'lucide-react';

interface SLAWidgetProps {
    title: string;
    current: number; // Current SLA percentage (0-100)
    target: number; // Target SLA percentage
    trend?: number; // Change from last period
    history?: number[]; // Last N periods
    className?: string;
}

export function SLAWidget({
    title,
    current,
    target,
    trend,
    history = [],
    className = '',
}: SLAWidgetProps) {
    const status = useMemo(() => {
        if (current >= target) return 'met';
        if (current >= target - 2) return 'warning';
        return 'breach';
    }, [current, target]);

    const statusConfig = {
        met: { icon: CheckCircle2, color: 'text-emerald-400', bg: 'bg-emerald-500/10', label: 'SLA Met' },
        warning: { icon: AlertTriangle, color: 'text-amber-400', bg: 'bg-amber-500/10', label: 'At Risk' },
        breach: { icon: XCircle, color: 'text-red-400', bg: 'bg-red-500/10', label: 'SLA Breach' },
    };

    const config = statusConfig[status];
    const StatusIcon = config.icon;

    // Calculate gauge arc
    // const radius = 60;
    const strokeWidth = 10;
    // const circumference = 2 * Math.PI * radius;
    // const progress = (current / 100) * circumference;
    // const targetArc = (target / 100) * circumference;

    return (
        <GlassCard className={`p-6 ${className}`}>
            {/* Header */}
            <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-white">{title}</h3>
                <div className={`flex items-center gap-1 px-2 py-1 rounded-full text-xs font-bold ${config.bg} ${config.color}`}>
                    <StatusIcon className="w-3 h-3" />
                    {config.label}
                </div>
            </div>

            {/* Gauge */}
            <div className="relative flex justify-center my-4">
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
                        opacity="0.5"
                    />

                    {/* Progress Arc */}
                    <path
                        d="M 20 80 A 60 60 0 0 1 140 80"
                        fill="none"
                        stroke={status === 'met' ? '#34d399' : status === 'warning' ? '#fbbf24' : '#f87171'}
                        strokeWidth={strokeWidth}
                        strokeLinecap="round"
                        strokeDasharray={`${(current / 100) * (Math.PI * 60)} ${Math.PI * 60}`}
                    />
                </svg>

                {/* Center Value */}
                <div className="absolute inset-0 flex flex-col items-center justify-center pt-4">
                    <span className={`text-4xl font-black ${config.color}`}>
                        {current.toFixed(1)}%
                    </span>
                    <span className="text-xs text-gray-500">
                        Target: {target}%
                    </span>
                </div>
            </div>

            {/* Footer with Trend */}
            <div className="flex items-center justify-between pt-4 border-t border-white/5">
                {trend !== undefined && (
                    <div className={`flex items-center gap-1 text-sm ${trend >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                        {trend >= 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
                        {trend >= 0 ? '+' : ''}{trend.toFixed(2)}%
                    </div>
                )}

                {/* Mini Sparkline */}
                {history.length > 0 && (
                    <div className="flex items-end gap-0.5 h-6">
                        {history.slice(-10).map((v, i) => (
                            <div
                                key={i}
                                className={`w-1.5 rounded-t ${v >= target ? 'bg-emerald-400' : 'bg-red-400'}`}
                                style={{ height: `${Math.max(4, (v / 100) * 24)}px` }}
                            />
                        ))}
                    </div>
                )}
            </div>
        </GlassCard>
    );
}

export default SLAWidget;
