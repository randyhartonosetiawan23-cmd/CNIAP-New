import { Activity, AlertTriangle, Brain, Cpu, Gauge, Globe, HardDrive, Server, Shield, Sparkles, Wifi, Zap } from "lucide-react";
import React from 'react';

// =============================================================================
// WIDGET REGISTRY TYPES
// =============================================================================

export type WidgetType = "stat" | "chart" | "gauge" | "table" | "map" | "custom";
export type WidgetSize = "small" | "medium" | "large" | "full";

export interface WidgetDefinition {
    id: string; // Unique ID for the registry (e.g., "bandwidth-stat")
    name: string;
    description: string;
    type: WidgetType;
    defaultSize: WidgetSize;
    icon: React.ElementType;
    component?: React.ComponentType<unknown>; // React component to render
}

// =============================================================================
// REGISTRY DATA
// =============================================================================

export const WIDGET_REGISTRY: WidgetDefinition[] = [
    // --- MONITORING STATS ---
    {
        id: "stat-bandwidth",
        name: "Total Bandwidth",
        description: "Real-time aggregated throughput",
        type: "stat",
        defaultSize: "small",
        icon: Activity
    },
    {
        id: "stat-online-hosts",
        name: "Online Hosts",
        description: "Count of active NAS devices",
        type: "stat",
        defaultSize: "small",
        icon: Server
    },
    {
        id: "stat-active-alerts",
        name: "Active Alerts",
        description: "Count of critical and warning alerts",
        type: "stat",
        defaultSize: "small",
        icon: AlertTriangle
    },
    {
        id: "stat-ai-confidence",
        name: "AI Confidence",
        description: "ML Model prediction confidence score",
        type: "stat",
        defaultSize: "small",
        icon: Zap
    },

    // --- CHARTS & GRAPHS ---
    {
        id: "chart-throughput",
        name: "Throughput Trend",
        description: "Line chart of upload/download traffic over time",
        type: "chart",
        defaultSize: "large",
        icon: Activity
    },
    {
        id: "chart-cpu",
        name: "CPU Usage Trend",
        description: "Historical CPU utilization",
        type: "chart",
        defaultSize: "medium",
        icon: Cpu
    },
    {
        id: "chart-memory",
        name: "Memory Usage",
        description: "Historical memory consumption",
        type: "chart",
        defaultSize: "medium",
        icon: HardDrive
    },

    // --- TABLES & LISTS ---
    {
        id: "table-problems",
        name: "Active Problems",
        description: "List of current system issues from Zabbix",
        type: "table",
        defaultSize: "large",
        icon: AlertTriangle
    },
    {
        id: "table-traffic-anomalies",
        name: "Traffic Anomalies",
        description: "Detected traffic outliers (ML)",
        type: "table",
        defaultSize: "medium",
        icon: Shield
    },
    {
        id: "table-device-anomalies",
        name: "Device Anomalies",
        description: "Devices behaving abnormally",
        type: "table",
        defaultSize: "medium",
        icon: RouterIcon // Defined below
    },

    // --- GAUGES & STATUS ---
    {
        id: "gauge-health",
        name: "System Health",
        description: "Overall system health score",
        type: "gauge",
        defaultSize: "medium",
        icon: Gauge
    },
    {
        id: "map-topology",
        name: "Network Topology",
        description: "Geographic or logical map of devices",
        type: "map",
        defaultSize: "full",
        icon: Globe
    },

    // --- NEW: HEALTH & SECURITY ---
    {
        id: "deep-health",
        name: "Deep Health Status",
        description: "Real-time infrastructure dependency health",
        type: "custom",
        defaultSize: "medium",
        icon: Activity
    },
    {
        id: "security-alerts",
        name: "Security Alerts",
        description: "Brute force detection and security events",
        type: "custom",
        defaultSize: "medium",
        icon: Shield
    },

    // --- AI & INTELLIGENCE ---
    {
        id: "ai-recommendations",
        name: "AI Recommendations",
        description: "AI-generated actionable recommendations",
        type: "custom",
        defaultSize: "medium",
        icon: Sparkles
    },
    {
        id: "ai-status",
        name: "AI System Status",
        description: "ML model status and analysis summary",
        type: "stat",
        defaultSize: "small",
        icon: Brain
    }
];

function RouterIcon(props: React.SVGProps<SVGSVGElement>) {
    return <Wifi {...props} />;
}
