"use client";

/**
 * CNIAP Global Context Bar
 * Enterprise-grade system status indicator
 *
 * Always displays:
 * - Environment (Prod / Staging / Dev)
 * - Cluster health status
 * - Automation queue health
 * - Active incidents count
 * - Last sync timestamp
 */

import { cn } from "@/lib/utils";
import {
    Activity,
    AlertTriangle,
    CheckCircle2,
    ChevronDown,
    Cloud,
    CloudOff,
    Database,
    Server,
    Settings,
    Zap,
} from "lucide-react";
import React, { useEffect, useState } from "react";

// =============================================================================
// TYPES
// =============================================================================

export type EnvironmentType = "production" | "staging" | "development";
export type HealthStatus = "healthy" | "degraded" | "critical" | "unknown";

interface ClusterHealth {
    status: HealthStatus;
    nodeCount: number;
    activeNodes: number;
    lastCheck: string;
}

interface AutomationHealth {
    status: HealthStatus;
    queuedJobs: number;
    failedJobs: number;
    runningJobs: number;
}

interface IntegrationStatus {
    name: string;
    status: "connected" | "lagging" | "failed" | "disabled";
    latency?: number;
}

interface GlobalContextState {
    environment: EnvironmentType;
    cluster: ClusterHealth;
    automation: AutomationHealth;
    activeIncidents: number;
    integrations: IntegrationStatus[];
    lastSync: string;
}

// =============================================================================
// CONFIGURATION
// =============================================================================

const environmentConfig: Record<EnvironmentType, { label: string; color: string; bgColor: string; borderColor: string }> = {
    production: {
        label: "PRODUCTION",
        color: "text-emerald-400",
        bgColor: "bg-emerald-500/10",
        borderColor: "border-emerald-500/30",
    },
    staging: {
        label: "STAGING",
        color: "text-amber-400",
        bgColor: "bg-amber-500/10",
        borderColor: "border-amber-500/30",
    },
    development: {
        label: "DEV",
        color: "text-blue-400",
        bgColor: "bg-blue-500/10",
        borderColor: "border-blue-500/30",
    },
};

const healthConfig: Record<HealthStatus, { icon: React.ElementType; color: string; bgColor: string }> = {
    healthy: { icon: CheckCircle2, color: "text-emerald-400", bgColor: "bg-emerald-500/10" },
    degraded: { icon: AlertTriangle, color: "text-amber-400", bgColor: "bg-amber-500/10" },
    critical: { icon: AlertTriangle, color: "text-red-400", bgColor: "bg-red-500/10" },
    unknown: { icon: Cloud, color: "text-gray-400", bgColor: "bg-gray-500/10" },
};

// =============================================================================
// SUB-COMPONENTS
// =============================================================================

interface StatusIndicatorProps {
    status: HealthStatus;
    label: string;
    detail?: string;
    icon?: React.ElementType;
}

const StatusIndicator: React.FC<StatusIndicatorProps> = ({ status, label, detail, icon: CustomIcon }) => {
    const config = healthConfig[status];
    const Icon = CustomIcon || config.icon;

    return (
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-white/5 bg-white/2 hover:bg-white/4 transition-colors cursor-default group">
            <div className={cn("p-1 rounded", config.bgColor)}>
                <Icon className={cn("w-3.5 h-3.5", config.color)} />
            </div>
            <div className="flex flex-col">
                <span className="text-[10px] uppercase tracking-wider text-gray-500 font-medium">{label}</span>
                <span className={cn("text-xs font-semibold", config.color)}>
                    {detail || status.charAt(0).toUpperCase() + status.slice(1)}
                </span>
            </div>
        </div>
    );
};

interface IncidentCounterProps {
    count: number;
}

const IncidentCounter: React.FC<IncidentCounterProps> = ({ count }) => {
    const hasIncidents = count > 0;

    return (
        <div
            className={cn(
                "flex items-center gap-2 px-3 py-1.5 rounded-lg border transition-colors cursor-pointer",
                hasIncidents
                    ? "border-red-500/30 bg-red-500/10 hover:bg-red-500/20"
                    : "border-emerald-500/20 bg-emerald-500/5 hover:bg-emerald-500/10"
            )}
        >
            <div className={cn("p-1 rounded", hasIncidents ? "bg-red-500/20" : "bg-emerald-500/10")}>
                <AlertTriangle
                    className={cn("w-3.5 h-3.5", hasIncidents ? "text-red-400" : "text-emerald-400")}
                />
            </div>
            <div className="flex flex-col">
                <span className="text-[10px] uppercase tracking-wider text-gray-500 font-medium">Incidents</span>
                <span className={cn("text-xs font-bold", hasIncidents ? "text-red-400" : "text-emerald-400")}>
                    {hasIncidents ? `${count} Active` : "None"}
                </span>
            </div>
            {hasIncidents && (
                <span className="relative flex h-2 w-2 ml-1">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500" />
                </span>
            )}
        </div>
    );
};

interface IntegrationIndicatorProps {
    integrations: IntegrationStatus[];
}

const IntegrationIndicator: React.FC<IntegrationIndicatorProps> = ({ integrations }) => {
    const connected = integrations.filter(i => i.status === "connected").length;
    const total = integrations.length;
    const allConnected = connected === total;
    const hasFailed = integrations.some(i => i.status === "failed");

    return (
        <div
            className={cn(
                "flex items-center gap-2 px-3 py-1.5 rounded-lg border transition-colors cursor-pointer group relative",
                hasFailed
                    ? "border-red-500/30 bg-red-500/10"
                    : allConnected
                        ? "border-emerald-500/20 bg-emerald-500/5"
                        : "border-amber-500/20 bg-amber-500/5"
            )}
        >
            <div className={cn(
                "p-1 rounded",
                hasFailed ? "bg-red-500/20" : allConnected ? "bg-emerald-500/10" : "bg-amber-500/10"
            )}>
                {hasFailed ? (
                    <CloudOff className="w-3.5 h-3.5 text-red-400" />
                ) : (
                    <Cloud className={cn("w-3.5 h-3.5", allConnected ? "text-emerald-400" : "text-amber-400")} />
                )}
            </div>
            <div className="flex flex-col">
                <span className="text-[10px] uppercase tracking-wider text-gray-500 font-medium">Integrations</span>
                <span className={cn(
                    "text-xs font-semibold",
                    hasFailed ? "text-red-400" : allConnected ? "text-emerald-400" : "text-amber-400"
                )}>
                    {connected}/{total} Connected
                </span>
            </div>

            {/* Dropdown on hover - can be expanded */}
            <ChevronDown className="w-3 h-3 text-gray-500 group-hover:text-gray-300 transition-colors" />
        </div>
    );
};

// =============================================================================
// MAIN COMPONENT
// =============================================================================

interface GlobalContextBarProps {
    className?: string;
}

export const GlobalContextBar: React.FC<GlobalContextBarProps> = ({ className }) => {
    // In production, this would come from a real-time context provider
    const [state, setState] = useState<GlobalContextState>({
        environment: "production",
        cluster: {
            status: "healthy",
            nodeCount: 3,
            activeNodes: 3,
            lastCheck: new Date().toISOString(),
        },
        automation: {
            status: "healthy",
            queuedJobs: 2,
            failedJobs: 0,
            runningJobs: 1,
        },
        activeIncidents: 0,
        integrations: [
            { name: "RADIUS", status: "connected", latency: 5 },
            { name: "Zabbix", status: "connected", latency: 120 },
            { name: "RabbitMQ", status: "connected", latency: 3 },
            { name: "Redis", status: "connected", latency: 1 },
        ],
        lastSync: new Date().toISOString(),
    });

    // Simulated real-time updates
    useEffect(() => {
        const interval = setInterval(() => {
            setState(prev => ({
                ...prev,
                lastSync: new Date().toISOString(),
            }));
        }, 30000);
        return () => clearInterval(interval);
    }, []);

    const envConfig = environmentConfig[state.environment];

    return (
        <div
            className={cn(
                "w-full border-b border-white/5 bg-(--color-background)/80 backdrop-blur-sm",
                className
            )}
        >
            <div className="flex items-center justify-between px-4 py-2 max-w-[1920px] mx-auto">
                {/* Left: Environment & Cluster */}
                <div className="flex items-center gap-3">
                    {/* Environment Badge */}
                    <div
                        className={cn(
                            "flex items-center gap-2 px-3 py-1.5 rounded-lg border",
                            envConfig.bgColor,
                            envConfig.borderColor
                        )}
                    >
                        <span className="relative flex h-2 w-2">
                            <span className={cn("animate-pulse absolute inline-flex h-full w-full rounded-full opacity-75", envConfig.color.replace("text-", "bg-"))} />
                            <span className={cn("relative inline-flex rounded-full h-2 w-2", envConfig.color.replace("text-", "bg-"))} />
                        </span>
                        <span className={cn("text-xs font-bold tracking-wider", envConfig.color)}>
                            {envConfig.label}
                        </span>
                    </div>

                    <div className="h-4 w-px bg-white/10" />

                    {/* Cluster Health */}
                    <StatusIndicator
                        status={state.cluster.status}
                        label="Cluster"
                        detail={`${state.cluster.activeNodes}/${state.cluster.nodeCount} Nodes`}
                        icon={Server}
                    />

                    {/* Database Health */}
                    <StatusIndicator
                        status="healthy"
                        label="Database"
                        icon={Database}
                    />
                </div>

                {/* Center: Automation & Incidents */}
                <div className="flex items-center gap-3">
                    {/* Automation Queue */}
                    <StatusIndicator
                        status={state.automation.status}
                        label="Automation"
                        detail={`${state.automation.runningJobs} Running, ${state.automation.queuedJobs} Queued`}
                        icon={Zap}
                    />

                    <div className="h-4 w-px bg-white/10" />

                    {/* Active Incidents */}
                    <IncidentCounter count={state.activeIncidents} />
                </div>

                {/* Right: Integrations & Sync */}
                <div className="flex items-center gap-3">
                    {/* Integration Status */}
                    <IntegrationIndicator integrations={state.integrations} />

                    <div className="h-4 w-px bg-white/10" />

                    {/* Last Sync */}
                    <div className="flex items-center gap-2 px-2 py-1">
                        <Activity className="w-3 h-3 text-gray-500" />
                        <span className="text-[10px] text-gray-500 font-mono">
                            Synced {new Date(state.lastSync).toLocaleTimeString()}
                        </span>
                    </div>

                    {/* Settings */}
                    <button className="p-1.5 rounded-lg hover:bg-white/5 text-gray-500 hover:text-gray-300 transition-colors">
                        <Settings className="w-4 h-4" />
                    </button>
                </div>
            </div>
        </div>
    );
};

export default GlobalContextBar;
