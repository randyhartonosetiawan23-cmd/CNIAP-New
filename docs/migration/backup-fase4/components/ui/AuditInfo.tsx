'use client';

import { InfoTooltip } from './Tooltip';
import { Database, Radio, Activity, Clock, User } from 'lucide-react';

// =============================================================================
// DATA SOURCE TYPES
// =============================================================================

export type DataSource =
    | 'radius'      // RADIUS authentication data
    | 'netflow'     // NetFlow traffic data
    | 'snmp'        // SNMP polling data
    | 'zabbix'      // Zabbix monitoring data
    | 'syslog'      // Syslog data
    | 'api'         // API endpoint
    | 'local'       // Local database
    | 'cache';      // Cached data

interface DataSourceConfig {
    label: string;
    icon: typeof Database;
    color: string;
    description: string;
}

const dataSourceConfigs: Record<DataSource, DataSourceConfig> = {
    radius: {
        label: 'RADIUS',
        icon: Radio,
        color: 'text-purple-400',
        description: 'RADIUS accounting/authentication data',
    },
    netflow: {
        label: 'NetFlow',
        icon: Activity,
        color: 'text-cyan-400',
        description: 'NetFlow v5/v9 traffic data',
    },
    snmp: {
        label: 'SNMP',
        icon: Database,
        color: 'text-emerald-400',
        description: 'SNMP polling data from network devices',
    },
    zabbix: {
        label: 'Zabbix',
        icon: Activity,
        color: 'text-red-400',
        description: 'Zabbix monitoring integration',
    },
    syslog: {
        label: 'Syslog',
        icon: Database,
        color: 'text-amber-400',
        description: 'Syslog messages from devices',
    },
    api: {
        label: 'API',
        icon: Database,
        color: 'text-blue-400',
        description: 'REST API data',
    },
    local: {
        label: 'Database',
        icon: Database,
        color: 'text-gray-400',
        description: 'Local PostgreSQL database',
    },
    cache: {
        label: 'Cached',
        icon: Clock,
        color: 'text-warning',
        description: 'Cached data (may not be real-time)',
    },
};

// =============================================================================
// DATA SOURCE BADGE
// =============================================================================

interface DataSourceBadgeProps {
    source: DataSource;
    showLabel?: boolean;
    size?: 'sm' | 'md';
}

export function DataSourceBadge({ source, showLabel = true, size = 'sm' }: DataSourceBadgeProps) {
    const config = dataSourceConfigs[source];
    const Icon = config.icon;

    const sizeClasses = {
        sm: 'text-xs px-1.5 py-0.5 gap-1',
        md: 'text-sm px-2 py-1 gap-1.5',
    };
    const iconSizes = { sm: 'w-3 h-3', md: 'w-4 h-4' };

    return (
        <InfoTooltip title={`Data Source: ${config.label}`} content={config.description}>
            <span className={`inline-flex items-center ${sizeClasses[size]} rounded-none bg-surface-2/40 border border-border ${config.color}`}>
                <Icon className={iconSizes[size]} />
                {showLabel && <span className="font-bold tracking-tight uppercase text-[9px]">{config.label}</span>}
            </span>
        </InfoTooltip>
    );
}

// =============================================================================
// LAST MODIFIED INDICATOR (Auditability)
// =============================================================================

interface LastModifiedByProps {
    username: string;
    timestamp: Date;
    action?: string;
}

export function LastModifiedBy({ username, timestamp, action = 'Modified' }: LastModifiedByProps) {
    const formatTimeAgo = () => {
        const now = new Date();
        const diffMs = now.getTime() - timestamp.getTime();
        const diffSec = Math.floor(diffMs / 1000);
        const diffMin = Math.floor(diffSec / 60);
        const diffHour = Math.floor(diffMin / 60);
        const diffDay = Math.floor(diffHour / 24);

        if (diffSec < 60) return 'just now';
        if (diffMin < 60) return `${diffMin}m ago`;
        if (diffHour < 24) return `${diffHour}h ago`;
        if (diffDay < 7) return `${diffDay}d ago`;
        return timestamp.toLocaleDateString();
    };

    return (
        <InfoTooltip
            title={`${action} by ${username}`}
            content={timestamp.toLocaleString()}
        >
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-foreground-muted">
                <User className="w-3 h-3" />
                <span className="text-foreground-secondary">{username}</span>
                <span className="text-border-strong mx-0.5">•</span>
                <span>{formatTimeAgo()}</span>
            </span>
        </InfoTooltip>
    );
}

// =============================================================================
// TIMESTAMP BADGE
// =============================================================================

interface TimestampBadgeProps {
    timestamp: Date;
    label?: string;
    showRelative?: boolean;
}

export function TimestampBadge({ timestamp, label, showRelative = true }: TimestampBadgeProps) {
    const formatTimeAgo = () => {
        const now = new Date();
        const diffMs = now.getTime() - timestamp.getTime();
        const diffSec = Math.floor(diffMs / 1000);

        if (diffSec < 5) return 'just now';
        if (diffSec < 60) return `${diffSec}s ago`;
        if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
        if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
        return timestamp.toLocaleDateString();
    };

    return (
        <InfoTooltip
            title={label || 'Timestamp'}
            content={timestamp.toLocaleString()}
        >
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-foreground-muted">
                <Clock className="w-3 h-3" />
                {showRelative ? formatTimeAgo() : timestamp.toLocaleTimeString()}
            </span>
        </InfoTooltip>
    );
}
