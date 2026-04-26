'use client';

import { InfoTooltip } from './Tooltip';

// =============================================================================
// SEVERITY TYPES (Enterprise standard)
// =============================================================================

export type Severity = 'unknown' | 'info' | 'low' | 'medium' | 'high' | 'critical' | 'resolved';

interface SeverityConfig {
    label: string;
    shortLabel: string;
    color: string;
    bgColor: string;
    borderColor: string;
    description: string;
}

const severityConfigs: Record<Severity, SeverityConfig> = {
    info: {
        label: 'Information',
        shortLabel: 'Info',
        color: 'text-blue-400',
        bgColor: 'bg-blue-500/15',
        borderColor: 'border-blue-500/30',
        description: 'Informational event, no action required',
    },
    low: {
        label: 'Low',
        shortLabel: 'Low',
        color: 'text-sky-400',
        bgColor: 'bg-[rgba(14,165,233,0.15)]',
        borderColor: 'border-[rgba(14,165,233,0.3)]',
        description: 'Minor issue, can be addressed during regular maintenance',
    },
    medium: {
        label: 'Medium',
        shortLabel: 'Med',
        color: 'text-yellow-400',
        bgColor: 'bg-yellow-500/15',
        borderColor: 'border-yellow-500/30',
        description: 'Moderate issue, should be addressed within 24 hours',
    },
    high: {
        label: 'High',
        shortLabel: 'High',
        color: 'text-orange-400',
        bgColor: 'bg-orange-500/15',
        borderColor: 'border-orange-500/30',
        description: 'Significant issue, requires prompt attention',
    },
    critical: {
        label: 'Critical',
        shortLabel: 'Crit',
        color: 'text-red-400',
        bgColor: 'bg-red-500/15',
        borderColor: 'border-red-500/30',
        description: 'Critical issue, immediate action required',
    },
    resolved: {
        label: 'Resolved',
        shortLabel: 'OK',
        color: 'text-emerald-400',
        bgColor: 'bg-[rgba(16,185,129,0.15)]',
        borderColor: 'border-[rgba(16,185,129,0.3)]',
        description: 'Issue has been resolved',
    },
    unknown: {
        label: 'Unknown',
        shortLabel: 'Unk',
        color: 'text-gray-400',
        bgColor: 'bg-[rgba(107,114,128,0.15)]',
        borderColor: 'border-[rgba(107,114,128,0.3)]',
        description: 'Severity not yet classified',
    },
};

// =============================================================================
// SEVERITY BADGE COMPONENT
// =============================================================================

interface SeverityBadgeProps {
    severity: Severity;
    showTooltip?: boolean;
    size?: 'sm' | 'md' | 'lg';
    pulse?: boolean;
    count?: number;
}

export function SeverityBadge({
    severity,
    showTooltip = true,
    size = 'md',
    pulse = false,
    count,
}: SeverityBadgeProps) {
    const config = severityConfigs[severity];

    const sizeClasses = {
        sm: 'px-1.5 py-0.5 text-xs',
        md: 'px-2.5 py-1 text-sm',
        lg: 'px-3 py-1.5 text-sm',
    };

    const badge = (
        <span
            className={`
                inline-flex items-center gap-1.5 font-medium rounded-lg border
                ${config.bgColor} ${config.borderColor} ${config.color}
                ${sizeClasses[size]}
                ${pulse ? 'animate-pulse' : ''}
            `}
        >
            {(severity === 'critical' || severity === 'high') && (
                <span className={`w-1.5 h-1.5 rounded-full bg-current ${pulse ? '' : 'animate-pulse-subtle'}`} />
            )}
            {config.shortLabel}
            {count !== undefined && count > 0 && (
                <span className="ml-1 px-1.5 py-0.5 bg-[rgba(255,255,255,0.1)] rounded text-xs">
                    {count}
                </span>
            )}
        </span>
    );

    if (!showTooltip) return badge;

    return (
        <InfoTooltip
            title={config.label}
            content={config.description}
        >
            {badge}
        </InfoTooltip>
    );
}

// =============================================================================
// SEVERITY INDICATOR (Minimal version)
// =============================================================================

interface SeverityIndicatorProps {
    severity: Severity;
    size?: number;
}

export function SeverityIndicator({ severity, size = 8 }: SeverityIndicatorProps) {
    const config = severityConfigs[severity];

    return (
        <InfoTooltip title={config.label} content={config.description}>
            <span
                className={`inline-block rounded-full ${config.color.replace('text-', 'bg-')}`}
                style={{ width: size, height: size }}
            />
        </InfoTooltip>
    );
}

// =============================================================================
// SEVERITY SUMMARY (For dashboard headers)
// =============================================================================

interface SeveritySummaryProps {
    counts: Partial<Record<Severity, number>>;
}

export function SeveritySummary({ counts }: SeveritySummaryProps) {
    const orderedSeverities: Severity[] = ['critical', 'high', 'medium', 'low', 'info', 'unknown'];

    return (
        <div className="flex items-center gap-2">
            {orderedSeverities.map(severity => {
                const count = counts[severity] || 0;
                if (count === 0) return null;

                return (
                    <SeverityBadge
                        key={severity}
                        severity={severity}
                        count={count}
                        size="sm"
                        pulse={severity === 'critical'}
                    />
                );
            })}
            {Object.values(counts).every(c => !c || c === 0) && (
                <span className="text-sm text-emerald-400 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    All Clear
                </span>
            )}
        </div>
    );
}
