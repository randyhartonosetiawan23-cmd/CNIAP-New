"use client";

import { GlassCard } from "@/components/ui/GlassCard";
import type { EnterpriseWidgetProps } from "@/types/widget-enterprise";
import dynamic from "next/dynamic";
import React from "react";
// ============================================================================
// WIDGET LAZY LOADING - Performance Optimization
// ============================================================================

const WidgetSkeleton = () => (
    <GlassCard className="h-full w-full animate-pulse bg-surface/50" />
);

// KPI Widgets (Live Data from APIs)
const SessionWidget = dynamic(() => import("./widgets/SessionWidget"), { loading: () => <WidgetSkeleton /> });
const HostStatusWidget = dynamic(() => import("./widgets/HostStatusWidget"), { loading: () => <WidgetSkeleton /> });
const BandwidthWidget = dynamic(() => import("./widgets/BandwidthWidget"), { loading: () => <WidgetSkeleton /> });
const AnomalyWidget = dynamic(() => import("./widgets/AnomalyWidget"), { loading: () => <WidgetSkeleton /> });
const AuthStatusWidget = dynamic(() => import("./widgets/AuthStatusWidget"), { loading: () => <WidgetSkeleton /> });
const DeviceHealthWidget = dynamic(() => import("./widgets/DeviceHealthWidget"), { loading: () => <WidgetSkeleton /> });

// Chart Widgets
const TrafficWidget = dynamic(() => import("./widgets/TrafficWidget"), { loading: () => <WidgetSkeleton /> });
const AlertsWidget = dynamic(() => import("./widgets/AlertsWidget"), { loading: () => <WidgetSkeleton /> });
const UsersWidget = dynamic(() => import("./widgets/UsersWidget"), { loading: () => <WidgetSkeleton /> });

// Map Widgets
const TopologyWidget = dynamic(() => import("./widgets/TopologyWidget"), { loading: () => <WidgetSkeleton /> });

// Enterprise State-First Widgets
const SystemOverviewWidget = dynamic(() => import("./widgets/SystemOverviewWidget"), { loading: () => <WidgetSkeleton /> });

// Placeholder for future widgets
// const WidgetPlaceholder = ... (Removed as unused)

// ============================================================================
// WIDGET REGISTRY - Full Dashboard Customization
// Use React.ComponentType to support both FC and class components
// ============================================================================

export const WIDGET_REGISTRY: Record<string, React.ComponentType<EnterpriseWidgetProps>> = {
    // ─── State-First Overview (Enterprise) ─────────────────────────────
    "overview-system": SystemOverviewWidget,

    // ─── KPI Widgets (Live Data) ───────────────────────────────────────
    "kpi-sessions": SessionWidget,
    "kpi-hosts": HostStatusWidget,
    "kpi-bandwidth": BandwidthWidget,
    "kpi-anomalies": AnomalyWidget,
    "kpi-auth": AuthStatusWidget,
    "kpi-devices": DeviceHealthWidget,

    // ─── Chart Widgets ─────────────────────────────────────────────────
    "chart-traffic": TrafficWidget,
    "chart-users": UsersWidget,

    // ─── List Widgets ──────────────────────────────────────────────────
    "list-alerts": AlertsWidget,

    // ─── Map Widgets ───────────────────────────────────────────────────
    "map-topology": TopologyWidget,
    "map-network": TopologyWidget, // Alias to TopologyWidget for full implementation

    // ─── Legacy Aliases (for backward compatibility) ───────────────────
    "kpi-users": SessionWidget,
    "kpi-traffic": BandwidthWidget,
    "kpi-nas": DeviceHealthWidget,
    "kpi-alerts": AnomalyWidget,
};

// ============================================================================
// WIDGET INFO - For Widget Selector UI
// ============================================================================

export interface WidgetInfo {
    id: string;
    name: string;
    description: string;
    category: "overview" | "kpi" | "chart" | "list" | "map";
    defaultSize: { w: number; h: number };
}

export const WIDGET_CATALOG: WidgetInfo[] = [
    // State-First Overview (Enterprise)
    { id: "overview-system", name: "System Overview", description: "Enterprise state-first operational dashboard", category: "overview" as const, defaultSize: { w: 12, h: 6 } },
    // KPIs
    { id: "kpi-sessions", name: "Active Sessions", description: "Live RADIUS session count", category: "kpi", defaultSize: { w: 3, h: 2 } },
    { id: "kpi-hosts", name: "Host Status", description: "Zabbix hosts online/offline", category: "kpi", defaultSize: { w: 3, h: 2 } },
    { id: "kpi-bandwidth", name: "Bandwidth", description: "Daily bandwidth consumption", category: "kpi", defaultSize: { w: 3, h: 2 } },
    { id: "kpi-anomalies", name: "AI Anomalies", description: "ML-detected network anomalies", category: "kpi", defaultSize: { w: 3, h: 2 } },
    { id: "kpi-auth", name: "Auth Status", description: "Authentication success rate", category: "kpi", defaultSize: { w: 3, h: 2 } },
    { id: "kpi-devices", name: "NAS Devices", description: "Network device health", category: "kpi", defaultSize: { w: 3, h: 2 } },
    // Charts
    { id: "chart-traffic", name: "Traffic Chart", description: "Real-time traffic visualization", category: "chart", defaultSize: { w: 8, h: 4 } },
    { id: "chart-users", name: "User Distribution", description: "User distribution by group", category: "chart", defaultSize: { w: 4, h: 3 } },
    // Lists
    { id: "list-alerts", name: "Alerts List", description: "Recent system alerts", category: "list", defaultSize: { w: 4, h: 4 } },
    // Maps
    { id: "map-topology", name: "Topology Map", description: "Interactive network topology", category: "map", defaultSize: { w: 12, h: 5 } },
];

// ============================================================================
// WIDGET RENDERER - Dynamic Component Loading
// ============================================================================

import type { CustomizationConfig, WidgetContext, WidgetDefinition, WidgetInteractionHandler } from "@/types/widget-enterprise";

interface WidgetWrapperProps {
    id: string;
    // Props required by EnterpriseWidgetProps
    definition: WidgetDefinition;
    context: WidgetContext;
    customization?: CustomizationConfig; // Added
    onInteraction?: WidgetInteractionHandler;
}

export const WidgetRenderer: React.FC<WidgetWrapperProps> = ({ id, definition, context, customization, onInteraction }) => {
    const Component = WIDGET_REGISTRY[id];

    if (!Component) {
        return (
            <GlassCard className="h-full flex items-center justify-center text-danger border-danger/20">
                Unknown Widget: {id}
            </GlassCard>
        );
    }

    return (
        <div className="h-full w-full">
            <Component
                definition={definition}
                context={context}
                customization={customization} // Pass customization
                onInteraction={onInteraction}
            />
        </div>
    );
};
