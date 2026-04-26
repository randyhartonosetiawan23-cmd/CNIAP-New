/**
 * System Health Overview Widget - CNIAP v2
 * 
 * Consolidated health status for all integrated systems.
 * Provides a quick glance at infrastructure health.
 */

"use client";

import React from "react";
import { motion } from "framer-motion";
import { 
    Server, 
    Database, 
    Shield, 
    MessageSquare,
    Activity,
    CheckCircle2,
    AlertTriangle,
    XCircle,
    Clock,
    Cpu,
    HardDrive,
    Gauge
} from "lucide-react";
import { BaseWidget } from "@/components/widgets/base/BaseWidget";
import { useWidgetData } from "@/hooks/useWidgetData";
import type { BaseWidgetProps } from "@/types/widget-base";
import { cn } from "@/lib/utils";

interface SystemStatus {
    id: string;
    name: string;
    icon: "server" | "database" | "radius" | "rabbitmq" | "redis" | "zabbix" | "awx";
    status: "healthy" | "degraded" | "critical" | "unknown";
    latency: number;
    uptime: string;
    metrics?: {
        cpu?: number;
        memory?: number;
        disk?: number;
    };
}

interface HealthData {
    overallHealth: "healthy" | "degraded" | "critical" | "unknown";
    healthScore: number;
    systems: SystemStatus[];
    lastCheck: string;
    alerts: {
        critical: number;
        warning: number;
    };
}

import { apiFetch } from "@/lib/api-client";

// Real API function
const fetchHealthData = async (): Promise<HealthData> => {
    return apiFetch<HealthData>("/dashboard/data/system-health");
};

// Icon mapping
const iconMap = {
    server: Server,
    database: Database,
    radius: Shield,
    rabbitmq: MessageSquare,
    redis: Database,
    zabbix: Activity,
    awx: Cpu,
};

// Status config
const statusConfig = {
    healthy: { 
        color: "text-emerald-500", 
        bg: "bg-emerald-500", 
        bgLight: "bg-[rgba(16,185,129,0.1)]",
        border: "border-[rgba(16,185,129,0.3)]",
        icon: CheckCircle2,
        pulse: false
    },
    degraded: { 
        color: "text-amber-500", 
        bg: "bg-amber-500", 
        bgLight: "bg-amber-500/10",
        border: "border-amber-500/30",
        icon: AlertTriangle,
        pulse: true
    },
    critical: { 
        color: "text-red-500", 
        bg: "bg-red-500", 
        bgLight: "bg-red-500/10",
        border: "border-red-500/30",
        icon: XCircle,
        pulse: true
    },
    unknown: { 
        color: "text-slate-500", 
        bg: "bg-slate-500", 
        bgLight: "bg-[rgba(2,6,23,0.1)]",
        border: "border-[rgba(2,6,23,0.3)]",
        icon: Clock,
        pulse: false
    },
};

// Health Score Circle
function HealthScoreCircle({ score, status }: { score: number; status: HealthData["overallHealth"] }) {
    const config = statusConfig[status];
    const circumference = 2 * Math.PI * 40;
    
    return (
        <div className="relative w-24 h-24">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                <circle
                    cx="50" cy="50" r="40"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="8"
                    className="text-slate-800"
                />
                <motion.circle
                    cx="50" cy="50" r="40"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="8"
                    strokeLinecap="round"
                    className={config.color}
                    initial={{ strokeDashoffset: circumference }}
                    animate={{ strokeDashoffset: circumference - (score / 100) * circumference }}
                    transition={{ duration: 1, ease: "easeOut" }}
                    style={{ strokeDasharray: circumference }}
                />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
                <motion.span 
                    className={cn("text-2xl font-bold", config.color)}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.5 }}
                >
                    {score}%
                </motion.span>
                <span className="text-[9px] text-slate-500 uppercase">Health</span>
            </div>
        </div>
    );
}

// System Card
function SystemCard({ system, index }: { system: SystemStatus; index: number }) {
    const Icon = iconMap[system.icon];
    const config = statusConfig[system.status];
    const StatusIcon = config.icon;
    
    return (
        <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.05 }}
            className={cn(
                "relative p-2.5 rounded-lg border transition-all hover:scale-[1.02] cursor-pointer",
                config.bgLight, config.border
            )}
        >
            {/* Pulse indicator for non-healthy */}
            {config.pulse && (
                <div className={cn("absolute top-2 right-2 w-2 h-2 rounded-full", config.bg)}>
                    <span className={cn("absolute inset-0 rounded-full animate-ping", config.bg, "opacity-[0.75]")} />
                </div>
            )}
            
            <div className="flex items-start gap-2">
                <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center", config.bgLight)}>
                    <Icon className={cn("w-4 h-4", config.color)} />
                </div>
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1">
                        <span className="text-xs font-semibold text-slate-200 truncate">{system.name}</span>
                        <StatusIcon className={cn("w-3 h-3 shrink-0", config.color)} />
                    </div>
                    <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-500">
                        <span>{system.latency}ms</span>
                        <span>•</span>
                        <span>{system.uptime}</span>
                    </div>
                </div>
            </div>
            
            {/* Mini metrics */}
            {system.metrics && (
                <div className="flex gap-2 mt-2">
                    {system.metrics.cpu !== undefined && (
                        <div className="flex items-center gap-1 text-[9px] text-slate-500">
                            <Cpu className="w-2.5 h-2.5" />
                            <span>{system.metrics.cpu}%</span>
                        </div>
                    )}
                    {system.metrics.memory !== undefined && (
                        <div className="flex items-center gap-1 text-[9px] text-slate-500">
                            <Gauge className="w-2.5 h-2.5" />
                            <span>{system.metrics.memory}%</span>
                        </div>
                    )}
                    {system.metrics.disk !== undefined && (
                        <div className="flex items-center gap-1 text-[9px] text-slate-500">
                            <HardDrive className="w-2.5 h-2.5" />
                            <span>{system.metrics.disk}%</span>
                        </div>
                    )}
                </div>
            )}
        </motion.div>
    );
}

export function SystemHealthWidget(props: BaseWidgetProps) {
    const { data, state, refresh } = useWidgetData<HealthData>({
        fetchFn: fetchHealthData,
        refreshInterval: props.config?.refreshInterval || 30,        queryKey: ["system-health", props.id],    });

    const healthyCount = data?.systems.filter(s => s.status === "healthy").length || 0;
    const totalCount = data?.systems.length || 0;

    return (
        <BaseWidget
            {...props}
            title={props.config?.title || "System Health"}
            state={state}
            onRefresh={refresh}
        >
            <div className="flex flex-col h-full gap-3 p-1">
                {/* Top Section */}
                <div className="flex items-center gap-4">
                    <HealthScoreCircle 
                        score={data?.healthScore || 0} 
                        status={data?.overallHealth || "unknown"} 
                    />
                    
                    <div className="flex-1 space-y-2">
                        {/* Status Summary */}
                        <div className="flex items-center gap-3">
                            <div className={cn(
                                "px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider",
                                statusConfig[data?.overallHealth || "unknown"].bgLight,
                                statusConfig[data?.overallHealth || "unknown"].color
                            )}>
                                {data?.overallHealth || "Unknown"}
                            </div>
                            <div className="text-xs text-slate-500">
                                {healthyCount}/{totalCount} systems operational
                            </div>
                        </div>
                        
                        {/* Alert Summary */}
                        <div className="flex gap-3">
                            {(data?.alerts.critical ?? 0) > 0 && (
                                <div className="flex items-center gap-1 text-xs text-red-400">
                                    <XCircle className="w-3.5 h-3.5" />
                                    <span>{data?.alerts.critical} critical</span>
                                </div>
                            )}
                            {(data?.alerts.warning ?? 0) > 0 && (
                                <div className="flex items-center gap-1 text-xs text-amber-400">
                                    <AlertTriangle className="w-3.5 h-3.5" />
                                    <span>{data?.alerts.warning} warnings</span>
                                </div>
                            )}
                            {data?.alerts.critical === 0 && data?.alerts.warning === 0 && (
                                <div className="flex items-center gap-1 text-xs text-emerald-400">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>All systems nominal</span>
                                </div>
                            )}
                        </div>
                        
                        {/* Last Check */}
                        <div className="flex items-center gap-1 text-[10px] text-slate-500">
                            <Clock className="w-3 h-3" />
                            Last check: {data?.lastCheck || "N/A"}
                        </div>
                    </div>
                </div>

                {/* Systems Grid */}
                <div className="flex-1 grid grid-cols-2 gap-2 content-start overflow-auto">
                    {data?.systems.map((system, i) => (
                        <SystemCard key={system.id} system={system} index={i} />
                    ))}
                </div>
            </div>
        </BaseWidget>
    );
}

export default SystemHealthWidget;
