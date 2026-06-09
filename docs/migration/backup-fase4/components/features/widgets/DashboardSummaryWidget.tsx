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
 * Refactored to use BaseWidget and useWidgetData.
 */

import React, { useMemo } from "react";
import { BaseWidget } from "@/components/widgets/base/BaseWidget";
import { useWidgetData } from "@/hooks/useWidgetData";
import { apiFetch } from "@/lib/api-client";
import { motion } from "framer-motion";
import { AAAHealthSummary } from "./AAAHealthSummary";
import { PolicyEngineSummary } from "./PolicyEngineSummary";
import { AutomationStatusCard } from "./AutomationStatusCard";
import { AlertsSummaryCard } from "./AlertsSummaryCard";
import { RecentActionsList } from "./RecentActionsList";
import type { BaseWidgetProps } from "@/types/widget-base";

// =============================================================================
// TYPES
// =============================================================================

type SystemHealth = "operational" | "degraded" | "critical" | "maintenance";

interface AAAHealthSummaryData {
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
    aaa: AAAHealthSummaryData;
    policy: PolicyEngineStatus;
    automation: AutomationStatus;
    alerts: AlertSummary;
    recentActions: RecentAction[];
}

// API Response types helpers
interface DashboardSummaryResponse {
    aaa?: AAAHealthSummaryData;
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

interface DashboardSummaryWidgetProps extends Partial<BaseWidgetProps> {
    className?: string;
    onNavigate?: (path: string) => void;
}

export const DashboardSummaryWidget: React.FC<DashboardSummaryWidgetProps> = (props) => {
    const { className, onNavigate, ...baseProps } = props;

    const { data, state, refresh } = useWidgetData<DashboardSummaryData>({
        queryKey: ['dashboard-summary'],
        refreshInterval: 60,
        fetchFn: async () => {
            // Fetch data from multiple endpoints in parallel
            const [summaryData, alertsRes, actionsRes] = await Promise.all([
                apiFetch<DashboardSummaryResponse>("/dashboard/data/summary"),
                apiFetch<ZabbixProblem[] | { problems: ZabbixProblem[] }>("/zabbix/problems?severity_min=2&limit=100"),
                apiFetch<AuditLogEntry[] | AuditLogResponse>("/audit/logs?limit=5&action_types=coa,policy,config"),
            ]);

            // Parse alerts
            const alertsData: AlertSummary = { total: 0, critical: 0, high: 0, medium: 0, low: 0 };
            if (alertsRes) {
                const problems: ZabbixProblem[] = Array.isArray(alertsRes)
                    ? alertsRes
                    : ((alertsRes as { problems: ZabbixProblem[] }).problems || []);

                alertsData.total = problems.length;
                alertsData.critical = problems.filter((p) => Number(p.severity) >= 5).length;
                alertsData.high = problems.filter((p) => Number(p.severity) === 4).length;
                alertsData.medium = problems.filter((p) => Number(p.severity) === 3).length;
                alertsData.low = problems.filter((p) => Number(p.severity) <= 2).length;
            }

            // Parse recent actions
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

            // Determine health
            const getHealthStatus = (successRate: number): SystemHealth => {
                if (successRate >= 99) return "operational";
                if (successRate >= 95) return "degraded";
                return "critical";
            };

            const authSuccessRate = summaryData?.auth_success_rate ?? summaryData?.authSuccessRate ?? 99;

            return {
                aaa: {
                    status: getHealthStatus(authSuccessRate),
                    activeUsers: summaryData?.active_users ?? summaryData?.activeUsers ?? 0,
                    activeSessions: summaryData?.active_sessions ?? summaryData?.activeSessions ?? 0,
                    authSuccessRate: authSuccessRate,
                    authFailures24h: summaryData?.auth_failures_24h ?? summaryData?.authFailures24h ?? 0,
                    avgAuthLatency: summaryData?.avg_auth_latency ?? summaryData?.avgAuthLatency ?? 0,
                },
                policy: {
                    status: "operational",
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
            };
        }
    });

    const derivedState = useMemo(() => {
        if (state.status === 'idle' && !data) {
            return { ...state, status: 'empty' as const, error: undefined };
        }
        return state;
    }, [state, data]);

    return (
        <BaseWidget
            id="dashboard-summary"
            title="System Overview"
            {...baseProps}
            className={className}
            state={derivedState}
            onRefresh={refresh}
            config={{
                ...baseProps.config,
                category: 'system',
                colorScheme: data?.aaa.status === 'critical' ? 'danger' : data?.aaa.status === 'degraded' ? 'warning' : 'blue',
            }}
        >
            {data && (
                <motion.div
                    className="space-y-8"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4 }}
                >
                    {/* AAA Health Section */}
                    <AAAHealthSummary
                        status={data.aaa.status}
                        activeUsers={data.aaa.activeUsers}
                        activeSessions={data.aaa.activeSessions}
                        authSuccessRate={data.aaa.authSuccessRate}
                        avgAuthLatency={data.aaa.avgAuthLatency}
                        onViewAll={() => onNavigate?.("/radius/users")}
                    />

                    {/* Policy Engine Section */}
                    <PolicyEngineSummary
                        data={data.policy}
                        onNavigate={onNavigate}
                    />

                    {/* Automation & Alerts Row */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <AutomationStatusCard
                            data={data.automation}
                            onViewAll={() => onNavigate?.("/automation")}
                        />

                        <AlertsSummaryCard
                            data={data.alerts}
                            onViewAll={() => onNavigate?.("/alerts")}
                        />
                    </div>

                    {/* Recent Critical Actions */}
                    <RecentActionsList
                        data={data.recentActions}
                        onViewAll={() => onNavigate?.("/audit")}
                    />
                </motion.div>
            )}
        </BaseWidget>
    );
};

export default DashboardSummaryWidget;
