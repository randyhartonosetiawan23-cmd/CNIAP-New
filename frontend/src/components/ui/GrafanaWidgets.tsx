'use client';

import type { ReactNode} from 'react';
import { useMemo } from 'react';
import { InfoTooltip } from './tooltip';

// =============================================================================
// MODERN GRAFANA-INSPIRED WIDGETS
// Premium, professional, and elegant UI components
// =============================================================================

// -----------------------------------------------------------------------------
// SPARKLINE CHART - Mini inline trend visualization
// -----------------------------------------------------------------------------

interface SparklineProps {
    data: number[];
    height?: number;
    width?: number;
    fillOpacity?: number;
    showDots?: boolean;
    animate?: boolean;
}

export function Sparkline({
    data,
    height = 40,
    width = 120,
    fillOpacity = 0.15,
    showDots = false,
    animate = true,
}: SparklineProps) {
    const path = useMemo(() => {
        if (data.length < 2) return '';
        const max = Math.max(...data);
        const min = Math.min(...data);
        const range = max - min || 1;

        const points = data.map((v, i) => {
            const x = (i / (data.length - 1)) * width;
            const y = height - ((v - min) / range) * height * 0.9 - height * 0.05;
            return `${x},${y}`;
        });

        return `M${points.join(' L')}`;
    }, [data, height, width]);

    const fillPath = useMemo(() => {
        if (data.length < 2) return '';
        return `${path} L${width},${height} L0,${height} Z`;
    }, [path, width, height, data.length]);

    const trend = data.length >= 2 ? data[data.length - 1] - data[0] : 0;
    const trendColor = trend >= 0 ? 'var(--color-success)' : 'var(--color-danger)';

    return (
        <svg
            width={width}
            height={height}
            className={animate ? 'animate-fade-in' : ''}
            style={{ overflow: 'visible' }}
        >
            {/* Gradient Fill */}
            <defs>
                <linearGradient id="sparkline-gradient" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor={trendColor} stopOpacity={fillOpacity} />
                    <stop offset="100%" stopColor={trendColor} stopOpacity={0} />
                </linearGradient>
            </defs>

            {/* Fill Area */}
            <path
                d={fillPath}
                fill="url(#sparkline-gradient)"
            />

            {/* Line */}
            <path
                d={path}
                fill="none"
                stroke={trendColor}
                strokeWidth={1.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{
                    filter: 'drop-shadow(0 0 3px ' + trendColor + ')',
                }}
            />

            {/* Latest Point */}
            {showDots && data.length > 0 && (
                <circle
                    cx={width}
                    cy={height - ((data[data.length - 1] - Math.min(...data)) / (Math.max(...data) - Math.min(...data) || 1)) * height * 0.9 - height * 0.05}
                    r={3}
                    fill={trendColor}
                    style={{
                        filter: 'drop-shadow(0 0 4px ' + trendColor + ')',
                    }}
                />
            )}
        </svg>
    );
}

// -----------------------------------------------------------------------------
// STAT PANEL - Grafana-style metric display with trend
// -----------------------------------------------------------------------------

interface StatPanelProps {
    title: string;
    value: string | number;
    subtitle?: string;
    trend?: number;
    trendLabel?: string;
    sparklineData?: number[];
    icon?: ReactNode;
    color?: 'primary' | 'success' | 'warning' | 'danger' | 'info';
    tooltip?: {
        title: string;
        content: string;
        detail?: string;
    };
}

export function StatPanel({
    title,
    value,
    subtitle,
    trend,
    trendLabel = 'vs last period',
    sparklineData,
    icon,
    color = 'primary',
    tooltip,
}: StatPanelProps) {
    const colors = {
        primary: 'var(--color-primary)',
        success: 'var(--color-success)',
        warning: 'var(--color-warning)',
        danger: 'var(--color-danger)',
        info: 'rgb(59, 130, 246)',
    };

    const accentColor = colors[color];

    return (
        <div
            className="relative group p-5 rounded-2xl transition-all duration-300 hover:scale-[1.02] hover:shadow-2xl"
            style={{
                background: 'linear-gradient(135deg, rgba(255,255,255,0.03) 0%, rgba(255,255,255,0.01) 100%)',
                backdropFilter: 'blur(20px)',
                border: '1px solid rgba(255,255,255,0.08)',
                boxShadow: '0 4px 30px rgba(0, 0, 0, 0.1), inset 0 1px 0 rgba(255,255,255,0.05)',
            }}
        >
            {/* Glow Effect */}
            <div
                className="absolute inset-0 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-300 -z-10"
                style={{
                    background: `radial-gradient(circle at 50% 0%, ${accentColor}15 0%, transparent 70%)`,
                }}
            />

            {/* Header */}
            <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                    {icon && (
                        <div
                            className="p-2 rounded-lg"
                            style={{ backgroundColor: `${accentColor}15`, color: accentColor }}
                        >
                            {icon}
                        </div>
                    )}
                    <span className="text-sm font-medium" style={{ color: 'var(--color-foreground-muted)' }}>
                        {title}
                    </span>
                    {tooltip && (
                        <InfoTooltip title={tooltip.title} content={tooltip.content} detail={tooltip.detail} />
                    )}
                </div>

                {trend !== undefined && (
                    <div
                        className="flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium"
                        style={{
                            backgroundColor: trend >= 0 ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                            color: trend >= 0 ? 'var(--color-success)' : 'var(--color-danger)',
                        }}
                    >
                        {trend >= 0 ? '↑' : '↓'} {Math.abs(trend).toFixed(1)}%
                    </div>
                )}
            </div>

            {/* Value */}
            <div className="flex items-end justify-between">
                <div>
                    <div
                        className="text-3xl font-bold tracking-tight"
                        style={{ color: 'var(--color-foreground)' }}
                    >
                        {value}
                    </div>
                    {subtitle && (
                        <div className="text-xs mt-1" style={{ color: 'var(--color-foreground-muted)' }}>
                            {subtitle}
                        </div>
                    )}
                    {trend !== undefined && trendLabel && (
                        <div className="text-xs mt-1" style={{ color: 'var(--color-foreground-muted)' }}>
                            {trendLabel}
                        </div>
                    )}
                </div>

                {sparklineData && sparklineData.length > 0 && (
                    <Sparkline data={sparklineData} showDots />
                )}
            </div>
        </div>
    );
}

// -----------------------------------------------------------------------------
// PROGRESS RING - Circular progress indicator
// -----------------------------------------------------------------------------

interface ProgressRingProps {
    value: number;
    max?: number;
    size?: number;
    strokeWidth?: number;
    color?: string;
    label?: string;
    sublabel?: string;
    showValue?: boolean;
}

export function ProgressRing({
    value,
    max = 100,
    size = 120,
    strokeWidth = 8,
    color = 'var(--color-primary)',
    label,
    sublabel,
    showValue = true,
}: ProgressRingProps) {
    const radius = (size - strokeWidth) / 2;
    const circumference = radius * 2 * Math.PI;
    const percentage = Math.min((value / max) * 100, 100);
    const strokeDashoffset = circumference - (percentage / 100) * circumference;

    // Dynamic color based on percentage
    const getColor = () => {
        if (percentage >= 90) return 'var(--color-danger)';
        if (percentage >= 70) return 'var(--color-warning)';
        return color;
    };

    return (
        <div className="relative inline-flex flex-col items-center justify-center">
            <svg width={size} height={size} className="-rotate-90">
                {/* Background Ring */}
                <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke="rgba(255,255,255,0.1)"
                    strokeWidth={strokeWidth}
                />

                {/* Progress Ring */}
                <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke={getColor()}
                    strokeWidth={strokeWidth}
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    style={{
                        transition: 'stroke-dashoffset 0.5s ease-out',
                        filter: `drop-shadow(0 0 6px ${getColor()})`,
                    }}
                />
            </svg>

            {/* Center Content */}
            <div className="absolute inset-0 flex flex-col items-center justify-center">
                {showValue && (
                    <span
                        className="text-2xl font-bold"
                        style={{ color: 'var(--color-foreground)' }}
                    >
                        {percentage.toFixed(0)}%
                    </span>
                )}
                {label && (
                    <span className="text-xs font-medium" style={{ color: getColor() }}>
                        {label}
                    </span>
                )}
                {sublabel && (
                    <span className="text-xs" style={{ color: 'var(--color-foreground-muted)' }}>
                        {sublabel}
                    </span>
                )}
            </div>
        </div>
    );
}

// -----------------------------------------------------------------------------
// STATUS INDICATOR - Live status with pulse animation
// -----------------------------------------------------------------------------

interface StatusIndicatorProps {
    status: 'online' | 'offline' | 'warning' | 'unknown';
    label?: string;
    size?: 'sm' | 'md' | 'lg';
    showPulse?: boolean;
}

export function StatusIndicator({
    status,
    label,
    size = 'md',
    showPulse = true,
}: StatusIndicatorProps) {
    const statusColors = {
        online: 'var(--color-success)',
        offline: 'var(--color-danger)',
        warning: 'var(--color-warning)',
        unknown: 'var(--color-foreground-muted)',
    };

    const dotSizes = { sm: 'w-2 h-2', md: 'w-3 h-3', lg: 'w-4 h-4' };
    const textSizes = { sm: 'text-xs', md: 'text-sm', lg: 'text-base' };

    const color = statusColors[status];

    return (
        <div className="flex items-center gap-2">
            <div className="relative">
                <div
                    className={`${dotSizes[size]} rounded-full`}
                    style={{ backgroundColor: color }}
                />
                {showPulse && status === 'online' && (
                    <div
                        className={`absolute inset-0 ${dotSizes[size]} rounded-full animate-ping`}
                        style={{ backgroundColor: color, opacity: 0.5 }}
                    />
                )}
            </div>
            {label && (
                <span className={`${textSizes[size]} capitalize`} style={{ color }}>
                    {label}
                </span>
            )}
        </div>
    );
}

// -----------------------------------------------------------------------------
// METRIC CARD - Single metric with comparison
// -----------------------------------------------------------------------------

interface MetricCardProps {
    title: string;
    value: string | number;
    previousValue?: string | number;
    unit?: string;
    icon?: ReactNode;
    color?: 'primary' | 'success' | 'warning' | 'danger';
    loading?: boolean;
}

export function MetricCard({
    title,
    value,
    previousValue,
    unit,
    icon,
    color = 'primary',
    loading = false,
}: MetricCardProps) {
    const colors = {
        primary: 'from-blue-500/20 to-indigo-500/20 border-blue-500/30',
        success: 'from-emerald-500/20 to-green-500/20 border-emerald-500/30',
        warning: 'from-amber-500/20 to-orange-500/20 border-amber-500/30',
        danger: 'from-red-500/20 to-rose-500/20 border-red-500/30',
    };

    const iconColors = {
        primary: 'text-blue-400 bg-blue-500/10',
        success: 'text-emerald-400 bg-emerald-500/10',
        warning: 'text-amber-400 bg-amber-500/10',
        danger: 'text-red-400 bg-red-500/10',
    };

    return (
        <div
            className={`relative overflow-hidden rounded-xl p-4 bg-gradient-to-br ${colors[color]} border backdrop-blur-xl transition-all hover:scale-[1.02]`}
        >
            {/* Background Glow */}
            <div className="absolute -top-12 -right-12 w-24 h-24 rounded-full blur-3xl opacity-30 bg-current" />

            <div className="flex items-start justify-between relative">
                <div>
                    <p className="text-xs font-medium uppercase tracking-wider mb-1" style={{ color: 'var(--color-foreground-muted)' }}>
                        {title}
                    </p>
                    {loading ? (
                        <div className="h-8 w-20 bg-white/10 rounded animate-pulse" />
                    ) : (
                        <p className="text-2xl font-bold" style={{ color: 'var(--color-foreground)' }}>
                            {value}
                            {unit && <span className="text-sm font-normal ml-1">{unit}</span>}
                        </p>
                    )}
                    {previousValue && (
                        <p className="text-xs mt-1" style={{ color: 'var(--color-foreground-muted)' }}>
                            Previously: {previousValue}{unit}
                        </p>
                    )}
                </div>

                {icon && (
                    <div className={`p-2.5 rounded-xl ${iconColors[color]}`}>
                        {icon}
                    </div>
                )}
            </div>
        </div>
    );
}

// -----------------------------------------------------------------------------
// HEAT MAP CELL - Single cell of a heat map
// -----------------------------------------------------------------------------

interface HeatMapCellProps {
    value: number;
    max: number;
    label?: string;
    onClick?: () => void;
    size?: number;
}

export function HeatMapCell({
    value,
    max,
    label,
    onClick,
    size = 24,
}: HeatMapCellProps) {
    const intensity = Math.min(value / max, 1);

    // Green gradient for low, yellow for medium, red for high
    const getColor = () => {
        if (intensity < 0.4) return `rgba(16, 185, 129, ${intensity + 0.1})`;
        if (intensity < 0.7) return `rgba(245, 158, 11, ${intensity + 0.1})`;
        return `rgba(239, 68, 68, ${intensity + 0.1})`;
    };

    return (
        <div
            onClick={onClick}
            className="rounded transition-all hover:scale-110 cursor-pointer"
            title={label || `Value: ${value}`}
            style={{
                width: size,
                height: size,
                backgroundColor: getColor(),
                boxShadow: intensity > 0.5 ? `0 0 8px ${getColor()}` : 'none',
            }}
        />
    );
}

// -----------------------------------------------------------------------------
// ACTIVITY TIMELINE - List of recent events
// -----------------------------------------------------------------------------

interface TimelineEvent {
    id: string;
    time: string;
    title: string;
    description?: string;
    type: 'info' | 'success' | 'warning' | 'error';
    icon?: ReactNode;
}

interface ActivityTimelineProps {
    events: TimelineEvent[];
    maxItems?: number;
}

export function ActivityTimeline({ events, maxItems = 5 }: ActivityTimelineProps) {
    const typeColors = {
        info: 'bg-blue-500',
        success: 'bg-emerald-500',
        warning: 'bg-amber-500',
        error: 'bg-red-500',
    };

    return (
        <div className="space-y-3">
            {events.slice(0, maxItems).map((event, index) => (
                <div key={event.id} className="flex gap-3 animate-fade-in" style={{ animationDelay: `${index * 50}ms` }}>
                    {/* Timeline Dot */}
                    <div className="flex flex-col items-center">
                        <div
                            className={`w-2.5 h-2.5 rounded-full ${typeColors[event.type]}`}
                            style={{ boxShadow: `0 0 8px var(--color-${event.type === 'error' ? 'danger' : event.type})` }}
                        />
                        {index < events.slice(0, maxItems).length - 1 && (
                            <div className="w-px h-full bg-gradient-to-b from-white/20 to-transparent" />
                        )}
                    </div>

                    {/* Content */}
                    <div className="flex-1 pb-3">
                        <div className="flex items-center justify-between">
                            <span className="text-sm font-medium" style={{ color: 'var(--color-foreground)' }}>
                                {event.title}
                            </span>
                            <span className="text-xs" style={{ color: 'var(--color-foreground-muted)' }}>
                                {event.time}
                            </span>
                        </div>
                        {event.description && (
                            <p className="text-xs mt-0.5" style={{ color: 'var(--color-foreground-muted)' }}>
                                {event.description}
                            </p>
                        )}
                    </div>
                </div>
            ))}
        </div>
    );
}
