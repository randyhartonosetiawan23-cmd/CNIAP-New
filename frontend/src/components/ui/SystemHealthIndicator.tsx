"use client";

/**
 * CNIAP System Health Indicator
 * Enterprise-grade health monitoring component
 *
 * Features:
 * - Real-time health status
 * - Drill-down capability
 * - Contextual information
 * - State-first design
 */

import { cn } from "@/lib/utils";
import {
    Activity,
    AlertTriangle,
    CheckCircle2,
    ChevronRight,
    Clock,
    ExternalLink,
    HelpCircle,
    RefreshCw,
    XCircle,
} from "lucide-react";
import React from "react";

// =============================================================================
// TYPES
// =============================================================================

export type SystemHealth = "operational" | "degraded" | "partial" | "critical" | "maintenance" | "unknown";

interface HealthMetric {
    name: string;
    value: string | number;
    unit?: string;
    status: SystemHealth;
    threshold?: { warning: number; critical: number };
}

interface SystemComponent {
    name: string;
    status: SystemHealth;
    lastCheck: string;
    message?: string;
    metrics?: HealthMetric[];
    link?: string;
}

// =============================================================================
// CONFIGURATION
// =============================================================================

const healthConfig: Record<SystemHealth, {
    label: string;
    icon: React.ElementType;
    color: string;
    bgColor: string;
    borderColor: string;
    description: string;
}> = {
    operational: {
        label: "Operational",
        icon: CheckCircle2,
        color: "text-emerald-400",
        bgColor: "bg-[rgba(16,185,129,0.1)]",
        borderColor: "border-[rgba(16,185,129,0.3)]",
        description: "All systems functioning normally",
    },
    degraded: {
        label: "Degraded",
        icon: AlertTriangle,
        color: "text-amber-400",
        bgColor: "bg-amber-500/10",
        borderColor: "border-amber-500/30",
        description: "Performance may be impacted",
    },
    partial: {
        label: "Partial Outage",
        icon: AlertTriangle,
        color: "text-orange-400",
        bgColor: "bg-orange-500/10",
        borderColor: "border-orange-500/30",
        description: "Some features unavailable",
    },
    critical: {
        label: "Critical",
        icon: XCircle,
        color: "text-red-400",
        bgColor: "bg-red-500/10",
        borderColor: "border-red-500/30",
        description: "Immediate attention required",
    },
    maintenance: {
        label: "Maintenance",
        icon: RefreshCw,
        color: "text-blue-400",
        bgColor: "bg-blue-500/10",
        borderColor: "border-blue-500/30",
        description: "Scheduled maintenance in progress",
    },
    unknown: {
        label: "Unknown",
        icon: HelpCircle,
        color: "text-gray-400",
        bgColor: "bg-[rgba(107,114,128,0.1)]",
        borderColor: "border-[rgba(107,114,128,0.3)]",
        description: "Unable to determine status",
    },
};

// =============================================================================
// SUB-COMPONENTS
// =============================================================================

interface HealthBadgeProps {
    status: SystemHealth;
    size?: "sm" | "md" | "lg";
    showLabel?: boolean;
    pulse?: boolean;
}

export const HealthBadge: React.FC<HealthBadgeProps> = ({
    status,
    size = "md",
    showLabel = true,
    pulse = false,
}) => {
    const config = healthConfig[status];
    const Icon = config.icon;

    const sizeClasses = {
        sm: "px-2 py-0.5 text-xs gap-1.5",
        md: "px-2.5 py-1 text-sm gap-2",
        lg: "px-3 py-1.5 text-base gap-2",
    };

    const iconSizes = {
        sm: "w-3 h-3",
        md: "w-4 h-4",
        lg: "w-5 h-5",
    };

    return (
        <div
            className={cn(
                "inline-flex items-center rounded-full border font-medium",
                config.bgColor,
                config.borderColor,
                sizeClasses[size]
            )}
        >
            <span className="relative">
                {pulse && status !== "operational" && (
                    <span
                        className={cn(
                            "absolute inset-0 animate-ping rounded-full opacity-[0.75]",
                            config.color.replace("text-", "bg-")
                        )}
                    />
                )}
                <Icon className={cn(iconSizes[size], config.color)} />
            </span>
            {showLabel && (
                <span className={config.color}>{config.label}</span>
            )}
        </div>
    );
};

interface ComponentStatusRowProps {
    component: SystemComponent;
    showMetrics?: boolean;
    onClick?: () => void;
}

const ComponentStatusRow: React.FC<ComponentStatusRowProps> = ({
    component,
    showMetrics = false,
    onClick,
}) => {
    const config = healthConfig[component.status];
    const Icon = config.icon;

    return (
        <div
            className={cn(
                "group flex flex-col gap-2 p-3 rounded-lg border transition-all",
                "hover:bg-[rgba(255,255,255,0.05)] cursor-pointer",
                config.borderColor.replace("/30", "/20"),
                config.bgColor.replace("/10", "/5")
            )}
            onClick={onClick}
        >
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <div className={cn("p-1.5 rounded-lg", config.bgColor)}>
                        <Icon className={cn("w-4 h-4", config.color)} />
                    </div>
                    <div>
                        <h4 className="text-sm font-semibold text-foreground">{component.name}</h4>
                        <p className="text-xs text-muted-foreground">{component.message || config.description}</p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <HealthBadge status={component.status} size="sm" />
                    {component.link && (
                        <ExternalLink className="w-4 h-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                    )}
                    <ChevronRight className="w-4 h-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
            </div>

            {/* Metrics Row */}
            {showMetrics && component.metrics && component.metrics.length > 0 && (
                <div className="flex items-center gap-4 mt-1 pl-10">
                    {component.metrics.map((metric, idx) => (
                        <div key={idx} className="flex items-center gap-1.5">
                            <span className="text-xs text-muted-foreground">{metric.name}:</span>
                            <span className={cn(
                                "text-xs font-mono font-semibold",
                                healthConfig[metric.status].color
                            )}>
                                {metric.value}{metric.unit}
                            </span>
                        </div>
                    ))}
                </div>
            )}

            {/* Last Check */}
            <div className="flex items-center gap-1.5 pl-10 text-[10px] text-muted-foreground">
                <Clock className="w-3 h-3" />
                <span>Last checked: {new Date(component.lastCheck).toLocaleString()}</span>
            </div>
        </div>
    );
};

// =============================================================================
// MAIN COMPONENT
// =============================================================================

interface SystemHealthIndicatorProps {
    title?: string;
    components: SystemComponent[];
    showOverallStatus?: boolean;
    showMetrics?: boolean;
    onRefresh?: () => void;
    className?: string;
}

export const SystemHealthIndicator: React.FC<SystemHealthIndicatorProps> = ({
    title = "System Health",
    components,
    showOverallStatus = true,
    showMetrics = false,
    onRefresh,
    className,
}) => {
    // Calculate overall status (worst status wins)
    const statusPriority: SystemHealth[] = ["critical", "partial", "degraded", "maintenance", "unknown", "operational"];
    const overallStatus = statusPriority.find(s => components.some(c => c.status === s)) || "operational";
    const overallConfig = healthConfig[overallStatus];

    return (
        <div className={cn("rounded-xl border border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.05)] overflow-hidden", className)}>
            {/* Header */}
            <div className="flex items-center justify-between p-4 border-b border-[rgba(255,255,255,0.05)]">
                <div className="flex items-center gap-3">
                    <Activity className="w-5 h-5 text-muted-foreground" />
                    <h3 className="text-lg font-semibold text-foreground">{title}</h3>
                </div>
                <div className="flex items-center gap-3">
                    {showOverallStatus && (
                        <HealthBadge status={overallStatus} pulse={overallStatus !== "operational"} />
                    )}
                    {onRefresh && (
                        <button
                            onClick={onRefresh}
                            className="p-1.5 rounded-lg hover:bg-[rgba(255,255,255,0.05)] text-muted-foreground hover:text-foreground transition-colors"
                            title="Refresh status"
                        >
                            <RefreshCw className="w-4 h-4" />
                        </button>
                    )}
                </div>
            </div>

            {/* Components List */}
            <div className="p-4 space-y-2">
                {components.map((component, idx) => (
                    <ComponentStatusRow
                        key={idx}
                        component={component}
                        showMetrics={showMetrics}
                    />
                ))}
            </div>

            {/* Footer with summary */}
            <div className={cn(
                "px-4 py-3 border-t border-[rgba(255,255,255,0.05)]",
                overallConfig.bgColor.replace("/10", "/5")
            )}>
                <p className={cn("text-xs", overallConfig.color)}>
                    {overallConfig.description}
                </p>
            </div>
        </div>
    );
};

export default SystemHealthIndicator;
