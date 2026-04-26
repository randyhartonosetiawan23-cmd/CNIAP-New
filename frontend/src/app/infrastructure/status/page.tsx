"use client";

import React, { useEffect, useState } from "react";
import {
    Server,
    Database,
    MessageSquare,
    Activity,
    RefreshCw,
    CheckCircle2,
    XCircle,
    AlertTriangle,
    Clock,
    Cpu,
    HardDrive,
    Zap
} from "lucide-react";
import Link from "next/link";
import { apiFetch } from "@/lib/api-client";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";

interface ServiceStatus {
    name: string;
    status: "healthy" | "degraded" | "unhealthy" | "unknown";
    latency_ms: number | null;
    version: string | null;
    details: Record<string, unknown>;
    last_checked: string;
}

interface InfrastructureOverview {
    overall: "healthy" | "degraded" | "unhealthy";
    services: Record<string, ServiceStatus>;
    timestamp: string;
    total_healthy: number;
    total_services: number;
}

const serviceIcons: Record<string, React.ElementType> = {
    postgresql_timescaledb: Database,
    redis: Zap,
    rabbitmq: MessageSquare,
    go_engine: Cpu,
    rust_engine: HardDrive,
    zabbix: Activity,
};

const statusColors = {
    healthy: "text-emerald-400 bg-[rgba(16,185,129,0.1)] border-[rgba(16,185,129,0.3)]",
    degraded: "text-amber-400 bg-amber-500/10 border-amber-500/30",
    unhealthy: "text-red-400 bg-red-500/10 border-red-500/30",
    unknown: "text-slate-400 bg-[rgba(2,6,23,0.1)] border-[rgba(2,6,23,0.3)]",
};

const StatusIcon = ({ status }: { status: string }) => {
    switch (status) {
        case "healthy":
            return <CheckCircle2 className="w-5 h-5 text-emerald-400" />;
        case "degraded":
            return <AlertTriangle className="w-5 h-5 text-amber-400" />;
        case "unhealthy":
            return <XCircle className="w-5 h-5 text-red-400" />;
        default:
            return <Clock className="w-5 h-5 text-slate-400" />;
    }
};

export default function SystemStatusPage() {
    const [data, setData] = useState<InfrastructureOverview | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);

    const fetchStatus = async (showRefresh = false) => {
        if (showRefresh) setRefreshing(true);
        try {
            const response = await apiFetch<InfrastructureOverview>("/infrastructure/status");
            setData(response);
            setError(null);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to fetch infrastructure status");
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useEffect(() => {
        const initialTimer = setTimeout(() => {
            void fetchStatus();
        }, 0);
        const interval = setInterval(() => {
            void fetchStatus();
        }, 30000);
        return () => {
            clearTimeout(initialTimer);
            clearInterval(interval);
        };
    }, []);

    if (loading) {
        return (
            <div className="min-h-screen bg-slate-950 flex items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
                    <p className="text-slate-400">Loading infrastructure status...</p>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="min-h-screen bg-slate-950 p-6">
                <div className="max-w-4xl mx-auto">
                    <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-6 text-center">
                        <XCircle className="w-12 h-12 text-red-400 mx-auto mb-4" />
                        <h2 className="text-xl font-semibold text-white mb-2">Failed to Load</h2>
                        <p className="text-red-300 mb-4">{error}</p>
                        <button
                            onClick={() => fetchStatus(true)}
                            className="px-4 py-2 bg-red-500/20 hover:bg-red-500/30 text-red-300 rounded-lg transition"
                        >
                            Try Again
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <PageContainer>
            <PageHeader
                title="Backend Services Status"
                subtitle="Single pane of glass for all backend services"
                icon={Server}
                breadcrumbs={[
                    { label: 'Infrastructure', href: '/infrastructure' },
                    { label: 'Status' }
                ]}
                actions={
                    <button
                        onClick={() => fetchStatus(true)}
                        disabled={refreshing}
                        className="flex items-center gap-2 px-4 py-2 bg-surface/60 hover:bg-surface border border-[rgba(255,255,255,0.1)] text-foreground rounded-lg transition disabled:opacity-[0.5]"
                    >
                        <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
                        Refresh
                    </button>
                }
            />

                {/* Overall Status Banner */}
                {data && (
                    <div className={`rounded-xl border p-6 ${statusColors[data.overall]}`}>
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-4">
                                <StatusIcon status={data.overall} />
                                <div>
                                    <h2 className="text-lg font-semibold text-white">
                                        System Status: {data.overall.charAt(0).toUpperCase() + data.overall.slice(1)}
                                    </h2>
                                    <p className="text-sm opacity-[0.7]">
                                        {data.total_healthy} of {data.total_services} services healthy
                                    </p>
                                </div>
                            </div>
                            <div className="text-right text-sm opacity-[0.7]">
                                <p>Last updated</p>
                                <p>{new Date(data.timestamp).toLocaleTimeString()}</p>
                            </div>
                        </div>
                    </div>
                )}

                {/* Service Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {data && Object.entries(data.services).map(([key, service]) => {
                        const Icon = serviceIcons[key] || Server;
                        return (
                            <div
                                key={key}
                                className={`rounded-xl border p-5 transition-all hover:scale-[1.02] ${statusColors[service.status]}`}
                            >
                                <div className="flex items-start justify-between mb-4">
                                    <div className="flex items-center gap-3">
                                        <div className="p-2 rounded-lg bg-[rgba(255,255,255,0.05)]">
                                            <Icon className="w-5 h-5" />
                                        </div>
                                        <div>
                                            <h3 className="font-semibold text-white">{service.name}</h3>
                                            {service.version && (
                                                <p className="text-xs opacity-[0.6]">v{service.version}</p>
                                            )}
                                        </div>
                                    </div>
                                    <StatusIcon status={service.status} />
                                </div>

                                <div className="space-y-2 text-sm">
                                    {service.latency_ms !== null && (
                                        <div className="flex justify-between">
                                            <span className="opacity-[0.6]">Latency</span>
                                            <span className="font-mono">{service.latency_ms.toFixed(2)}ms</span>
                                        </div>
                                    )}
                                    {service.details && Object.entries(service.details).slice(0, 3).map(([k, v]) => (
                                        <div key={k} className="flex justify-between">
                                            <span className="opacity-[0.6] capitalize">{k.replace(/_/g, ' ')}</span>
                                            <span className="font-mono truncate max-w-[60%]">
                                                {typeof v === 'object' ? JSON.stringify(v) : String(v)}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* Quick Actions */}
                <div className="bg-[rgba(2,6,23,0.5)] border border-slate-800 rounded-xl p-6">
                    <h3 className="text-lg font-semibold text-white mb-4">Quick Actions</h3>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        <Link
                            href="/infrastructure/zabbix"
                            className="p-4 bg-[rgba(2,6,23,0.5)] hover:bg-[rgba(2,6,23,0.5)] rounded-lg text-center transition group"
                        >
                            <Activity className="w-8 h-8 mx-auto mb-2 text-blue-400 group-hover:scale-110 transition" />
                            <p className="text-sm text-white">Zabbix Console</p>
                        </Link>
                        <Link
                            href="/zabbix"
                            className="p-4 bg-[rgba(2,6,23,0.5)] hover:bg-[rgba(2,6,23,0.5)] rounded-lg text-center transition group"
                        >
                            <AlertTriangle className="w-8 h-8 mx-auto mb-2 text-amber-400 group-hover:scale-110 transition" />
                            <p className="text-sm text-white">Active Alerts</p>
                        </Link>
                        <Link
                            href="/audit"
                            className="p-4 bg-[rgba(2,6,23,0.5)] hover:bg-[rgba(2,6,23,0.5)] rounded-lg text-center transition group"
                        >
                            <Clock className="w-8 h-8 mx-auto mb-2 text-purple-400 group-hover:scale-110 transition" />
                            <p className="text-sm text-white">Audit Logs</p>
                        </Link>
                        <button
                            onClick={() => fetchStatus(true)}
                            className="p-4 bg-[rgba(2,6,23,0.5)] hover:bg-[rgba(2,6,23,0.5)] rounded-lg text-center transition group"
                        >
                            <RefreshCw className="w-8 h-8 mx-auto mb-2 text-emerald-400 group-hover:scale-110 transition" />
                            <p className="text-sm text-white">Sync Status</p>
                        </button>
                    </div>
                </div>
        </PageContainer>
    );
}
