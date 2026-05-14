/**
 * Monitoring API Service - CNIAP Frontend
 *
 * Provides monitoring and alerting functionality:
 * - Infrastructure alerts (from Zabbix webhooks)
 * - Network health assessment
 * - Correlated events with actionable insights
 *
 * [SECURE SDLC] Type-safe monitoring service integration
 */

import { apiFetch } from "@/lib/api-client";

// ─── Types ───────────────────────────────────────────────────────────────────

export type AlertStatus = "active" | "acknowledged" | "resolved";
export type AlertSeverity = "information" | "warning" | "average" | "high" | "disaster";

export interface Alert {
    id: number;
    source: string;
    external_id: string | null;
    host: string;
    host_ip: string | null;
    severity: AlertSeverity;
    title: string;
    description: string | null;
    status: AlertStatus;
    triggered_at: string;
    acknowledged_at: string | null;
    acknowledged_by: string | null;
    resolved_at: string | null;
}

export interface MonitoringSummary {
    total_alerts: number;
    active_alerts: number;
    acknowledged_alerts: number;
    resolved_today: number;
    by_severity: Record<string, number>;
}

export interface NetworkHealth {
    status: "healthy" | "degraded" | "critical";
    health_score: number;
    active_incidents: number;
    degraded_services: string[];
    top_issues: {
        title: string;
        severity: string;
        recommendation: string;
    }[];
}

export interface CorrelatedEvent {
    id: string;
    correlation_type: string;
    severity: string;
    title: string;
    description: string;
    related_hosts: string[];
    related_events: string[];
    first_seen: string;
    last_updated: string;
    is_resolved: boolean;
    recommended_actions: string[];
}

// ─── API Functions ───────────────────────────────────────────────────────────

export const monitoringService = {
    /**
     * Get all alerts with optional filters
     */
    getAlerts: async (params?: {
        status?: AlertStatus;
        severity?: AlertSeverity;
        host?: string;
        limit?: number;
    }): Promise<Alert[]> => {
        const searchParams = new URLSearchParams();
        if (params?.status) searchParams.set("status", params.status);
        if (params?.severity) searchParams.set("severity", params.severity);
        if (params?.host) searchParams.set("host", params.host);
        if (params?.limit) searchParams.set("limit", params.limit.toString());
        const query = searchParams.toString();
        return apiFetch<Alert[]>(`/monitoring/alerts${query ? `?${query}` : ""}`);
    },

    /**
     * Get only active (unresolved) alerts for dashboard
     */
    getActiveAlerts: async (limit: number = 50): Promise<Alert[]> => {
        return apiFetch<Alert[]>(`/monitoring/alerts/active?limit=${limit}`);
    },

    /**
     * Get a specific alert by ID
     */
    getAlert: async (alertId: number): Promise<Alert> => {
        return apiFetch<Alert>(`/monitoring/alerts/${alertId}`);
    },

    /**
     * Acknowledge an alert
     */
    acknowledgeAlert: async (alertId: number, acknowledgedBy: string): Promise<Alert> => {
        return apiFetch<Alert>(`/monitoring/alerts/${alertId}/acknowledge`, {
            method: "POST",
            body: JSON.stringify({ acknowledged_by: acknowledgedBy }),
        });
    },

    /**
     * Manually resolve an alert
     */
    resolveAlert: async (alertId: number): Promise<Alert> => {
        return apiFetch<Alert>(`/monitoring/alerts/${alertId}/resolve`, {
            method: "POST",
        });
    },

    /**
     * Get monitoring summary for dashboard widgets
     */
    getSummary: async (): Promise<MonitoringSummary> => {
        return apiFetch<MonitoringSummary>("/monitoring/summary");
    },

    /**
     * Get comprehensive network health assessment
     */
    getNetworkHealth: async (): Promise<NetworkHealth> => {
        return apiFetch<NetworkHealth>("/monitoring/network/health");
    },

    /**
     * Get correlated network events with actionable insights
     */
    getCorrelatedEvents: async (params?: {
        severity?: string;
        correlationType?: string;
        includeResolved?: boolean;
    }): Promise<CorrelatedEvent[]> => {
        const searchParams = new URLSearchParams();
        if (params?.severity) searchParams.set("severity", params.severity);
        if (params?.correlationType) searchParams.set("correlation_type", params.correlationType);
        if (params?.includeResolved !== undefined) {
            searchParams.set("include_resolved", params.includeResolved.toString());
        }
        const query = searchParams.toString();
        return apiFetch<CorrelatedEvent[]>(`/monitoring/network/correlations${query ? `?${query}` : ""}`);
    },

    /**
     * Trigger sync of Zabbix problems into correlation engine
     */
    syncCorrelations: async (): Promise<{ success: boolean; synced: number }> => {
        return apiFetch<{ success: boolean; synced: number }>("/monitoring/network/correlations/sync", {
            method: "POST",
        });
    },

    /**
     * Acknowledge a correlated event group
     */
    acknowledgeCorrelation: async (eventId: string): Promise<{ success: boolean }> => {
        return apiFetch<{ success: boolean }>(`/monitoring/network/correlations/${eventId}/acknowledge`, {
            method: "POST",
        });
    },

    // ─── Helpers ─────────────────────────────────────────────────────────────

    /**
     * Get severity color class
     */
    getSeverityColor: (severity: string): string => {
        const colors: Record<string, string> = {
            disaster: "text-red-500",
            high: "text-orange-500",
            average: "text-yellow-500",
            warning: "text-amber-400",
            information: "text-blue-400",
        };
        return colors[severity] || "text-gray-400";
    },

    /**
     * Get severity badge variant
     */
    getSeverityVariant: (severity: string): "destructive" | "warning" | "info" | "muted" => {
        const variants: Record<string, "destructive" | "warning" | "info" | "muted"> = {
            disaster: "destructive",
            high: "destructive",
            average: "warning",
            warning: "warning",
            information: "info",
        };
        return variants[severity] || "muted";
    },

    /**
     * Get status color class
     */
    getStatusColor: (status: string): string => {
        const colors: Record<string, string> = {
            active: "text-red-500",
            acknowledged: "text-amber-500",
            resolved: "text-green-500",
        };
        return colors[status] || "text-gray-400";
    },
};

export default monitoringService;
