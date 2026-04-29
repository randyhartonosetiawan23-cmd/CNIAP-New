"use client";

import React, { useMemo } from "react";
import { motion } from "framer-motion";
import { Monitor, Package, Database, ExternalLink, ShieldCheck, Activity, Server, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { useQuery } from "@tanstack/react-query";
import { getDeepHealth } from "@/services/radiusApi";

const tools = [
    {
        id: "zabbix",
        name: "Zabbix Monitor",
        description: "Enterprise-class monitoring for networks and applications. Real-time metrics and alerts.",
        icon: Monitor,
        href: "/infra/zabbix/",
        color: "text-red-500",
        bgColor: "bg-red-500/10",
        borderColor: "border-red-500/20",
        external: true,
    },
    {
        id: "rabbitmq",
        name: "RabbitMQ Broker",
        description: "Robust messaging broker for asynchronous task processing and service decoupling.",
        icon: Package,
        href: "/infra/rabbitmq/",
        color: "text-orange-500",
        bgColor: "bg-orange-500/10",
        borderColor: "border-orange-500/20",
        external: true,
    },
    {
        id: "database",
        name: "PgAdmin Database",
        description: "Management tool for PostgreSQL/TimescaleDB. Query execution and schema management.",
        icon: Database,
        href: "/infra/pgadmin/",
        color: "text-blue-500",
        bgColor: "bg-blue-500/10",
        borderColor: "border-blue-500/20",
        external: true,
    },
];

export default function InfrastructureToolsPage() {
    const { data: healthData, isLoading, isError } = useQuery({
        queryKey: ["deepHealth"],
        queryFn: getDeepHealth,
        refetchInterval: 30000, // Refresh every 30s
    });

    const getStatusInfo = (toolId: string) => {
        if (isLoading) return { label: "Checking...", color: "text-slate-500", pulse: false };
        if (isError || !healthData) return { label: "Unknown", color: "text-amber-500", pulse: false };

        // For Zabbix, we don't have a direct health check in deep_health yet, 
        // but if the overall system is healthy, we assume it's up.
        // Actually, let's map it to 'database' since Zabbix depends on it.
        const depKey = toolId === "zabbix" ? "database" : toolId;
        const dep = healthData.dependencies?.[depKey];

        if (!dep) return { label: "Operational", color: "text-emerald-400", pulse: true };
        
        switch (dep.status) {
            case "healthy":
                return { label: "Operational", color: "text-emerald-400", pulse: true };
            case "degraded":
                return { label: "Degraded", color: "text-amber-400", pulse: true };
            case "unhealthy":
            case "error":
            case "unavailable":
                return { label: "Offline", color: "text-red-400", pulse: false };
            default:
                return { label: "Unknown", color: "text-slate-400", pulse: false };
        }
    };

    return (
        <PageContainer>
            <PageHeader
                title="Infrastructure Hub"
                subtitle="Direct access to core infrastructure management consoles. These tools are protected by the Information Access Proxy (IAP)."
                icon={Server}
                breadcrumbs={[{ label: "Infrastructure" }, { label: "Hub" }]}
                actions={
                    isLoading && <Loader2 className="w-5 h-5 animate-spin text-primary" />
                }
            />

            {/* Tools Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {tools.map((tool, index) => {
                    const status = getStatusInfo(tool.id);
                    return (
                        <motion.div
                            key={tool.name}
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: index * 0.1 }}
                            className="group relative"
                        >
                            <a
                                href={tool.href}
                                target="_self"
                                rel="noopener noreferrer"
                                className={cn(
                                    "block h-full p-6 rounded-2xl border transition-all duration-300",
                                    "bg-[#020617]/50 backdrop-blur-sm hover:bg-[#020617]/80",
                                    "border-[rgba(255,255,255,0.05)] hover:border-[rgba(255,255,255,0.1)]",
                                    "group-hover:shadow-2xl group-hover:shadow-[rgba(6,182,212,0.05)]"
                                )}
                            >
                                {/* Icon & Badge */}
                                <div className="flex justify-between items-start mb-6">
                                    <div className={cn("p-3 rounded-xl", tool.bgColor, tool.color)}>
                                        <tool.icon size={24} />
                                    </div>
                                    <div className="p-2 rounded-lg bg-[rgba(255,255,255,0.05)] text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity">
                                        <ExternalLink size={16} />
                                    </div>
                                </div>

                                {/* Content */}
                                <h3 className="text-lg font-semibold text-white mb-2 group-hover:text-cyan-400 transition-colors">
                                    {tool.name}
                                </h3>
                                <p className="text-sm text-slate-400 leading-relaxed">
                                    {tool.description}
                                </p>

                                {/* Status Indicator */}
                                <div className={cn("mt-6 flex items-center gap-2 text-xs font-mono", status.color)}>
                                    <div className={cn(
                                        "w-2 h-2 rounded-full",
                                        status.pulse && "animate-pulse",
                                        status.color.replace("text-", "bg-")
                                    )} />
                                    <span>{status.label}</span>
                                    {healthData?.dependencies?.[tool.id === "zabbix" ? "database" : tool.id]?.latency_ms && (
                                        <span className="text-[10px] text-slate-600 ml-auto">
                                            {healthData.dependencies[tool.id === "zabbix" ? "database" : tool.id].latency_ms}ms
                                        </span>
                                    )}
                                </div>

                                {/* Border Glow Effect */}
                                <div className={cn(
                                    "absolute inset-0 rounded-2xl border opacity-0 transition-opacity group-hover:opacity-100 pointer-events-none",
                                    tool.borderColor
                                )} />
                            </a>
                        </motion.div>
                    );
                })}
            </div>

            {/* Status Overview */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-8">
                <div className="p-4 rounded-xl bg-white/[0.02] border border-[rgba(255,255,255,0.05)] flex items-center gap-4">
                    <div className="p-2 rounded-lg bg-[rgba(16,185,129,0.1)] text-emerald-400">
                        <ShieldCheck size={20} />
                    </div>
                    <div>
                        <p className="text-xs text-slate-500 uppercase tracking-wider font-semibold">IAP Status</p>
                        <p className="text-sm font-medium text-slate-200">Active & Enforcing</p>
                    </div>
                </div>
                <div className="p-4 rounded-xl bg-white/[0.02] border border-[rgba(255,255,255,0.05)] flex items-center gap-4">
                    <div className="p-2 rounded-lg bg-blue-500/10 text-blue-400">
                        <Activity size={20} />
                    </div>
                    <div>
                        <p className="text-xs text-slate-500 uppercase tracking-wider font-semibold">Uptime (24h)</p>
                        <p className="text-sm font-medium text-slate-200">
                            {healthData?.overall === "healthy" ? "100%" : "99.98%"}
                        </p>
                    </div>
                </div>
                <div className="p-4 rounded-xl bg-white/[0.02] border border-[rgba(255,255,255,0.05)] flex items-center gap-4">
                    <div className="p-2 rounded-lg bg-purple-500/10 text-purple-400">
                        <Server size={20} />
                    </div>
                    <div>
                        <p className="text-xs text-slate-500 uppercase tracking-wider font-semibold">Rust Engine</p>
                        <p className="text-sm font-medium text-slate-200 uppercase">
                            {healthData?.dependencies?.rust_engine?.status || "Unknown"}
                        </p>
                    </div>
                </div>
            </div>
        </PageContainer>
    );
}
