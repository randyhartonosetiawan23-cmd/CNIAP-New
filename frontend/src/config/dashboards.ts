/**
 * CNIAP Operations Center - Standard Dashboard Configuration
 * 
 * Defines the enterprise-grade initial layout for the NOC environment.
 */

import type { Dashboard } from "@/types/widget";

export const DEFAULT_DASHBOARD: Dashboard = {
    id: "ops-executive",
    name: "Executive Overview",
    layout: [
        // Top Row: Quick Stats Bar
        { id: "quick-stats", definitionId: "stats.quick", config: { title: "Quick Stats" }, layout: { x: 0, y: 0, w: 12, h: 2 } },

        // Second Row: Executive AI Summary + Sessions
        { id: "exec-summary", definitionId: "dashboard.summary", config: { title: "System Overview" }, layout: { x: 0, y: 2, w: 8, h: 4 } },
        { id: "active-sessions", definitionId: "sessions.active", config: { title: "Active Sessions" }, layout: { x: 8, y: 2, w: 4, h: 4 } },

        // Third Row: Real-time Traffic + Bandwidth Gauge + Alert Feed
        { id: "chart-traffic", definitionId: "net.traffic-live", config: { title: "Real-time Network Telemetry" }, layout: { x: 0, y: 6, w: 6, h: 4 } },
        { id: "bandwidth-gauge", definitionId: "bandwidth.gauge", config: { title: "Bandwidth Utilization" }, layout: { x: 6, y: 6, w: 3, h: 4 } },
        { id: "alerts-feed", definitionId: "alerts.feed", config: { title: "Alert Feed" }, layout: { x: 9, y: 6, w: 3, h: 4 } },

        // Bottom Row: Critical Infrastructure Visuals
        { id: "infra-honeycomb", definitionId: "zabbix.honeycomb", config: { title: "Node Health Matrix" }, layout: { x: 0, y: 10, w: 8, h: 4 } },
        { id: "top-domains", definitionId: "net.top-domains", config: { title: "High Volume Domains" }, layout: { x: 8, y: 10, w: 4, h: 4 } },
    ],
    isLocked: false,
};

export const ENGINEERING_DASHBOARD: Dashboard = {
    id: "ops-engineering",
    name: "Engineering & Infrastructure",
    layout: [
        // Mission Control View
        { id: "map-core", definitionId: "zabbix.map", config: { title: "Global Infrastructure Fabric" }, layout: { x: 0, y: 0, w: 8, h: 7 } },
        { id: "infra-honeycomb-eng", definitionId: "zabbix.honeycomb", config: { title: "Cluster Status" }, layout: { x: 8, y: 0, w: 4, h: 4 } },
        { id: "inf-issues", definitionId: "zabbix.problems", config: { title: "Engineering Alert Stream" }, layout: { x: 8, y: 4, w: 4, h: 3 } },

        // Bottom telemetry
        { id: "inf-hosts", definitionId: "zabbix.hosts", config: { title: "Managed Node Directory" }, layout: { x: 0, y: 7, w: 12, h: 4 } },
    ],
    isLocked: false,
};

// Network Operations Dashboard
export const NETWORK_OPS_DASHBOARD: Dashboard = {
    id: "ops-network",
    name: "Network Operations",
    layout: [
        // Top: Bandwidth + Traffic Heatmap
        { id: "net-bandwidth", definitionId: "bandwidth.gauge", config: { title: "Bandwidth" }, layout: { x: 0, y: 0, w: 4, h: 5 } },
        { id: "net-heatmap", definitionId: "net.traffic-heatmap", config: { title: "Traffic Density Map" }, layout: { x: 4, y: 0, w: 8, h: 5 } },

        // Middle: Live Traffic + Top Domains
        { id: "net-live", definitionId: "net.traffic-live", config: { title: "Real-time Traffic" }, layout: { x: 0, y: 5, w: 8, h: 4 } },
        { id: "net-domains", definitionId: "net.top-domains", config: { title: "Top Destinations" }, layout: { x: 8, y: 5, w: 4, h: 4 } },

        // Bottom: Sessions + Alerts
        { id: "net-sessions", definitionId: "sessions.active", config: { title: "Active Sessions" }, layout: { x: 0, y: 9, w: 6, h: 4 } },
        { id: "net-alerts", definitionId: "alerts.feed", config: { title: "Network Alerts" }, layout: { x: 6, y: 9, w: 6, h: 4 } },
    ],
    isLocked: false,
};

// Security Operations Center Dashboard
export const SECURITY_OPS_DASHBOARD: Dashboard = {
    id: "ops-security",
    name: "Security Operations",
    layout: [
        // Top Row: Threat Intelligence + System Health
        { id: "sec-threats", definitionId: "threat.intelligence", config: { title: "Threat Intelligence" }, layout: { x: 0, y: 0, w: 8, h: 6 } },
        { id: "sec-health", definitionId: "system.health", config: { title: "System Health" }, layout: { x: 8, y: 0, w: 4, h: 6 } },

        // Middle Row: Policy Compliance + RADIUS Accounting
        { id: "sec-compliance", definitionId: "policy.compliance", config: { title: "Policy Compliance" }, layout: { x: 0, y: 6, w: 6, h: 5 } },
        { id: "sec-radius", definitionId: "radius.accounting", config: { title: "RADIUS Accounting" }, layout: { x: 6, y: 6, w: 6, h: 5 } },

        // Bottom Row: Alert Feed + Active Sessions
        { id: "sec-alerts", definitionId: "alerts.feed", config: { title: "Security Alerts" }, layout: { x: 0, y: 11, w: 6, h: 4 } },
        { id: "sec-sessions", definitionId: "sessions.active", config: { title: "Active Sessions" }, layout: { x: 6, y: 11, w: 6, h: 4 } },
    ],
    isLocked: false,
};
