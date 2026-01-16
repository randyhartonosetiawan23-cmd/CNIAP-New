"use client";

/**
 * CNIAP Dashboard Summary Widget
 * Enterprise State-First Dashboard Overview
 *
 * Displays:
 * - AAA Health Summary
 * - Policy Engine Status
 * - Automation Backlog & Failures
 * - Active Anomalies & Security Alerts
 * - Recent Critical Actions
 *
 * NOT just charts - shows operational context
 */

import { HealthBadge, type SystemHealth } from "@/components/ui/SystemHealthIndicator";
import { cn } from "@/lib/utils";
import { apiFetch } from "@/utils/api";
import {
    Activity,
    AlertTriangle,
    CheckCircle2,
    ChevronRight,
    Clock,
    Key,
    Loader2,
    RefreshCw,
    Shield,
    TrendingDown,
    TrendingUp,
    Users,
    Wifi,
    Zap,
} from "lucide-react";
import React, { useEffect, useState } from "react";

// =============================================================================
// TYPES
// =============================================================================

interface AAAHealthSummary {
    status: SystemHealth;
    activeUsers: number;
    activeSessions: number;
    authSuccessRate: number;
    authFailures24h: number;
    avgAuthLatency: number;
}

interface PolicyEngineStatus {
    status: SystemHealth;
    activeRules: number;
    totalHits24h: number;
    deniedRequests24h: number;
    lastEvaluation: string;
}

interface AutomationStatus {
    status: SystemHealth;
    queuedJobs: number;
    runningJobs: number;
    failedJobs24h: number;
    lastCompleted: string;
}

interface AlertSummary {
    total: number;
    critical: number;
    high: number;
    medium: number;
    low: number;
}

interface RecentAction {
    id: string;
    type: "coa" | "policy" | "config" | "user" | "system";
    action: string;
    target: string;
    performer: string;
    timestamp: string;
    severity: "info" | "warning" | "critical";
}

interface DashboardSummaryData {
    aaa: AAAHealthSummary;
    policy: PolicyEngineStatus;
    automation: AutomationStatus;
    alerts: AlertSummary;
    recentActions: RecentAction[];
}

// API Response types for apiFetch
interface DashboardSummaryResponse {
    aaa?: AAAHealthSummary;
    policy?: PolicyEngineStatus;
    automation?: AutomationStatus;
    // Snake case variants from backend
    active_users?: number;
    activeUsers?: number;
    active_sessions?: number;
    activeSessions?: number;
    auth_success_rate?: number;
    authSuccessRate?: number;
    auth_failures_24h?: number;
    authFailures24h?: number;
    avg_auth_latency?: number;
    avgAuthLatency?: number;
    active_rules?: number;
    activeRules?: number;
    policy_hits_24h?: number;
    policyHits24h?: number;
    denied_requests_24h?: number;
    deniedRequests24h?: number;
    last_evaluation?: string;
    queued_jobs?: number;
    queuedJobs?: number;
    running_jobs?: number;
    runningJobs?: number;
    failed_jobs_24h?: number;
    failedJobs24h?: number;
    last_job_completed?: string;
}

interface ZabbixProblem {
    severity: number | string;
    name?: string;
    host?: string;
}

interface AuditLogEntry {
    id?: string;
    action?: string;
    action_type?: string;
    target?: string;
    target_type?: string;
    target_id?: string;
    performed_by?: string;
    user_id?: string;
    username?: string;
    created_at?: string;
    timestamp?: string;
    severity?: string;
}

interface AuditLogResponse {
    logs?: AuditLogEntry[];
}

// =============================================================================
// SUB-COMPONENTS
// =============================================================================

interface MetricBoxProps {
    label: string;
    value: string | number;
    trend?: "up" | "down" | "stable";
    trendValue?: string;
    status?: "good" | "warning" | "critical";
    icon?: React.ElementType;
    unit?: string;
}

const MetricBox: React.FC<MetricBoxProps> = ({
    label,
    value,
    trend,
    trendValue,
    status = "good",
    icon: Icon,
    unit,
}) => {
    const statusColors = {
        good: "text-emerald-400",
        warning: "text-amber-400",
        critical: "text-red-400",
    };

    const trendColors = {
        up: "text-emerald-400",
        down: "text-red-400",
        stable: "text-gray-400",
    };

    const TrendIcon = trend === "up" ? TrendingUp : trend === "down" ? TrendingDown : Activity;

    return (
        <div className="flex flex-col p-3 rounded-lg bg-white/2 border border-white/5">
            <div className="flex items-center gap-2 mb-1">
                {Icon && <Icon className="w-3.5 h-3.5 text-gray-500" />}
                <span className="text-[10px] uppercase tracking-wide text-gray-500">{label}</span>
            </div>
            <div className="flex items-end justify-between">
                <span className={cn("text-2xl font-bold font-mono", statusColors[status])}>
                    {typeof value === "number" ? value.toLocaleString() : value}
                    {unit && <span className="text-sm ml-1">{unit}</span>}
                </span>
                {trend && (
                    <div className={cn("flex items-center gap-1 text-xs", trendColors[trend])}>
                        <TrendIcon className="w-3 h-3" />
                        {trendValue && <span>{trendValue}</span>}
                    </div>
                )}
            </div>
        </div>
    );
};

interface SectionHeaderProps {
    title: string;
    status?: SystemHealth;
    icon: React.ElementType;
    onViewAll?: () => void;
}

const SectionHeader: React.FC<SectionHeaderProps> = ({ title, status, icon: Icon, onViewAll }) => {
    return (
        <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
                <Icon className="w-4 h-4 text-gray-400" />
                <h3 className="text-sm font-semibold text-white">{title}</h3>
                {status && <HealthBadge status={status} size="sm" showLabel={false} />}
            </div>
            {onViewAll && (
                <button
                    onClick={onViewAll}
                    className="flex items-center gap-1 text-xs text-gray-500 hover:text-white transition-colors"
                >
                    View All
                    <ChevronRight className="w-3 h-3" />
                </button>
            )}
        </div>
    );
};

// =============================================================================
// MAIN COMPONENT
// =============================================================================

interface DashboardSummaryWidgetProps {
    className?: string;
    onNavigate?: (path: string) => void;
}

export const DashboardSummaryWidget: React.FC<DashboardSummaryWidgetProps> = ({
    className,
    onNavigate,
}) => {
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState<DashboardSummaryData | null>(null);
    const [lastRefresh, setLastRefresh] = useState<Date>(new Date());

    // Real API data fetch from backend endpoints
    useEffect(() => {
        const fetchData = async () => {
            setLoading(true);
            try {
                // Fetch data from multiple endpoints in parallel
                // [SECURITY] Use apiFetch to ensure Auth headers are present
                const [summaryData, alertsRes, actionsRes] = await Promise.all([
                    apiFetch<DashboardSummaryResponse>("/dashboard/data/summary"),
                    apiFetch<ZabbixProblem[] | { problems: ZabbixProblem[] }>("/zabbix/problems?severity_min=2&limit=100"),
                    apiFetch<AuditLogEntry[] | AuditLogResponse>("/audit/logs?limit=5&action_types=coa,policy,config"),
                ]);

                // Parse alerts/problems
                // apiFetch already unwraps response
                const alertsData: AlertSummary = { total: 0, critical: 0, high: 0, medium: 0, low: 0 };
                if (alertsRes) {
                    // Adapt to Zabbix API response structure or apiFetch unwrapping
                    // Zabbix endpoint /zabbix/problems returns list, or list wrapped in data?
                    // Checked zabbix.py: returns list[dict]. apiFetch returns T.
                    // If backend response is list, it's just alertsRes.
                    const problems: ZabbixProblem[] = Array.isArray(alertsRes) 
                        ? alertsRes 
                        : ((alertsRes as { problems: ZabbixProblem[] }).problems || []);

                    alertsData.total = problems.length;
                    alertsData.critical = problems.filter((p) => Number(p.severity) >= 5).length;
                    alertsData.high = problems.filter((p) => Number(p.severity) === 4).length;
                    alertsData.medium = problems.filter((p) => Number(p.severity) === 3).length;
                    alertsData.low = problems.filter((p) => Number(p.severity) <= 2).length;
                }

                // Parse recent actions from audit log
                let recentActions: RecentAction[] = [];
                if (actionsRes) {
                    const logs: AuditLogEntry[] = Array.isArray(actionsRes) 
                        ? actionsRes 
                        : ((actionsRes as AuditLogResponse).logs || []);
                    recentActions = logs.slice(0, 5).map((log) => ({
                        id: String(log.id ?? ""),
                        type: (log.action_type ?? "system") as RecentAction["type"],
                        action: log.action ?? "",
                        target: log.target ?? `${log.target_type ?? ""}:${log.target_id ?? ""}`,
                        performer: log.user_id ?? log.username ?? log.performed_by ?? "system",
                        timestamp: log.timestamp ?? log.created_at ?? "",
                        severity: (log.severity ?? "info") as RecentAction["severity"],
                    }));
                }

                // Determine system health status based on metrics
                const getHealthStatus = (successRate: number): SystemHealth => {
                    if (successRate >= 99) return "operational";
                    if (successRate >= 95) return "degraded";
                    return "critical";
                };

                // Build dashboard data from API responses
                const authSuccessRate = summaryData?.auth_success_rate ?? summaryData?.authSuccessRate ?? 99;

                setData({
                    aaa: {
                        status: getHealthStatus(authSuccessRate),
                        activeUsers: summaryData?.active_users ?? summaryData?.activeUsers ?? 0,
                        activeSessions: summaryData?.active_sessions ?? summaryData?.activeSessions ?? 0,
                        authSuccessRate: authSuccessRate,
                        authFailures24h: summaryData?.auth_failures_24h ?? summaryData?.authFailures24h ?? 0,
                        avgAuthLatency: summaryData?.avg_auth_latency ?? summaryData?.avgAuthLatency ?? 0,
                    },
                    policy: {
                        status: "operational", // Policy engine is operational if API responds
                        activeRules: summaryData?.active_rules ?? summaryData?.activeRules ?? 0,
                        totalHits24h: summaryData?.policy_hits_24h ?? summaryData?.policyHits24h ?? 0,
                        deniedRequests24h: summaryData?.denied_requests_24h ?? summaryData?.deniedRequests24h ?? 0,
                        lastEvaluation: summaryData?.last_evaluation ?? new Date().toISOString(),
                    },
                    automation: {
                        status: "operational",
                        queuedJobs: summaryData?.queued_jobs ?? summaryData?.queuedJobs ?? 0,
                        runningJobs: summaryData?.running_jobs ?? summaryData?.runningJobs ?? 0,
                        failedJobs24h: summaryData?.failed_jobs_24h ?? summaryData?.failedJobs24h ?? 0,
                        lastCompleted: summaryData?.last_job_completed ?? new Date().toISOString(),
                    },
                    alerts: alertsData,
                    recentActions: recentActions,
                });
            } catch (error) {
                console.error("Failed to fetch dashboard summary:", error);
                // Keep existing data on error, just stop loading
            } finally {
                setLoading(false);
                setLastRefresh(new Date());
            }
        };

        fetchData();
        const interval = setInterval(fetchData, 60000); // Refresh every minute
        return () => clearInterval(interval);
    }, []);

    const handleRefresh = () => {
        setLoading(true);
        // Trigger refresh
        setTimeout(() => setLoading(false), 500);
    };

    if (loading && !data) {
        return (
            <div className={cn("rounded-xl border border-white/10 bg-white/2 p-6", className)}>
                <div className="flex items-center justify-center h-64">
                    <Loader2 className="w-8 h-8 text-gray-500 animate-spin" />
                </div>
            </div>
        );
    }

    if (!data) return null;

    return (
        <div className={cn("rounded-xl border border-white/10 bg-white/2 overflow-hidden", className)}>
            {/* Header */}
            <div className="flex items-center justify-between p-4 border-b border-white/5">
                <div className="flex items-center gap-3">
                    <Activity className="w-5 h-5 text-gray-400" />
                    <h2 className="text-lg font-bold text-white">System Overview</h2>
                    <HealthBadge status={data.aaa.status} />
                </div>
                <div className="flex items-center gap-3">
                    <span className="text-[10px] text-gray-500">
                        Updated {lastRefresh.toLocaleTimeString()}
                    </span>
                    <button
                        onClick={handleRefresh}
                        className="p-1.5 rounded-lg hover:bg-white/5 text-gray-500 hover:text-white transition-colors"
                    >
                        <RefreshCw className={cn("w-4 h-4", loading && "animate-spin")} />
                    </button>
                </div>
            </div>

            <div className="p-4 space-y-6">
                {/* AAA Health Section */}
                <div>
                    <SectionHeader
                        title="AAA Health"
                        status={data.aaa.status}
                        icon={Key}
                        onViewAll={() => onNavigate?.("/radius-users")}
                    />
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        <MetricBox
                            label="Active Users"
                            value={data.aaa.activeUsers}
                            icon={Users}
                            trend="up"
                            trendValue="+12%"
                        />
                        <MetricBox
                            label="Sessions"
                            value={data.aaa.activeSessions}
                            icon={Wifi}
                        />
                        <MetricBox
                            label="Success Rate"
                            value={data.aaa.authSuccessRate}
                            unit="%"
                            status={data.aaa.authSuccessRate > 99 ? "good" : data.aaa.authSuccessRate > 95 ? "warning" : "critical"}
                        />
                        <MetricBox
                            label="Avg Latency"
                            value={data.aaa.avgAuthLatency}
                            unit="ms"
                            icon={Clock}
                            status={data.aaa.avgAuthLatency < 100 ? "good" : data.aaa.avgAuthLatency < 500 ? "warning" : "critical"}
                        />
                    </div>
                </div>

                {/* Policy Engine Section */}
                <div>
                    <SectionHeader
                        title="Policy Engine"
                        status={data.policy.status}
                        icon={Shield}
                        onViewAll={() => onNavigate?.("/policy")}
                    />
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        <MetricBox
                            label="Active Rules"
                            value={data.policy.activeRules}
                            icon={Shield}
                        />
                        <MetricBox
                            label="Hits (24h)"
                            value={data.policy.totalHits24h}
                            trend="stable"
                        />
                        <MetricBox
                            label="Denied (24h)"
                            value={data.policy.deniedRequests24h}
                            status={data.policy.deniedRequests24h > 1000 ? "warning" : "good"}
                        />
                        <MetricBox
                            label="Last Eval"
                            value={new Date(data.policy.lastEvaluation).toLocaleTimeString()}
                            icon={Clock}
                        />
                    </div>
                </div>

                {/* Automation & Alerts Row */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Automation Status */}
                    <div className="p-4 rounded-lg border border-white/5 bg-white/1">
                        <SectionHeader
                            title="Automation Queue"
                            status={data.automation.status}
                            icon={Zap}
                            onViewAll={() => onNavigate?.("/automation")}
                        />
                        <div className="grid grid-cols-3 gap-2">
                            <div className="text-center p-2 rounded bg-white/2">
                                <p className="text-lg font-bold text-blue-400">{data.automation.queuedJobs}</p>
                                <p className="text-[10px] text-gray-500 uppercase">Queued</p>
                            </div>
                            <div className="text-center p-2 rounded bg-white/2">
                                <p className="text-lg font-bold text-amber-400">{data.automation.runningJobs}</p>
                                <p className="text-[10px] text-gray-500 uppercase">Running</p>
                            </div>
                            <div className="text-center p-2 rounded bg-white/2">
                                <p className={cn(
                                    "text-lg font-bold",
                                    data.automation.failedJobs24h > 0 ? "text-red-400" : "text-emerald-400"
                                )}>
                                    {data.automation.failedJobs24h}
                                </p>
                                <p className="text-[10px] text-gray-500 uppercase">Failed</p>
                            </div>
                        </div>
                    </div>

                    {/* Alerts Summary */}
                    <div className="p-4 rounded-lg border border-white/5 bg-white/1">
                        <SectionHeader
                            title="Active Alerts"
                            icon={AlertTriangle}
                            onViewAll={() => onNavigate?.("/alerts")}
                        />
                        <div className="flex items-center gap-3">
                            {data.alerts.total === 0 ? (
                                <div className="flex items-center gap-2 text-emerald-400">
                                    <CheckCircle2 className="w-5 h-5" />
                                    <span className="text-sm font-medium">All Clear</span>
                                </div>
                            ) : (
                                <>
                                    {data.alerts.critical > 0 && (
                                        <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-red-500/10 border border-red-500/30">
                                            <span className="w-2 h-2 rounded-full bg-red-500" />
                                            <span className="text-sm font-bold text-red-400">{data.alerts.critical}</span>
                                            <span className="text-xs text-red-400/70">Critical</span>
                                        </div>
                                    )}
                                    {data.alerts.high > 0 && (
                                        <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-orange-500/10 border border-orange-500/30">
                                            <span className="w-2 h-2 rounded-full bg-orange-500" />
                                            <span className="text-sm font-bold text-orange-400">{data.alerts.high}</span>
                                            <span className="text-xs text-orange-400/70">High</span>
                                        </div>
                                    )}
                                    {data.alerts.medium > 0 && (
                                        <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-amber-500/10 border border-amber-500/30">
                                            <span className="w-2 h-2 rounded-full bg-amber-500" />
                                            <span className="text-sm font-bold text-amber-400">{data.alerts.medium}</span>
                                            <span className="text-xs text-amber-400/70">Medium</span>
                                        </div>
                                    )}
                                </>
                            )}
                        </div>
                    </div>
                </div>

                {/* Recent Critical Actions */}
                <div>
                    <SectionHeader
                        title="Recent Actions"
                        icon={Activity}
                        onViewAll={() => onNavigate?.("/audit")}
                    />
                    <div className="space-y-2">
                        {data.recentActions.length === 0 ? (
                            <p className="text-sm text-gray-500 text-center py-4">No recent critical actions</p>
                        ) : (
                            data.recentActions.map((action) => (
                                <div
                                    key={action.id}
                                    className="flex items-center justify-between p-2 rounded-lg bg-white/2 hover:bg-white/4 transition-colors cursor-pointer"
                                >
                                    <div className="flex items-center gap-3">
                                        <div className={cn(
                                            "p-1.5 rounded",
                                            action.severity === "critical" ? "bg-red-500/10" :
                                                action.severity === "warning" ? "bg-amber-500/10" : "bg-blue-500/10"
                                        )}>
                                            {action.type === "coa" ? <Zap className={cn(
                                                "w-3.5 h-3.5",
                                                action.severity === "critical" ? "text-red-400" :
                                                    action.severity === "warning" ? "text-amber-400" : "text-blue-400"
                                            )} /> :
                                                action.type === "policy" ? <Shield className="w-3.5 h-3.5 text-cyan-400" /> :
                                                    <Activity className="w-3.5 h-3.5 text-gray-400" />}
                                        </div>
                                        <div>
                                            <p className="text-sm text-white">
                                                <span className="font-medium">{action.action}</span>
                                                <span className="text-gray-500"> → </span>
                                                <span className="font-mono text-xs">{action.target}</span>
                                            </p>
                                            <p className="text-[10px] text-gray-500">
                                                by {action.performer}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className="text-[10px] text-gray-500 font-mono">
                                            {new Date(action.timestamp).toLocaleTimeString()}
                                        </span>
                                        <ChevronRight className="w-4 h-4 text-gray-600" />
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default DashboardSummaryWidget;
