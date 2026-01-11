import { GlassCard } from '@/components/ui/GlassCard';
import type { LucideIcon} from 'lucide-react';
import { TrendingDown, TrendingUp, Minus } from 'lucide-react';
import React, { memo, useMemo } from 'react';

interface MetricTrend {
    value: number;
    direction: 'up' | 'down' | 'neutral';
    label: string;
}

interface MetricCardProps {
    title: string;
    value: string | number;
    unit?: string;
    trend?: MetricTrend;
    status?: 'normal' | 'warning' | 'critical' | 'info';
    icon: LucideIcon;
    aiInsight?: string;
    onClick?: () => void;
}

const STATUS_COLORS = {
    normal: 'text-emerald-400',
    warning: 'text-amber-400',
    critical: 'text-rose-500',
    info: 'text-blue-400'
} as const;

const STATUS_BG = {
    normal: 'bg-emerald-400/10 border-emerald-400/20',
    warning: 'bg-amber-400/10 border-amber-400/20',
    critical: 'bg-rose-500/10 border-rose-500/20',
    info: 'bg-blue-400/10 border-blue-400/20'
} as const;

function MetricCardComponent({
    title,
    value,
    unit,
    trend,
    status = 'normal',
    icon: Icon,
    aiInsight,
    onClick
}: MetricCardProps) {
    // Memoize computed values
    const cardClassName = useMemo(() =>
        `p-5 flex flex-col justify-between h-full min-h-[160px] cursor-pointer transition-all ${status !== 'normal' ? STATUS_BG[status] : ''}`,
        [status]
    );

    const variant = useMemo(() =>
        status === 'critical' ? 'neon' : status === 'info' ? 'glass' : 'solid',
        [status]
    );

    const trendClassName = useMemo(() => {
        if (!trend) return '';
        const color = trend.direction === 'up' ? 'text-emerald-400' :
            trend.direction === 'down' ? 'text-rose-400' : 'text-foreground-muted';
        return `flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-white/5 border border-white/5 ${color}`;
    }, [trend]);

    return (
        <GlassCard
            className={cardClassName}
            hoverEffect
            variant={variant}
            onClick={onClick}
        >
            <div className="flex justify-between items-start">
                <div className="p-2.5 rounded-xl bg-white/5 backdrop-blur-md border border-white/10">
                    <Icon className={`w-5 h-5 ${STATUS_COLORS[status]}`} />
                </div>
                {trend && (
                    <div className={trendClassName}>
                        {trend.direction === 'up' ? <TrendingUp className="w-3 h-3" /> :
                            trend.direction === 'down' ? <TrendingDown className="w-3 h-3" /> :
                                <Minus className="w-3 h-3" />}
                        <span>{trend.value}%</span>
                    </div>
                )}
            </div>

            <div className="mt-4">
                <p className="text-sm font-medium text-foreground-muted">{title}</p>
                <div className="flex items-baseline gap-1 mt-1">
                    <h3 className="text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-white/70">
                        {value}
                    </h3>
                    {unit && <span className="text-sm text-foreground-muted font-medium">{unit}</span>}
                </div>
            </div>

            {/* AI Micro-Insight */}
            {aiInsight && (
                <div className="mt-3 pt-3 border-t border-white/5 flex items-start gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-indigo-500 mt-1.5 animate-pulse shadow-[0_0_8px_rgba(99,102,241,0.6)]" />
                    <p className="text-xs text-indigo-300/80 leading-relaxed font-mono">
                        {aiInsight}
                    </p>
                </div>
            )}
        </GlassCard>
    );
}

export const MetricCard = memo(MetricCardComponent);

