'use client';

import { InfoTooltip } from './tooltip';
import { ArrowDown, ArrowUp, Minus } from 'lucide-react';

// =============================================================================
// SEMANTIC STATUS (Enterprise terminology)
// =============================================================================

export type SemanticStatus =
    | 'healthy'      // System operating normally
    | 'degraded'     // Partial issues
    | 'warning'      // Attention required
    | 'critical'     // Immediate action needed
    | 'offline'      // Not reachable
    | 'maintenance'  // Planned downtime
    | 'unknown';     // No data

interface StatusConfig {
    label: string;
    color: string;
    bgColor: string;
    borderColor: string;
    dotColor: string;
    description: string;
}

const statusConfigs: Record<SemanticStatus, StatusConfig> = {
    healthy: {
        label: 'Healthy',
        color: 'text-emerald-400',
        bgColor: 'bg-emerald-500/15',
        borderColor: 'border-emerald-500/30',
        dotColor: 'bg-emerald-400',
        description: 'System operating normally',
    },
    degraded: {
        label: 'Degraded',
        color: 'text-yellow-400',
        bgColor: 'bg-yellow-500/15',
        borderColor: 'border-yellow-500/30',
        dotColor: 'bg-yellow-400',
        description: 'Partial functionality affected',
    },
    warning: {
        label: 'Warning',
        color: 'text-amber-400',
        bgColor: 'bg-amber-500/15',
        borderColor: 'border-amber-500/30',
        dotColor: 'bg-amber-400',
        description: 'Attention required soon',
    },
    critical: {
        label: 'Critical',
        color: 'text-red-400',
        bgColor: 'bg-red-500/15',
        borderColor: 'border-red-500/30',
        dotColor: 'bg-red-400 animate-pulse',
        description: 'Immediate action required',
    },
    offline: {
        label: 'Offline',
        color: 'text-gray-400',
        bgColor: 'bg-gray-500/15',
        borderColor: 'border-gray-500/30',
        dotColor: 'bg-gray-400',
        description: 'Not reachable or powered off',
    },
    maintenance: {
        label: 'Maintenance',
        color: 'text-blue-400',
        bgColor: 'bg-blue-500/15',
        borderColor: 'border-blue-500/30',
        dotColor: 'bg-blue-400',
        description: 'Planned maintenance window',
    },
    unknown: {
        label: 'Unknown',
        color: 'text-gray-500',
        bgColor: 'bg-gray-600/15',
        borderColor: 'border-gray-600/30',
        dotColor: 'bg-gray-500',
        description: 'Status data unavailable',
    },
};

// =============================================================================
// STATUS INDICATOR (Dot + Label)
// =============================================================================

interface StatusIndicatorProps {
    status: SemanticStatus;
    showLabel?: boolean;
    pulse?: boolean;
    size?: 'sm' | 'md' | 'lg';
}

export function StatusIndicator({
    status,
    showLabel = true,
    pulse = false,
    size = 'md'
}: StatusIndicatorProps) {
    const config = statusConfigs[status];

    const dotSizes = { sm: 'w-1.5 h-1.5', md: 'w-2 h-2', lg: 'w-2.5 h-2.5' };
    const textSizes = { sm: 'text-xs', md: 'text-sm', lg: 'text-base' };

    const shouldPulse = pulse || status === 'critical';

    return (
        <InfoTooltip title={config.label} content={config.description}>
            <span className={`inline-flex items-center gap-2 ${config.color}`}>
                <span className={`${dotSizes[size]} rounded-full ${config.dotColor} ${shouldPulse ? 'animate-pulse' : ''}`} />
                {showLabel && <span className={textSizes[size]}>{config.label}</span>}
            </span>
        </InfoTooltip>
    );
}

// =============================================================================
// TREND INDICATOR (↑↓ with delta)
// =============================================================================

export type TrendDirection = 'up' | 'down' | 'stable';

interface TrendIndicatorProps {
    value: number;
    previousValue: number;
    suffix?: string;
    goodDirection?: 'up' | 'down'; // Which direction is good?
    showValue?: boolean;
}

export function TrendIndicator({
    value,
    previousValue,
    suffix = '%',
    goodDirection = 'up',
    showValue = true,
}: TrendIndicatorProps) {
    const delta = value - previousValue;
    const percentChange = previousValue !== 0
        ? Math.abs((delta / previousValue) * 100).toFixed(1)
        : '—';

    let direction: TrendDirection = 'stable';
    if (delta > 0) direction = 'up';
    else if (delta < 0) direction = 'down';

    const isGood = (direction === 'up' && goodDirection === 'up') ||
        (direction === 'down' && goodDirection === 'down');
    const isBad = (direction === 'up' && goodDirection === 'down') ||
        (direction === 'down' && goodDirection === 'up');

    const colorClass = isGood ? 'text-emerald-400' : isBad ? 'text-red-400' : 'text-gray-500';

    const Icon = direction === 'up' ? ArrowUp : direction === 'down' ? ArrowDown : Minus;

    if (direction === 'stable') {
        return (
            <span className="text-gray-500 text-sm flex items-center gap-1">
                <Minus className="w-3 h-3" />
                <span>No change</span>
            </span>
        );
    }

    return (
        <InfoTooltip
            title={`${direction === 'up' ? 'Increased' : 'Decreased'} from previous period`}
            content={`Previous: ${previousValue}${suffix} → Current: ${value}${suffix}`}
        >
            <span className={`flex items-center gap-1 text-sm ${colorClass}`}>
                <Icon className="w-3.5 h-3.5" />
                {showValue && <span>{percentChange}%</span>}
            </span>
        </InfoTooltip>
    );
}

// =============================================================================
// METRIC CARD WITH TREND
// =============================================================================

interface MetricWithTrendProps {
    label: string;
    value: string | number;
    previousValue?: number;
    currentNumericValue?: number;
    suffix?: string;
    status?: SemanticStatus;
    source?: string;
    lastUpdated?: Date;
    onClick?: () => void;
}

export function MetricWithTrend({
    label,
    value,
    previousValue,
    currentNumericValue,
    suffix = '',
    status,
    source,
    lastUpdated,
    onClick,
}: MetricWithTrendProps) {
    const hasClick = !!onClick;

    return (
        <div
            className={`p-4 rounded-xl border transition-all ${hasClick
                ? 'cursor-pointer hover:bg-white/5 hover:border-indigo-500/30'
                : ''
                }`}
            style={{
                backgroundColor: 'var(--color-card)',
                borderColor: 'var(--color-card-border)',
            }}
            onClick={onClick}
        >
            {/* Header */}
            <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-gray-400 uppercase tracking-wider">
                    {label}
                </span>
                {status && <StatusIndicator status={status} showLabel={false} size="sm" />}
            </div>

            {/* Value */}
            <div className="flex items-end gap-3">
                <span className="text-2xl font-bold text-white">
                    {value}{suffix}
                </span>
                {previousValue !== undefined && currentNumericValue !== undefined && (
                    <TrendIndicator
                        value={currentNumericValue}
                        previousValue={previousValue}
                    />
                )}
            </div>

            {/* Footer */}
            {(source || lastUpdated) && (
                <div className="mt-2 pt-2 border-t border-white/5 flex items-center justify-between text-xs text-gray-500">
                    {source && <span>Source: {source}</span>}
                    {lastUpdated && (
                        <span>Updated {lastUpdated.toLocaleTimeString()}</span>
                    )}
                </div>
            )}

            {/* Drill-down hint */}
            {hasClick && (
                <div className="mt-2 text-xs text-indigo-400 opacity-0 group-hover:opacity-100 transition-opacity">
                    Click to view details →
                </div>
            )}
        </div>
    );
}
