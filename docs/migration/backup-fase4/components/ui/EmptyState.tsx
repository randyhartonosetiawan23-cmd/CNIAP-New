'use client';

import { motion } from 'framer-motion';
import { AlertCircle, Database, Lightbulb, RefreshCw, Ticket, Wifi, WifiOff } from 'lucide-react';
import React from 'react';
import { Button } from './Button';
import { cn } from '@/lib/utils';

// =============================================================================
// EMPTY STATE TYPES
// =============================================================================

export type EmptyStateType =
    | 'no-data'           // Default no data
    | 'no-traffic'        // No traffic/bandwidth data
    | 'no-sessions'       // No active sessions
    | 'no-alerts'         // No alerts (good state!)
    | 'no-devices'        // No devices connected
    | 'loading-data'      // Data is being loaded
    | 'connection-error'  // Failed to connect
    | 'awaiting-ingestion' // Waiting for data source
    | 'no-results'        // Search returned nothing
    | 'no-vouchers'       // No vouchers in batch
    | 'maintenance';      // System maintenance

interface EmptyStateConfig {
    icon: React.ReactNode;
    title: string;
    subtitle: string;
    hint?: string;
    action?: {
        label: string;
        onClick?: () => void;
    };
    isPositive?: boolean; // For states like "no alerts" which is good
}

// =============================================================================
// EMPTY STATE CONFIGURATIONS
// =============================================================================

const emptyStateConfigs: Record<EmptyStateType, EmptyStateConfig> = {
    'no-data': {
        icon: <Database className="w-12 h-12" />,
        title: 'No Data Available',
        subtitle: 'There is no data to display for this time range.',
        hint: 'Try selecting a different time range or check the data source.',
    },
    'no-traffic': {
        icon: <Wifi className="w-12 h-12" />,
        title: 'No Traffic Recorded',
        subtitle: 'No network traffic has been captured for this period.',
        hint: 'Waiting for NetFlow/SNMP data ingestion from NAS devices.',
        action: { label: 'Refresh Data' },
    },
    'no-sessions': {
        icon: <Wifi className="w-12 h-12" />,
        title: 'No Active Sessions',
        subtitle: 'There are currently no active user sessions.',
        hint: 'Sessions will appear when users authenticate via RADIUS.',
    },
    'no-alerts': {
        icon: <AlertCircle className="w-12 h-12" />,
        title: 'All Systems Operational',
        subtitle: 'No active alerts or warnings at this time.',
        hint: 'Last checked just now. Monitoring continues in real-time.',
        isPositive: true,
    },
    'no-devices': {
        icon: <WifiOff className="w-12 h-12" />,
        title: 'No Devices Connected',
        subtitle: 'No network devices are currently registered.',
        hint: 'Add NAS devices to start monitoring.',
        action: { label: 'Add Device' },
    },
    'loading-data': {
        icon: <RefreshCw className="w-12 h-12 animate-spin" />,
        title: 'Loading Data...',
        subtitle: 'Fetching the latest information from all sources.',
        hint: 'This usually takes a few seconds.',
    },
    'connection-error': {
        icon: <WifiOff className="w-12 h-12" />,
        title: 'Connection Error',
        subtitle: 'Unable to reach the data source.',
        hint: 'Check network connectivity or API status.',
        action: { label: 'Retry Connection' },
    },
    'awaiting-ingestion': {
        icon: <Database className="w-12 h-12" />,
        title: 'Awaiting Data Ingestion',
        subtitle: 'No accounting data received from NAS yet.',
        hint: 'Configure RADIUS accounting on your network devices.',
        action: { label: 'View Setup Guide' },
    },
    'no-results': {
        icon: <Database className="w-12 h-12" />,
        title: 'No Results Found',
        subtitle: 'Your search did not match any records.',
        hint: 'Try adjusting your filters or search terms.',
    },
    'no-vouchers': {
        icon: <Ticket className="w-12 h-12" />,
        title: 'No Vouchers Generated',
        subtitle: 'There are no vouchers in this batch or search.',
        hint: 'Create a new batch to start issuing connectivity tokens.',
    },
    'maintenance': {
        icon: <AlertCircle className="w-12 h-12" />,
        title: 'Scheduled Maintenance',
        subtitle: 'This feature is temporarily unavailable.',
        hint: 'Expected to be back online shortly.',
    },
};

// =============================================================================
// EMPTY STATE COMPONENT
// =============================================================================

interface EmptyStateProps {
    type?: EmptyStateType;
    title?: string;
    subtitle?: string;
    hint?: string;
    icon?: React.ReactNode;
    action?: {
        label: string;
        onClick?: () => void;
    };
    lastChecked?: Date;
    className?: string;
}

// =============================================================================
// EMPTY STATE COMPONENT
// =============================================================================

/**
 * EmptyState Component.
 *
 * Displayed when no data is available or an error occurred.
 */
export function EmptyState({
    type = 'no-data',
    title,
    subtitle,
    hint,
    icon,
    action,
    lastChecked,
    className = '',
}: EmptyStateProps) {
    const config = emptyStateConfigs[type] || emptyStateConfigs['no-data'];

    const displayTitle = title || config.title;
    const displaySubtitle = subtitle || config.subtitle;
    const displayHint = hint || config.hint;
    const displayIcon = icon || config.icon;
    const displayAction = action || config.action;
    const isPositive = config.isPositive;
    const isStatusState = type === 'loading-data' || type === 'connection-error' || type === 'awaiting-ingestion';

    const formatLastChecked = () => {
        if (!lastChecked) return null;
        const now = new Date();
        const diffSec = Math.floor((now.getTime() - lastChecked.getTime()) / 1000);

        if (diffSec < 5) return 'Just now';
        if (diffSec < 60) return `${diffSec} seconds ago`;
        if (diffSec < 3600) return `${Math.floor(diffSec / 60)} minutes ago`;
        return lastChecked.toLocaleTimeString();
    };

    return (
        <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className={cn(
                'surface-panel-soft flex flex-col items-center justify-center gap-2 px-6 py-14 text-center',
                className
            )}
            role={isStatusState ? 'status' : undefined}
            aria-live={isStatusState ? 'polite' : undefined}
        >
            {/* Icon */}
            <div className={cn('mb-4', isPositive ? 'text-success/70' : 'text-muted-foreground/70')}>
                {displayIcon}
            </div>

            {/* Title */}
            <h3 className={cn('mb-1 text-lg font-semibold', isPositive ? 'text-success' : 'text-foreground')}>
                {displayTitle}
            </h3>

            {/* Subtitle */}
            <p className="mb-2 max-w-md text-sm text-muted-foreground">
                {displaySubtitle}
            </p>

            {/* Hint */}
            {displayHint && (
                <p className="flex max-w-sm items-center gap-2 text-xs text-muted-foreground/90">
                    <Lightbulb className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                    {displayHint}
                </p>
            )}

            {/* Last Checked */}
            {lastChecked && (
                <p className="mt-2 text-xs text-muted-foreground">
                    Last checked: {formatLastChecked()}
                </p>
            )}

            {/* Action Button */}
            {displayAction && (
                <Button
                    variant="default"
                    size="sm"
                    onClick={displayAction.onClick}
                    className="mt-5"
                >
                    {displayAction.label}
                </Button>
            )}
        </motion.div>
    );
}

// =============================================================================
// METRIC CARD EMPTY STATE
// =============================================================================

interface MetricEmptyProps {
    label: string;
    reason?: string;
}

export function MetricEmpty({ label, reason = 'No data' }: MetricEmptyProps) {
    return (
        <div className="flex flex-col" title={label}>
            <span className="text-2xl font-bold text-gray-600">—</span>
            <span className="text-xs text-gray-500">{reason}</span>
        </div>
    );
}
