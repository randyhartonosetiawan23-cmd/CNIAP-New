"use client";

/**
 * CNIAP Feature Status Indicator
 * Marks features with their operational status
 *
 * Status types:
 * - Active: Feature is fully operational
 * - Partial: Feature works but with limitations
 * - Disabled: Feature is turned off
 * - Experimental: Feature is in testing
 * - Deprecated: Feature will be removed
 * - Coming Soon: Feature not yet available
 */

import { cn } from "@/lib/utils";
import {
    AlertTriangle,
    Ban,
    CheckCircle2,
    Clock,
    FlaskConical,
    HelpCircle,
    Minus,
    Sparkles
} from "lucide-react";
import React from "react";

// =============================================================================
// TYPES
// =============================================================================

export type FeatureStatus =
    | "active"
    | "partial"
    | "disabled"
    | "experimental"
    | "deprecated"
    | "coming-soon"
    | "beta";

// =============================================================================
// CONFIGURATION
// =============================================================================

const statusConfig: Record<FeatureStatus, {
    label: string;
    icon: React.ElementType;
    color: string;
    bgColor: string;
    borderColor: string;
    description: string;
}> = {
    active: {
        label: "Active",
        icon: CheckCircle2,
        color: "text-emerald-400",
        bgColor: "bg-[rgba(16,185,129,0.1)]",
        borderColor: "border-[rgba(16,185,129,0.3)]",
        description: "Feature is fully operational",
    },
    partial: {
        label: "Partial",
        icon: Minus,
        color: "text-amber-400",
        bgColor: "bg-amber-500/10",
        borderColor: "border-amber-500/30",
        description: "Feature works with some limitations",
    },
    disabled: {
        label: "Disabled",
        icon: Ban,
        color: "text-gray-400",
        bgColor: "bg-[rgba(107,114,128,0.1)]",
        borderColor: "border-[rgba(107,114,128,0.3)]",
        description: "Feature is currently disabled",
    },
    experimental: {
        label: "Experimental",
        icon: FlaskConical,
        color: "text-purple-400",
        bgColor: "bg-purple-500/10",
        borderColor: "border-purple-500/30",
        description: "Feature is experimental and may change",
    },
    beta: {
        label: "Beta",
        icon: Sparkles,
        color: "text-blue-400",
        bgColor: "bg-blue-500/10",
        borderColor: "border-blue-500/30",
        description: "Feature is in beta testing",
    },
    deprecated: {
        label: "Deprecated",
        icon: AlertTriangle,
        color: "text-orange-400",
        bgColor: "bg-orange-500/10",
        borderColor: "border-orange-500/30",
        description: "Feature will be removed in a future version",
    },
    "coming-soon": {
        label: "Coming Soon",
        icon: Clock,
        color: "text-cyan-400",
        bgColor: "bg-[rgba(6,182,212,0.1)]",
        borderColor: "border-[rgba(6,182,212,0.3)]",
        description: "Feature is planned but not yet available",
    },
};

// =============================================================================
// COMPONENTS
// =============================================================================

interface FeatureStatusBadgeProps {
    status: FeatureStatus;
    size?: "xs" | "sm" | "md";
    showLabel?: boolean;
    showTooltip?: boolean;
    className?: string;
}

export const FeatureStatusBadge: React.FC<FeatureStatusBadgeProps> = ({
    status,
    size = "sm",
    showLabel = true,
    showTooltip = false,
    className,
}) => {
    const config = statusConfig[status];
    const Icon = config.icon;

    const sizeClasses = {
        xs: "px-1 py-0.5 text-[9px] gap-1",
        sm: "px-1.5 py-0.5 text-[10px] gap-1",
        md: "px-2 py-1 text-xs gap-1.5",
    };

    const iconSizes = {
        xs: "w-2.5 h-2.5",
        sm: "w-3 h-3",
        md: "w-3.5 h-3.5",
    };

    return (
        <div
            className={cn(
                "inline-flex items-center rounded-full border font-medium uppercase tracking-wide",
                config.bgColor,
                config.borderColor,
                sizeClasses[size],
                className
            )}
            title={showTooltip ? config.description : undefined}
        >
            <Icon className={cn(iconSizes[size], config.color)} />
            {showLabel && (
                <span className={config.color}>{config.label}</span>
            )}
        </div>
    );
};

interface FeatureStatusIndicatorProps {
    status: FeatureStatus;
    featureName: string;
    description?: string;
    lastUpdated?: string;
    showDescription?: boolean;
    className?: string;
}

export const FeatureStatusIndicator: React.FC<FeatureStatusIndicatorProps> = ({
    status,
    featureName,
    description,
    lastUpdated,
    showDescription = true,
    className,
}) => {
    const config = statusConfig[status];
    const Icon = config.icon;

    return (
        <div
            className={cn(
                "flex items-start gap-3 p-3 rounded-lg border",
                config.bgColor.replace("/10", "/5"),
                config.borderColor.replace("/30", "/20"),
                className
            )}
        >
            <div className={cn("p-1.5 rounded-lg", config.bgColor)}>
                <Icon className={cn("w-4 h-4", config.color)} />
            </div>
            <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                    <h4 className="text-sm font-semibold text-white truncate">{featureName}</h4>
                    <FeatureStatusBadge status={status} size="xs" />
                </div>
                {showDescription && (
                    <p className="text-xs text-gray-400 mt-0.5">
                        {description || config.description}
                    </p>
                )}
                {lastUpdated && (
                    <p className="text-[10px] text-gray-600 mt-1">
                        Last updated: {lastUpdated}
                    </p>
                )}
            </div>
        </div>
    );
};

/**
 * Feature Status Banner
 * For prominent feature status warnings at page level
 */
interface FeatureStatusBannerProps {
    status: FeatureStatus;
    message?: string;
    onDismiss?: () => void;
    className?: string;
}

export const FeatureStatusBanner: React.FC<FeatureStatusBannerProps> = ({
    status,
    message,
    onDismiss,
    className,
}) => {
    const config = statusConfig[status];
    const Icon = config.icon;

    // Don't show banner for active status
    if (status === "active") return null;

    return (
        <div
            className={cn(
                "flex items-center gap-3 px-4 py-2 rounded-lg border",
                config.bgColor,
                config.borderColor,
                className
            )}
        >
            <Icon className={cn("w-4 h-4 shrink-0", config.color)} />
            <p className={cn("flex-1 text-sm", config.color)}>
                <span className="font-semibold">{config.label}:</span>{" "}
                {message || config.description}
            </p>
            {onDismiss && (
                <button
                    onClick={onDismiss}
                    className="p-1 rounded hover:bg-[rgba(255,255,255,0.1)] transition-colors"
                >
                    <HelpCircle className="w-4 h-4 text-gray-500" />
                </button>
            )}
        </div>
    );
};

/**
 * Integration Status Component
 * For showing external integration status
 */
export type IntegrationConnectionStatus = "connected" | "lagging" | "failed" | "disabled";

interface IntegrationStatusProps {
    name: string;
    status: IntegrationConnectionStatus;
    latency?: number;
    lastCheck?: string;
    onRetry?: () => void;
    className?: string;
}

const integrationStatusConfig: Record<IntegrationConnectionStatus, {
    label: string;
    color: string;
    bgColor: string;
}> = {
    connected: { label: "Connected", color: "text-emerald-400", bgColor: "bg-emerald-500" },
    lagging: { label: "Lagging", color: "text-amber-400", bgColor: "bg-amber-500" },
    failed: { label: "Failed", color: "text-red-400", bgColor: "bg-red-500" },
    disabled: { label: "Disabled", color: "text-gray-400", bgColor: "bg-gray-500" },
};

export const IntegrationStatus: React.FC<IntegrationStatusProps> = ({
    name,
    status,
    latency,
    lastCheck: _lastCheck,
    onRetry,
    className,
}) => {
    const config = integrationStatusConfig[status];

    return (
        <div className={cn("flex items-center justify-between p-2 rounded-lg bg-[rgba(255,255,255,0.02)]", className)}>
            <div className="flex items-center gap-2">
                <span className={cn("w-2 h-2 rounded-full", config.bgColor)} />
                <span className="text-sm text-white">{name}</span>
            </div>
            <div className="flex items-center gap-2">
                {latency !== undefined && status === "connected" && (
                    <span className="text-xs text-gray-500 font-mono">{latency}ms</span>
                )}
                <span className={cn("text-xs font-medium", config.color)}>{config.label}</span>
                {status === "failed" && onRetry && (
                    <button
                        onClick={onRetry}
                        className="text-xs text-blue-400 hover:text-blue-300"
                    >
                        Retry
                    </button>
                )}
            </div>
        </div>
    );
};

export default FeatureStatusBadge;
