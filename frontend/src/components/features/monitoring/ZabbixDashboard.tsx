"use client";

import { Card } from "@/components/ui/Card";
import { apiFetch } from "@/lib/api-client";
import {
    Activity,
    AlertTriangle,
    CheckCircle2,
    Clock,
    RefreshCw,
    Shield,
    XCircle
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

interface ZabbixDashboardData {
    hosts: {
        total: number;
        online: number;
        offline: number;
        availability: number;
    };
    problems: {
        total: number;
        by_severity: {
            disaster: number;
            high: number;
            average: number;
            warning: number;
            info: number;
        };
    };
    last_updated: string | null;
    error?: string;
}

interface ZabbixProblem {
    eventid: string;
    name: string;
    severity: string;
    clock: string;
    hosts: Array<{ host: string; name: string }>;
}

const SEVERITY_COLORS: Record<string, string> = {
    "5": "var(--color-danger)", // Disaster
    "4": "#ef4444", // High
    "3": "var(--color-warning)", // Average
    "2": "#f59e0b", // Warning
    "1": "var(--color-primary)", // Info
    "0": "var(--color-foreground-muted)", // Not classified
};

const SEVERITY_NAMES: Record<string, string> = {
    "5": "Disaster",
    "4": "High",
    "3": "Average",
    "2": "Warning",
    "1": "Info",
    "0": "Not Classified",
};

/**
 * Zabbix Monitoring Dashboard Widget
 *
 * Shows unified view of Zabbix monitoring data via CNIAP proxy.
 * [SECURITY] All data fetched through authenticated FastAPI endpoints.
 */
export function ZabbixDashboard() {
    const [data, setData] = useState<ZabbixDashboardData | null>(null);
    const [problems, setProblems] = useState<ZabbixProblem[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            const [dashboardRes, problemsRes] = await Promise.all([
                apiFetch<ZabbixDashboardData>("/zabbix/dashboard").catch(() => null),
                apiFetch<ZabbixProblem[]>("/zabbix/problems?limit=10").catch(() => []),
            ]);

            if (dashboardRes) {
                setData(dashboardRes);
                setError(dashboardRes.error || null);
            }
            setProblems(problemsRes || []);
        } catch {
            setError("Failed to fetch Zabbix data");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const initialTimer = setTimeout(() => {
            void fetchData();
        }, 0);
        const interval = setInterval(() => {
            void fetchData();
        }, 60000); // Refresh every minute
        return () => {
            clearTimeout(initialTimer);
            clearInterval(interval);
        };
    }, [fetchData]);

    if (loading && !data) {
        return (
            <Card className="h-full">
                <div className="flex items-center justify-center h-48">
                    <RefreshCw
                        className="w-8 h-8 animate-spin"
                        style={{ color: "var(--color-primary)" }}
                    />
                </div>
            </Card>
        );
    }

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <h2
                    className="text-xl font-bold flex items-center gap-2"
                    style={{ color: "var(--color-foreground)" }}
                >
                    <Shield className="w-6 h-6" style={{ color: "#D32F2F" }} />
                    Zabbix Monitoring
                </h2>
                <button
                    onClick={fetchData}
                    className="p-2 rounded-lg hover:bg-[rgba(255,255,255,0.05)] transition-colors"
                    disabled={loading}
                >
                    <RefreshCw
                        className={`w-5 h-5 ${loading ? "animate-spin" : ""}`}
                        style={{ color: "var(--color-foreground-muted)" }}
                    />
                </button>
            </div>

            {error && (
                <div
                    className="p-3 rounded-lg text-sm flex items-center gap-2"
                    style={{
                        backgroundColor: "rgba(239, 68, 68, 0.1)",
                        color: "var(--color-danger)",
                    }}
                >
                    <AlertTriangle className="w-4 h-4" />
                    {error}
                </div>
            )}

            {/* Stats Grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {/* Online Hosts */}
                <Card className="text-center p-4">
                    <div
                        className="text-3xl font-bold"
                        style={{ color: "var(--color-success)" }}
                    >
                        {data?.hosts.online || 0}
                    </div>
                    <div
                        className="text-xs mt-1 flex items-center justify-center gap-1"
                        style={{ color: "var(--color-foreground-muted)" }}
                    >
                        <CheckCircle2 className="w-3 h-3" />
                        Online
                    </div>
                </Card>

                {/* Offline Hosts */}
                <Card className="text-center p-4">
                    <div
                        className="text-3xl font-bold"
                        style={{ color: "var(--color-danger)" }}
                    >
                        {data?.hosts.offline || 0}
                    </div>
                    <div
                        className="text-xs mt-1 flex items-center justify-center gap-1"
                        style={{ color: "var(--color-foreground-muted)" }}
                    >
                        <XCircle className="w-3 h-3" />
                        Offline
                    </div>
                </Card>

                {/* Active Problems */}
                <Card className="text-center p-4">
                    <div
                        className="text-3xl font-bold"
                        style={{
                            color:
                                (data?.problems.total || 0) > 0
                                    ? "var(--color-warning)"
                                    : "var(--color-success)",
                        }}
                    >
                        {data?.problems.total || 0}
                    </div>
                    <div
                        className="text-xs mt-1 flex items-center justify-center gap-1"
                        style={{ color: "var(--color-foreground-muted)" }}
                    >
                        <AlertTriangle className="w-3 h-3" />
                        Problems
                    </div>
                </Card>

                {/* Availability */}
                <Card className="text-center p-4">
                    <div
                        className="text-3xl font-bold"
                        style={{ color: "var(--color-primary)" }}
                    >
                        {data?.hosts.availability.toFixed(1) || 0}%
                    </div>
                    <div
                        className="text-xs mt-1 flex items-center justify-center gap-1"
                        style={{ color: "var(--color-foreground-muted)" }}
                    >
                        <Activity className="w-3 h-3" />
                        Availability
                    </div>
                </Card>
            </div>

            {/* Problems by Severity */}
            {data?.problems.by_severity && (
                <Card>
                    <h3
                        className="text-sm font-semibold mb-3"
                        style={{ color: "var(--color-foreground)" }}
                    >
                        Problems by Severity
                    </h3>
                    <div className="flex gap-4 flex-wrap">
                        {Object.entries(data.problems.by_severity).map(([key, count]) => (
                            <div key={key} className="flex items-center gap-2">
                                <span
                                    className="w-3 h-3 rounded-full"
                                    style={{
                                        backgroundColor:
                                            key === "disaster"
                                                ? "#dc2626"
                                                : key === "high"
                                                    ? "#ef4444"
                                                    : key === "average"
                                                        ? "#f59e0b"
                                                        : key === "warning"
                                                            ? "#fbbf24"
                                                            : "#6b7280",
                                    }}
                                />
                                <span
                                    className="text-xs capitalize"
                                    style={{ color: "var(--color-foreground-muted)" }}
                                >
                                    {key}: {count}
                                </span>
                            </div>
                        ))}
                    </div>
                </Card>
            )}

            {/* Active Problems List */}
            <Card>
                <h3
                    className="text-sm font-semibold mb-3 flex items-center gap-2"
                    style={{ color: "var(--color-foreground)" }}
                >
                    <AlertTriangle className="w-4 h-4" />
                    Active Problems
                </h3>

                {problems.length === 0 ? (
                    <div
                        className="text-center py-8 text-sm"
                        style={{ color: "var(--color-foreground-muted)" }}
                    >
                        <CheckCircle2
                            className="w-8 h-8 mx-auto mb-2"
                            style={{ color: "var(--color-success)" }}
                        />
                        No active problems
                    </div>
                ) : (
                    <div className="space-y-2">
                        {problems.slice(0, 5).map((problem) => (
                            <div
                                key={problem.eventid}
                                className="flex items-center justify-between p-3 rounded-lg"
                                style={{ backgroundColor: "var(--color-background-secondary)" }}
                            >
                                <div className="flex items-center gap-3">
                                    <span
                                        className="w-2 h-2 rounded-full"
                                        style={{
                                            backgroundColor:
                                                SEVERITY_COLORS[problem.severity] ||
                                                "var(--color-foreground-muted)",
                                        }}
                                    />
                                    <div>
                                        <div
                                            className="text-sm font-medium"
                                            style={{ color: "var(--color-foreground)" }}
                                        >
                                            {problem.name}
                                        </div>
                                        <div
                                            className="text-xs"
                                            style={{ color: "var(--color-foreground-muted)" }}
                                        >
                                            {problem.hosts[0]?.name || "Unknown host"}
                                        </div>
                                    </div>
                                </div>
                                <div className="text-right">
                                    <div
                                        className="text-xs font-medium"
                                        style={{
                                            color:
                                                SEVERITY_COLORS[problem.severity] ||
                                                "var(--color-foreground-muted)",
                                        }}
                                    >
                                        {SEVERITY_NAMES[problem.severity] || "Unknown"}
                                    </div>
                                    <div
                                        className="text-xs flex items-center gap-1"
                                        style={{ color: "var(--color-foreground-muted)" }}
                                    >
                                        <Clock className="w-3 h-3" />
                                        {new Date(parseInt(problem.clock) * 1000).toLocaleTimeString()}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </Card>

            {/* Last Updated */}
            {data?.last_updated && (
                <div
                    className="text-xs text-center"
                    style={{ color: "var(--color-foreground-muted)" }}
                >
                    Last updated: {new Date(data.last_updated).toLocaleString()}
                </div>
            )}
        </div>
    );
}

export default ZabbixDashboard;
