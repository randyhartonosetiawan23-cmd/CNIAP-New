"use client";

import { GlassCard } from "./GlassCard";
import { InfoTooltip } from "./tooltip";

// =============================================================================
// GAUGE WIDGET (Zabbix-Inspired)
// =============================================================================

interface GaugeWidgetProps {
    value: number;
    min?: number;
    max?: number;
    unit?: string;
    label: string;
    thresholds?: {
        warning: number;
        critical: number;
    };
    tooltip?: {
        title: string;
        content: string;
        detail?: string;
    };
}

/**
 * Gauge Widget - Zabbix-Inspired
 * Visual representation of single metric with thresholds
 */
export const GaugeWidget = ({
    value,
    min = 0,
    max = 100,
    unit = "%",
    label,
    thresholds = { warning: 70, critical: 90 },
    tooltip,
}: GaugeWidgetProps) => {
    const percentage = Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));

    const getColor = () => {
        if (value >= thresholds.critical) return "var(--color-danger, #ef4444)";
        if (value >= thresholds.warning) return "var(--color-warning, #f59e0b)";
        return "var(--color-success, #10b981)";
    };

    const getStatus = () => {
        if (value >= thresholds.critical) return "Critical";
        if (value >= thresholds.warning) return "Warning";
        return "Normal";
    };

    // SVG Arc calculation
    const radius = 70;
    const strokeWidth = 12;
    const circumference = radius * Math.PI;
    const strokeDasharray = circumference;
    const strokeDashoffset = circumference - (percentage / 100) * circumference;

    const content = (
        <GlassCard className="text-center p-6">
            <div className="relative inline-block">
                {/* Background arc */}
                <svg width="160" height="100" viewBox="0 0 160 100" className="transform rotate-0">
                    <path
                        d="M 10 90 A 70 70 0 0 1 150 90"
                        fill="none"
                        stroke="rgba(255,255,255,0.1)"
                        strokeWidth={strokeWidth}
                        strokeLinecap="round"
                    />
                    {/* Value arc */}
                    <path
                        d="M 10 90 A 70 70 0 0 1 150 90"
                        fill="none"
                        stroke={getColor()}
                        strokeWidth={strokeWidth}
                        strokeLinecap="round"
                        strokeDasharray={strokeDasharray}
                        strokeDashoffset={strokeDashoffset}
                        className="transition-all duration-700 ease-out"
                        style={{ filter: `drop-shadow(0 0 8px ${getColor()})` }}
                    />
                </svg>
                {/* Center value */}
                <div className="absolute inset-0 flex flex-col items-center justify-end pb-2">
                    <span className="text-3xl font-bold" style={{ color: getColor() }}>
                        {value.toFixed(1)}{unit}
                    </span>
                </div>
            </div>
            <p className="text-sm font-medium mt-2" style={{ color: "var(--color-foreground-muted)" }}>
                {label}
            </p>
            <div
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium mt-2"
                style={{
                    backgroundColor: getColor() + "20",
                    color: getColor(),
                }}
            >
                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: getColor() }} />
                {getStatus()}
            </div>
        </GlassCard>
    );

    if (tooltip) {
        return (
            <InfoTooltip title={tooltip.title} content={tooltip.content} detail={tooltip.detail}>
                {content}
            </InfoTooltip>
        );
    }

    return content;
};

// =============================================================================
// PROBLEM STATUS WIDGET (Zabbix-Inspired)
// =============================================================================

interface Problem {
    id: string;
    name: string;
    severity: "disaster" | "high" | "average" | "warning" | "information";
    host: string;
    duration: string;
    acknowledged?: boolean;
}

interface ProblemStatusWidgetProps {
    problems: Problem[];
    title?: string;
}

const severityConfig = {
    disaster: { color: "#dc2626", bg: "#dc262620", label: "Disaster", priority: 5 },
    high: { color: "#ef4444", bg: "#ef444420", label: "High", priority: 4 },
    average: { color: "#f97316", bg: "#f9731620", label: "Average", priority: 3 },
    warning: { color: "#facc15", bg: "#facc1520", label: "Warning", priority: 2 },
    information: { color: "#60a5fa", bg: "#60a5fa20", label: "Info", priority: 1 },
};

/**
 * Problem Status Widget - Zabbix-Inspired
 * Shows list of current problems with severity indicators
 */
export const ProblemStatusWidget = ({ problems, title = "Current Problems" }: ProblemStatusWidgetProps) => {
    const sortedProblems = [...problems].sort(
        (a, b) => severityConfig[b.severity].priority - severityConfig[a.severity].priority
    );

    const counts = problems.reduce((acc, p) => {
        acc[p.severity] = (acc[p.severity] || 0) + 1;
        return acc;
    }, {} as Record<string, number>);

    return (
        <GlassCard className="h-full">
            <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold" style={{ color: "var(--color-foreground)" }}>
                    {title}
                </h3>
                <div className="flex gap-2">
                    {Object.entries(severityConfig).map(([key, config]) => (
                        <InfoTooltip
                            key={key}
                            title={config.label}
                            content={`${counts[key] || 0} ${config.label.toLowerCase()} problems`}
                        >
                            <div
                                className="flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium cursor-default"
                                style={{ backgroundColor: config.bg, color: config.color }}
                            >
                                {counts[key] || 0}
                            </div>
                        </InfoTooltip>
                    ))}
                </div>
            </div>

            <div className="space-y-2 max-h-[300px] overflow-y-auto custom-scrollbar">
                {sortedProblems.length === 0 ? (
                    <div className="text-center py-8" style={{ color: "var(--color-foreground-muted)" }}>
                        <p className="text-sm">✅ No active problems</p>
                    </div>
                ) : (
                    sortedProblems.map((problem) => {
                        const config = severityConfig[problem.severity];
                        return (
                            <InfoTooltip
                                key={problem.id}
                                title={problem.name}
                                content={`Host: ${problem.host}`}
                                detail={`Duration: ${problem.duration}`}
                            >
                                <div
                                    className="flex items-center justify-between p-3 rounded-lg border transition-all hover:scale-[1.01] cursor-pointer"
                                    style={{
                                        backgroundColor: config.bg,
                                        borderColor: config.color + "40",
                                    }}
                                >
                                    <div className="flex items-center gap-3">
                                        <div
                                            className="w-2 h-8 rounded-full"
                                            style={{ backgroundColor: config.color }}
                                        />
                                        <div>
                                            <p className="text-sm font-medium" style={{ color: "var(--color-foreground)" }}>
                                                {problem.name.length > 40 ? problem.name.slice(0, 40) + "..." : problem.name}
                                            </p>
                                            <p className="text-xs" style={{ color: "var(--color-foreground-muted)" }}>
                                                {problem.host}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <span
                                            className="text-xs font-medium px-2 py-0.5 rounded"
                                            style={{ backgroundColor: config.color, color: "#fff" }}
                                        >
                                            {config.label}
                                        </span>
                                        <p className="text-xs mt-1" style={{ color: "var(--color-foreground-muted)" }}>
                                            {problem.duration}
                                        </p>
                                    </div>
                                </div>
                            </InfoTooltip>
                        );
                    })
                )}
            </div>
        </GlassCard>
    );
};

// =============================================================================
// HOST NAVIGATOR WIDGET (Zabbix-Inspired)
// =============================================================================

interface Host {
    id: string;
    name: string;
    ip: string;
    status: "available" | "unavailable" | "unknown";
    type: "router" | "switch" | "ap" | "server";
    metrics?: {
        cpu?: number;
        memory?: number;
        uptime?: string;
    };
}

interface HostNavigatorProps {
    hosts: Host[];
    onSelect?: (host: Host) => void;
    selectedId?: string;
}

const statusConfig = {
    available: { color: "#10b981", label: "Online", icon: "●" },
    unavailable: { color: "#ef4444", label: "Offline", icon: "●" },
    unknown: { color: "#6b7280", label: "Unknown", icon: "○" },
};

const typeIcons = {
    router: "🌐",
    switch: "🔀",
    ap: "📡",
    server: "🖥️",
};

/**
 * Host Navigator - Zabbix-Inspired Interactive Widget
 * Click on hosts to drill down into details
 */
export const HostNavigator = ({ hosts, onSelect, selectedId }: HostNavigatorProps) => {
    return (
        <GlassCard className="h-full">
            <h3 className="text-lg font-bold mb-4" style={{ color: "var(--color-foreground)" }}>
                Host Navigator
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                {hosts.map((host) => {
                    const status = statusConfig[host.status];
                    const isSelected = host.id === selectedId;

                    return (
                        <InfoTooltip
                            key={host.id}
                            title={host.name}
                            content={`IP: ${host.ip} | Status: ${status.label}`}
                            detail={host.metrics ? `CPU: ${host.metrics.cpu}% | RAM: ${host.metrics.memory}%` : undefined}
                        >
                            <button
                                onClick={() => onSelect?.(host)}
                                className={`p-4 rounded-xl border transition-all hover:scale-105 active:scale-95 text-left ${isSelected ? "ring-2 ring-offset-2 ring-offset-transparent" : ""
                                    }`}
                                style={{
                                    backgroundColor: isSelected ? status.color + "20" : "var(--color-background-secondary)",
                                    borderColor: isSelected ? status.color : "var(--color-border)",
                                    ...(isSelected && { boxShadow: `0 0 20px ${status.color}40` }),
                                }}
                            >
                                <div className="flex items-center gap-2 mb-2">
                                    <span className="text-xl">{typeIcons[host.type]}</span>
                                    <span style={{ color: status.color }}>{status.icon}</span>
                                </div>
                                <p className="text-sm font-medium truncate" style={{ color: "var(--color-foreground)" }}>
                                    {host.name}
                                </p>
                                <p className="text-xs truncate" style={{ color: "var(--color-foreground-muted)" }}>
                                    {host.ip}
                                </p>
                            </button>
                        </InfoTooltip>
                    );
                })}
            </div>
        </GlassCard>
    );
};

const ZabbixWidgets = { GaugeWidget, ProblemStatusWidget, HostNavigator };
export default ZabbixWidgets;
