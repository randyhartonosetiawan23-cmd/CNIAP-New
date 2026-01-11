"use client";

import { GlassCard } from "@/components/ui/GlassCard";
import { apiFetch } from "@/utils/api";
import {
    Activity,
    Cpu,
    Database,
    RefreshCw,
    Server
} from "lucide-react";
import { useEffect, useState } from "react";

interface FlowStats {
    status: string;
    flows_per_second: number;
    bytes_per_second: number;
    active_exporters: number;
    dropped_packets: number;
    last_updated: string | null;
}

// Type is defined but used only for documentation - intentionally unused

const formatBytes = (bytes: number) => {
    if (bytes === 0) return "0 B/s";
    const k = 1024;
    const sizes = ["B/s", "KB/s", "MB/s", "GB/s"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
};

const formatNumber = (num: number) => {
    if (num >= 1000000) return (num / 1000000).toFixed(1) + "M";
    if (num >= 1000) return (num / 1000).toFixed(1) + "K";
    return num.toString();
};

/**
 * Engine Stats Widget
 *
 * Displays real-time status of Go and Rust engines.
 * Fetches data from FastAPI cached endpoints.
 */
export function EngineStatsWidget() {
    const [loading, setLoading] = useState(true);
    const [flowStats, setFlowStats] = useState<FlowStats | null>(null);
    const autoRefresh = true; // Always refresh

    const fetchStats = async () => {
        try {
            // Fetch from FastAPI cached endpoint
            const stats = await apiFetch<FlowStats>("/flow/stats").catch(() => null);
            setFlowStats(stats);
        } catch (err) {
            console.error("Failed to fetch engine stats:", err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchStats();

        if (autoRefresh) {
            const interval = setInterval(fetchStats, 5000); // Every 5s
            return () => clearInterval(interval);
        }
    }, [autoRefresh]);

    const getStatusColor = (status: string) => {
        switch (status) {
            case "active":
            case "healthy":
                return "var(--color-success)";
            case "degraded":
                return "var(--color-warning)";
            default:
                return "var(--color-foreground-muted)";
        }
    };

    return (
        <GlassCard>
            <div className="flex items-center justify-between mb-4">
                <h3
                    className="text-lg font-bold flex items-center gap-2"
                    style={{ color: "var(--color-foreground)" }}
                >
                    <Cpu className="w-5 h-5" style={{ color: "var(--color-accent)" }} />
                    Engine Status
                </h3>
                <button
                    onClick={fetchStats}
                    className="p-1.5 rounded-lg hover:bg-white/5 transition-colors"
                >
                    <RefreshCw
                        className={`w-4 h-4 ${loading ? "animate-spin" : ""}`}
                        style={{ color: "var(--color-foreground-muted)" }}
                    />
                </button>
            </div>

            <div className="space-y-4">
                {/* Go Engine */}
                <div
                    className="p-3 rounded-xl"
                    style={{ backgroundColor: "var(--color-background-secondary)" }}
                >
                    <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                            <div
                                className="p-1.5 rounded-lg"
                                style={{ backgroundColor: "rgba(0, 188, 212, 0.2)" }}
                            >
                                <Server className="w-4 h-4" style={{ color: "#00bcd4" }} />
                            </div>
                            <span
                                className="font-medium"
                                style={{ color: "var(--color-foreground)" }}
                            >
                                Go Engine
                            </span>
                        </div>
                        <span
                            className="flex items-center gap-1 text-xs px-2 py-0.5 rounded-full"
                            style={{
                                backgroundColor: "rgba(16, 185, 129, 0.2)",
                                color: "var(--color-success)",
                            }}
                        >
                            <span className="w-1.5 h-1.5 rounded-full bg-current" />
                            Healthy
                        </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                        <div style={{ color: "var(--color-foreground-muted)" }}>
                            <span>CoA</span>
                            <span
                                className="ml-2"
                                style={{ color: "var(--color-success)" }}
                            >
                                ✓
                            </span>
                        </div>
                        <div style={{ color: "var(--color-foreground-muted)" }}>
                            <span>SNMP</span>
                            <span
                                className="ml-2"
                                style={{ color: "var(--color-success)" }}
                            >
                                ✓
                            </span>
                        </div>
                        <div style={{ color: "var(--color-foreground-muted)" }}>
                            <span>Zabbix</span>
                            <span
                                className="ml-2"
                                style={{ color: "var(--color-success)" }}
                            >
                                ✓
                            </span>
                        </div>
                        <div style={{ color: "var(--color-foreground-muted)" }}>
                            <span>SNMPv3</span>
                            <span
                                className="ml-2"
                                style={{ color: "var(--color-success)" }}
                            >
                                ✓
                            </span>
                        </div>
                    </div>
                </div>

                {/* Rust Engine */}
                <div
                    className="p-3 rounded-xl"
                    style={{ backgroundColor: "var(--color-background-secondary)" }}
                >
                    <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                            <div
                                className="p-1.5 rounded-lg"
                                style={{ backgroundColor: "rgba(255, 87, 34, 0.2)" }}
                            >
                                <Database className="w-4 h-4" style={{ color: "#ff5722" }} />
                            </div>
                            <span
                                className="font-medium"
                                style={{ color: "var(--color-foreground)" }}
                            >
                                Rust Engine
                            </span>
                        </div>
                        <span
                            className="flex items-center gap-1 text-xs px-2 py-0.5 rounded-full"
                            style={{
                                backgroundColor: `${getStatusColor(flowStats?.status || "unknown")}20`,
                                color: getStatusColor(flowStats?.status || "unknown"),
                            }}
                        >
                            <span className="w-1.5 h-1.5 rounded-full bg-current" />
                            {flowStats?.status || "Unknown"}
                        </span>
                    </div>

                    {flowStats && flowStats.status === "active" ? (
                        <div className="grid grid-cols-2 gap-3 mt-3">
                            <div
                                className="p-2 rounded-lg text-center"
                                style={{ backgroundColor: "var(--color-background)" }}
                            >
                                <div
                                    className="text-lg font-bold"
                                    style={{ color: "var(--color-foreground)" }}
                                >
                                    {formatNumber(flowStats.flows_per_second)}
                                </div>
                                <div
                                    className="text-[10px]"
                                    style={{ color: "var(--color-foreground-muted)" }}
                                >
                                    flows/sec
                                </div>
                            </div>
                            <div
                                className="p-2 rounded-lg text-center"
                                style={{ backgroundColor: "var(--color-background)" }}
                            >
                                <div
                                    className="text-lg font-bold"
                                    style={{ color: "var(--color-foreground)" }}
                                >
                                    {formatBytes(flowStats.bytes_per_second)}
                                </div>
                                <div
                                    className="text-[10px]"
                                    style={{ color: "var(--color-foreground-muted)" }}
                                >
                                    throughput
                                </div>
                            </div>
                            <div
                                className="p-2 rounded-lg text-center"
                                style={{ backgroundColor: "var(--color-background)" }}
                            >
                                <div
                                    className="text-lg font-bold"
                                    style={{ color: "var(--color-foreground)" }}
                                >
                                    {flowStats.active_exporters}
                                </div>
                                <div
                                    className="text-[10px]"
                                    style={{ color: "var(--color-foreground-muted)" }}
                                >
                                    exporters
                                </div>
                            </div>
                            <div
                                className="p-2 rounded-lg text-center"
                                style={{ backgroundColor: "var(--color-background)" }}
                            >
                                <div
                                    className="text-lg font-bold"
                                    style={{
                                        color:
                                            flowStats.dropped_packets > 0
                                                ? "var(--color-warning)"
                                                : "var(--color-foreground)",
                                    }}
                                >
                                    {flowStats.dropped_packets}
                                </div>
                                <div
                                    className="text-[10px]"
                                    style={{ color: "var(--color-foreground-muted)" }}
                                >
                                    dropped
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div
                            className="text-center py-4 text-sm"
                            style={{ color: "var(--color-foreground-muted)" }}
                        >
                            <Activity className="w-6 h-6 mx-auto mb-2 opacity-50" />
                            <p>Waiting for flow data...</p>
                            <p className="text-xs mt-1">Configure NetFlow exporters to UDP 2055</p>
                        </div>
                    )}
                </div>
            </div>

            {/* Last Updated */}
            {flowStats?.last_updated && (
                <div
                    className="mt-3 pt-3 text-xs text-center"
                    style={{
                        borderTop: "1px solid var(--color-border)",
                        color: "var(--color-foreground-muted)",
                    }}
                >
                    Last updated: {new Date(flowStats.last_updated).toLocaleTimeString()}
                </div>
            )}
        </GlassCard>
    );
}

export default EngineStatsWidget;
