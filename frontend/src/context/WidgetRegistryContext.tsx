/**
 * Widget Registry Context - CNIAP v2 (Masterpiece Edition)
 * 
 * Central registry for all dashboard widgets with multi-dashboard support.
 * Standardized using the new BaseWidget hierarchy.
 */

"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import type { WidgetDefinition, WidgetInstance, WidgetConfig, Dashboard } from "@/types/widget";
import { generateUUID } from "@/lib/utils";
import {
    Activity,
    HardDrive,
    Users,
    Server,
    Globe,
    Bell,
    Gauge,
    Users2,
    Zap,
    ShieldAlert,
    HeartPulse,
    Cpu,
    Radio,
    LayoutDashboard,
    Hexagon,
    LineChart,
    TrendingUp,
    Map,
    AlertOctagon,
    Grid2X2,
    ShieldCheck,
    KeyRound,
    AlertTriangle,
    Brain,
    BarChart3
} from "lucide-react";

import dynamic from "next/dynamic";

// [DIAGNOSTIC] Loading Widget Registry with Dynamic Optimization
console.info('>>> INITIALIZING DYNAMIC WIDGET REGISTRY <<<');

const LoadingPlaceholder = () => (
    <div className="w-full h-full flex items-center justify-center bg-[rgba(255,255,255,0.02)] animate-pulse rounded-xl border border-[rgba(255,255,255,0.05)]">
        <div className="text-[10px] uppercase tracking-widest text-slate-500 font-bold">Initializing Widget...</div>
    </div>
);

import { DEFAULT_DASHBOARD, ENGINEERING_DASHBOARD, NETWORK_OPS_DASHBOARD, SECURITY_OPS_DASHBOARD, NOC_OVERVIEW_DASHBOARD } from "@/config/dashboards";

// --- DYNAMIC WIDGET ADAPTERS ---
const RadiusUserWidget = dynamic(() => import("@/components/features/widgets/RadiusUserWidget").then(m => m.RadiusUserWidget), { loading: LoadingPlaceholder });
const ZabbixWidgetAdapter = dynamic(() => import("@/components/features/widgets/ZabbixWidgetAdapter").then(m => m.ZabbixWidgetAdapter), { loading: LoadingPlaceholder });
const KPIStatWidget = dynamic(() => import("@/components/features/dashboard/widgets/KPIStatWidget").then(m => m.KPIStatWidget), { loading: LoadingPlaceholder });
const ResourceTrendWidget = dynamic(() => import("@/components/features/monitoring/ResourceTrendWidget").then(m => m.ResourceTrendWidget), { loading: LoadingPlaceholder });
const GaugeWidget = dynamic(() => import("@/components/features/monitoring/ZabbixWidgets").then(m => m.GaugeWidget), { loading: LoadingPlaceholder });
const HostNavigator = dynamic(() => import("@/components/features/monitoring/ZabbixWidgets").then(m => m.HostNavigator), { loading: LoadingPlaceholder });
const ProblemStatusWidget = dynamic(() => import("@/components/features/monitoring/ZabbixWidgets").then(m => m.ProblemStatusWidget), { loading: LoadingPlaceholder });
const TopDomainsWidget = dynamic(() => import("@/components/features/dashboard/widgets/TopDomainsWidget").then(m => m.TopDomainsWidget), { loading: LoadingPlaceholder });
const TrafficHeatmapWidget = dynamic(() => import("@/components/features/dashboard/widgets/TrafficHeatmapWidget"), { loading: LoadingPlaceholder });
const ZabbixMapWidget = dynamic(() => import("@/components/widgets/specialized/ZabbixMapWidget").then(m => m.ZabbixMapWidget), { loading: LoadingPlaceholder });
const SystemResourcesWidget = dynamic(() => import("@/components/widgets/kpi/SystemResourcesWidget").then(m => m.SystemResourcesWidget), { loading: LoadingPlaceholder });
const NetworkTrafficWidget = dynamic(() => import("@/components/widgets/charts/NetworkTrafficWidget").then(m => m.NetworkTrafficWidget), { loading: LoadingPlaceholder });
const HoneycombWidget = dynamic(() => import("@/components/features/monitoring/HoneycombWidget").then(m => m.HoneycombWidget), { loading: LoadingPlaceholder });
const DashboardSummaryWidget = dynamic(() => import("@/components/features/widgets/DashboardSummaryWidget").then(m => m.DashboardSummaryWidget), { loading: LoadingPlaceholder });

const ActiveSessionsWidget = dynamic(() => import("@/components/widgets/kpi/ActiveSessionsWidget").then(m => m.ActiveSessionsWidget), { loading: LoadingPlaceholder });
const AlertsFeedWidget = dynamic(() => import("@/components/widgets/lists/AlertsFeedWidget").then(m => m.AlertsFeedWidget), { loading: LoadingPlaceholder });
const QuickStatsWidget = dynamic(() => import("@/components/widgets/kpi/QuickStatsWidget").then(m => m.QuickStatsWidget), { loading: LoadingPlaceholder });
const BandwidthGaugeWidget = dynamic(() => import("@/components/widgets/charts/BandwidthGaugeWidget").then(m => m.BandwidthGaugeWidget), { loading: LoadingPlaceholder });
const PolicyComplianceWidget = dynamic(() => import("@/components/widgets/kpi/PolicyComplianceWidget").then(m => m.PolicyComplianceWidget), { loading: LoadingPlaceholder });
const RadiusAccountingWidget = dynamic(() => import("@/components/widgets/kpi/RadiusAccountingWidget").then(m => m.RadiusAccountingWidget), { loading: LoadingPlaceholder });
const ThreatIntelligenceWidget = dynamic(() => import("@/components/widgets/specialized/ThreatIntelligenceWidget").then(m => m.ThreatIntelligenceWidget), { loading: LoadingPlaceholder });
const SystemHealthWidget = dynamic(() => import("@/components/widgets/specialized/SystemHealthWidget").then(m => m.SystemHealthWidget), { loading: LoadingPlaceholder });
const SLARegistryWidget = dynamic(() => import("@/components/features/noc/NOCWidgets").then(m => m.SLARegistryWidget), { loading: LoadingPlaceholder });
const AIInsightsRegistryWidget = dynamic(() => import("@/components/features/noc/NOCWidgets").then(m => m.AIInsightsRegistryWidget), { loading: LoadingPlaceholder });
const ExternalSystemsRegistryWidget = dynamic(() => import("@/components/features/noc/NOCWidgets").then(m => m.ExternalSystemsRegistryWidget), { loading: LoadingPlaceholder });
const QuickActionsRegistryWidget = dynamic(() => import("@/components/features/noc/NOCWidgets").then(m => m.QuickActionsRegistryWidget), { loading: LoadingPlaceholder });
const IncidentSummaryWidget = dynamic(() => import("@/components/features/noc/IncidentSummaryWidget").then(m => m.IncidentSummaryWidget), { loading: LoadingPlaceholder });
const UsageHeatmap = dynamic(() => import("@/components/widgets/analytics/UsageHeatmap").then(m => m.UsageHeatmap), { loading: LoadingPlaceholder });
const ComparisonChart = dynamic(() => import("@/components/widgets/analytics/ComparisonChart").then(m => m.ComparisonChart), { loading: LoadingPlaceholder });
const AdminSessionsWidget = dynamic(() => import("@/components/widgets/kpi/AdminSessionsWidget").then(m => m.AdminSessionsWidget), { loading: LoadingPlaceholder });


// GOLDEN RADIUS OF DEFINITIONS - PRO LEVEL
const INITIAL_DEFINITIONS: WidgetDefinition[] = [
    // --- KPI METRICS (Infrastructure) ---
    {
        id: "sys.hosts",
        name: "Online Hosts",
        description: "Count of online infrastructure devices",
        icon: Server,
        category: "monitoring",
        type: "kpi",
        defaultConfig: { title: "Online Hosts", refreshInterval: 60, showHeader: false, dataSource: { provider: 'api' } },
        component: KPIStatWidget
    },
    {
        id: "sys.devices",
        name: "Managed Devices",
        description: "Total devices under management",
        icon: HardDrive,
        category: "monitoring",
        type: "kpi",
        defaultConfig: { title: "Managed Devices", refreshInterval: 60, showHeader: false, dataSource: { provider: 'api' } },
        component: KPIStatWidget
    },
    {
        id: "sys.resources",
        name: "System Resources",
        description: "CPU, Memory, and Storage live metrics",
        icon: Cpu,
        category: "system",
        type: "kpi",
        defaultConfig: { title: "System Resources", refreshInterval: 3, dataSource: { provider: 'api' } },
        component: SystemResourcesWidget
    },
    {
        id: "net.traffic",
        name: "Total Traffic",
        description: "Aggregated Network Throughput",
        icon: Radio,
        category: "traffic",
        type: "kpi",
        defaultConfig: { title: "Campus Total Traffic", refreshInterval: 5, showHeader: false, dataSource: { provider: 'api' } },
        component: KPIStatWidget
    },
    {
        id: "ops.incidents",
        name: "Active Incidents",
        description: "Current Critical Issues",
        icon: AlertOctagon,
        category: "monitoring",
        type: "kpi",
        defaultConfig: { title: "Critical Incidents", refreshInterval: 10, colorScheme: "danger", showHeader: false, dataSource: { provider: 'api' } },
        component: KPIStatWidget
    },
    {
        id: "dashboard.summary",
        name: "Executive Summary",
        description: "High-level overview of AAA, Policy, and Automation health",
        icon: LayoutDashboard,
        category: "monitoring",
        type: "kpi",
        defaultConfig: { title: "Executive Summary", refreshInterval: 60, showHeader: false, dataSource: { provider: 'api' } },
        component: DashboardSummaryWidget
    },
    {
        id: "zabbix.honeycomb",
        name: "Host Honeycomb",
        description: "Visual grid of host health status",
        icon: Hexagon,
        category: "monitoring",
        type: "chart",
        defaultConfig: {
            title: "Infrastructure Health",
            refreshInterval: 60,
            dataSource: { provider: 'zabbix', params: { itemKey: 'system.cpu.load[percpu,avg1]' } }
        },
        component: HoneycombWidget
    },

    // --- RICH TELEMETRY WIDGETS ---
    {
        id: "zabbix.graph",
        name: "Zabbix Telemetry",
        description: "Live area chart from Zabbix host metric",
        icon: LineChart,
        category: "monitoring",
        type: "chart",
        defaultConfig: {
            title: "Metric Visualization",
            refreshInterval: 60,
            dataSource: {
                provider: 'zabbix',
                params: { hostId: "10084", itemKey: "system.cpu.util" }
            }
        },
        component: ZabbixWidgetAdapter
    },
    {
        id: "radius.online",
        name: "RADIUS Sessions (Live)",
        description: "Live session list with CoA actions and per-user detail",
        icon: Users,
        category: "network",
        type: "list",
        defaultConfig: { title: "Online Users", refreshInterval: 30, dataSource: { provider: 'radius' } },
        component: RadiusUserWidget
    },

    // --- ANALYTICS & TRENDS ---
    {
        id: "net.trend",
        name: "Traffic Trend",
        description: "Historical bandwidth usage chart",
        icon: TrendingUp,
        category: "traffic",
        type: "chart",
        defaultConfig: { title: "Network Traffic Trend", type: "network", refreshInterval: 30, dataSource: { provider: 'api' } },
        component: ResourceTrendWidget
    },
    {
        id: "net.top-domains",
        name: "Top Domains",
        description: "Most visited domains by bandwidth/hits",
        icon: Globe,
        category: "traffic",
        type: "list",
        defaultConfig: { title: "Top Domains", refreshInterval: 60, dataSource: { provider: 'api', params: { limit: 10 } } },
        component: TopDomainsWidget
    },
    {
        id: "zabbix.gauge",
        name: "Metric Gauge",
        description: "Radial gauge for single metric monitoring",
        icon: Activity,
        category: "monitoring",
        type: "kpi",
        defaultConfig: { title: "Infra Load", refreshInterval: 60, dataSource: { provider: 'zabbix' } },
        component: GaugeWidget
    },
    {
        id: "zabbix.map",
        name: "Network Topology Map",
        description: "Visual topology of core infrastructure from Zabbix",
        icon: Map,
        category: "monitoring",
        type: "map",
        defaultConfig: { title: "Campus Topology", mapId: "1", refreshInterval: 300, dataSource: { provider: 'zabbix' } },
        component: ZabbixMapWidget
    },
    {
        id: "zabbix.problems",
        name: "Infrastructure Issues",
        description: "Active Zabbix problem list with severity levels",
        icon: AlertOctagon,
        category: "monitoring",
        type: "list",
        defaultConfig: { title: "Infra Critical Issues", refreshInterval: 30, dataSource: { provider: 'zabbix' } },
        component: ProblemStatusWidget
    },
    {
        id: "zabbix.hosts",
        name: "Host Intelligence",
        description: "Search and navigate zabbix hosts and their latest data",
        icon: Server,
        category: "monitoring",
        type: "list",
        defaultConfig: { title: "Infrastructure Navigator", refreshInterval: 60, dataSource: { provider: 'zabbix' } },
        component: HostNavigator
    },

    {
        id: "net.traffic-heatmap",
        name: "Traffic Density",
        description: "Heatmap of traffic intensity (Hour vs Day)",
        icon: Grid2X2,
        category: "analytics",
        type: "chart",
        defaultConfig: { title: "Network Heatmap", refreshInterval: 300, dataSource: { provider: 'api' } },
        component: TrafficHeatmapWidget
    },
    {
        id: "net.traffic-live",
        name: "Live Network Traffic",
        description: "Real-time inbound/outbound traffic monitor with neon styling",
        icon: Activity,
        category: "network",
        type: "chart",
        defaultConfig: { title: "Live Traffic", refreshInterval: 2, dataSource: { provider: 'api' } },
        component: NetworkTrafficWidget
    },

    // --- NEW ENHANCED WIDGETS ---
    {
        id: "sessions.active",
        name: "Sessions Overview",
        description: "High-level session KPI with trends and distribution",
        icon: Users2,
        category: "network",
        type: "kpi",
        defaultConfig: { title: "Active Sessions", refreshInterval: 15, dataSource: { provider: 'api' } },
        component: ActiveSessionsWidget
    },
    {
        id: "alerts.feed",
        name: "Alert Feed",
        description: "Real-time stream of system alerts with severity filtering",
        icon: Bell,
        category: "monitoring",
        type: "list",
        defaultConfig: { title: "Alert Feed", refreshInterval: 10, dataSource: { provider: 'api' } },
        component: AlertsFeedWidget
    },
    {
        id: "stats.quick",
        name: "Quick Stats",
        description: "Compact overview of key metrics with sparklines",
        icon: Zap,
        category: "monitoring",
        type: "kpi",
        defaultConfig: { title: "Quick Stats", refreshInterval: 30, showHeader: false, dataSource: { provider: 'api' } },
        component: QuickStatsWidget
    },
    {
        id: "bandwidth.gauge",
        name: "Bandwidth Gauge",
        description: "Radial gauge for bandwidth utilization monitoring",
        icon: Gauge,
        category: "network",
        type: "chart",
        defaultConfig: { title: "Bandwidth", refreshInterval: 5, dataSource: { provider: 'api' } },
        component: BandwidthGaugeWidget
    },
    // --- SECURITY & COMPLIANCE WIDGETS ---
    {
        id: "policy.compliance",
        name: "Policy Compliance",
        description: "Policy compliance status with visual indicators and category breakdown",
        icon: ShieldCheck,
        category: "security",
        type: "kpi",
        defaultConfig: { title: "Policy Compliance", refreshInterval: 60, dataSource: { provider: 'api' } },
        component: PolicyComplianceWidget
    },
    {
        id: "radius.accounting",
        name: "RADIUS Accounting",
        description: "Real-time RADIUS authentication and accounting metrics",
        icon: KeyRound,
        category: "network",
        type: "kpi",
        defaultConfig: { title: "RADIUS Accounting", refreshInterval: 15, dataSource: { provider: 'radius' } },
        component: RadiusAccountingWidget
    },
    {
        id: "threat.intelligence",
        name: "Threat Intelligence",
        description: "Security threat feed with geolocation and risk assessment",
        icon: ShieldAlert,
        category: "security",
        type: "list",
        defaultConfig: { title: "Threat Intelligence", refreshInterval: 30, dataSource: { provider: 'api' } },
        component: ThreatIntelligenceWidget
    },
    {
        id: "system.health",
        name: "System Health",
        description: "Consolidated health status for all integrated systems",
        icon: HeartPulse,
        category: "monitoring",
        type: "kpi",
        defaultConfig: { title: "System Health", refreshInterval: 30, dataSource: { provider: 'api' } },
        component: SystemHealthWidget
    },
    // --- NOC SPECIALIZED WIDGETS ---
    {
        id: "noc.sla",
        name: "SLA Compliance",
        description: "Real-time SLA tracking against targets",
        icon: ShieldCheck,
        category: "analytics",
        type: "kpi",
        defaultConfig: { title: "Network Availability", refreshInterval: 60, target: 99.9 },
        component: SLARegistryWidget
    },
    {
        id: "noc.incidents",
        name: "Unified Incidents",
        description: "Priority incident stream from all sources",
        icon: AlertTriangle,
        category: "monitoring",
        type: "list",
        defaultConfig: { title: "Active Incidents", refreshInterval: 30, limit: 10 },
        component: IncidentSummaryWidget
    },
    {
        id: "noc.ai-insights",
        name: "AI Insights",
        description: "ML-powered anomaly detection and recommendations",
        icon: Brain,
        category: "analytics",
        type: "list",
        defaultConfig: { title: "AI Intelligence", refreshInterval: 60, limit: 5 },
        component: AIInsightsRegistryWidget
    },
    {
        id: "noc.external-status",
        name: "External Systems",
        description: "Health status of upstream and external dependencies",
        icon: Globe,
        category: "monitoring",
        type: "list",
        defaultConfig: { title: "External Status", refreshInterval: 60 },
        component: ExternalSystemsRegistryWidget
    },
    {
        id: "noc.quick-actions",
        name: "Operator Actions",
        description: "Contextual commands for active incidents",
        icon: Zap,
        category: "system",
        type: "list",
        defaultConfig: { title: "Quick Actions" },
        component: QuickActionsRegistryWidget
    },
    {
        id: "analytics.usage-heatmap",
        name: "Usage Heatmap",
        description: "Hourly/Daily distribution of network load",
        icon: Grid2X2,
        category: "analytics",
        type: "chart",
        defaultConfig: { title: "Network Activity Heatmap", refreshInterval: 300 },
        component: UsageHeatmap
    },
    {
        id: "analytics.performance-comparison",
        name: "Performance Comparison",
        description: "Cross-entity performance analysis",
        icon: BarChart3,
        category: "analytics",
        type: "chart",
        defaultConfig: { title: "Group Performance", refreshInterval: 60 },
        component: ComparisonChart
    },
    {
        id: "sessions.admin",
        name: "Admin Sessions",
        description: "Active infrastructure management sessions (Admin Realm)",
        icon: ShieldCheck,
        category: "security",
        type: "kpi",
        defaultConfig: { title: "Management Access", refreshInterval: 15, dataSource: { provider: 'radius' } },
        component: AdminSessionsWidget
    },
].map((def) => ({
    ...def,
    defaultConfig: {
        ...def.defaultConfig,
        category: def.category as WidgetDefinition["category"],
    },
})) as WidgetDefinition[];

// GOLDEN DASHBOARD DEFAULT LAYOUT
const INITIAL_DASHBOARDS = [DEFAULT_DASHBOARD, ENGINEERING_DASHBOARD, NETWORK_OPS_DASHBOARD, SECURITY_OPS_DASHBOARD, NOC_OVERVIEW_DASHBOARD];

interface WidgetRegistryContextType {
    definitions: WidgetDefinition[];
    dashboards: Dashboard[];
    activeDashboardId: string;
    activeDashboard: Dashboard | undefined;
    registerWidget: (def: WidgetDefinition) => void;
    createDashboard: (name: string) => void;
    deleteDashboard: (id: string) => void;
    switchDashboard: (id: string) => void;
    renameDashboard: (id: string, newName: string) => void;
    addWidgetInstance: (defId: string) => void;
    removeWidgetInstance: (instanceId: string) => void;
    updateWidgetConfig: (instanceId: string, config: WidgetConfig) => void;
    updateDashboardMetadata: (id: string, metadata: { name?: string; color?: string; tags?: string[] }) => void;
    saveLayout: (newLayout: WidgetInstance[]) => void;
    resetToDefault: () => void;
}

const WidgetRegistryContext = createContext<WidgetRegistryContextType | undefined>(undefined);

export function WidgetRegistryProvider({ children }: { children: React.ReactNode }) {
    const [definitions, setDefinitions] = useState<WidgetDefinition[]>(INITIAL_DEFINITIONS as unknown as WidgetDefinition[]);
    const [dashboards, setDashboards] = useState<Dashboard[]>(INITIAL_DASHBOARDS);
    const [activeDashboardId, setActiveDashboardId] = useState<string>(DEFAULT_DASHBOARD.id);
    const [isHydrated, setIsHydrated] = useState(false);

    // Initial load logic - Client Side Hydration
    useEffect(() => {
        if (typeof window !== 'undefined') {
            const savedDashboards = localStorage.getItem("cniap_dashboards_v2");
            if (savedDashboards) {
                try {
                    const parsed = JSON.parse(savedDashboards);
                    if (Array.isArray(parsed) && parsed.length > 0) {
                        // Using a timeout to avoid sync setState in effect
                        setTimeout(() => {
                            setDashboards(parsed);
                            const savedActiveId = localStorage.getItem("cniap_active_dashboard_id_v2");
                            if (savedActiveId && parsed.find((d: Dashboard) => d.id === savedActiveId)) {
                                setActiveDashboardId(savedActiveId);
                            } else {
                                setActiveDashboardId(parsed[0].id);
                            }
                        }, 0);
                    }
                } catch (e) {
                    console.error("Failed to load dashboards", e);
                }
            }
            setTimeout(() => setIsHydrated(true), 0);
        }
    }, []);

    // Save to local storage on change
    useEffect(() => {
        if (isHydrated && dashboards.length > 0) {
            localStorage.setItem("cniap_dashboards_v2", JSON.stringify(dashboards));
        }
    }, [dashboards, isHydrated]);

    useEffect(() => {
        if (isHydrated && activeDashboardId) {
            localStorage.setItem("cniap_active_dashboard_id_v2", activeDashboardId);
        }
    }, [activeDashboardId, isHydrated]);

    const activeDashboard = dashboards.find(d => d.id === activeDashboardId);

    // Actions
    const registerWidget = (def: WidgetDefinition) => {
        setDefinitions(prev => [...prev.filter(d => d.id !== def.id), def]);
    };

    const createDashboard = (name: string) => {
        const newDashboard: Dashboard = {
            id: generateUUID(),
            name: name,
            layout: [],
            isLocked: false
        };
        setDashboards(prev => [...prev, newDashboard]);
        setActiveDashboardId(newDashboard.id);
    };

    const deleteDashboard = (id: string) => {
        if (dashboards.length <= 1) return;
        const newDashboards = dashboards.filter(d => d.id !== id);
        setDashboards(newDashboards);
        if (activeDashboardId === id) {
            setActiveDashboardId(newDashboards[0].id);
        }
    };

    const switchDashboard = (id: string) => {
        if (dashboards.some(d => d.id === id)) {
            setActiveDashboardId(id);
        }
    };

    const renameDashboard = (id: string, newName: string) => {
        setDashboards(prev => prev.map(d => d.id === id ? { ...d, name: newName } : d));
    };

    const updateDashboardMetadata = (id: string, metadata: { name?: string; color?: string; tags?: string[] }) => {
        setDashboards(prev => prev.map(d => d.id === id ? { ...d, ...metadata } : d));
    };

    const addWidgetInstance = (defId: string) => {
        const def = definitions.find(d => d.id === defId);
        if (!def || !activeDashboard) return;

        const newInstance: WidgetInstance = {
            id: generateUUID(),
            definitionId: defId,
            config: { ...def.defaultConfig },
            layout: { x: 0, y: Infinity, w: 4, h: 4 }
        };

        setDashboards(prev => prev.map(d =>
            d.id === activeDashboardId
                ? { ...d, layout: [...d.layout, newInstance] }
                : d
        ));
    };

    const removeWidgetInstance = (instanceId: string) => {
        if (!activeDashboard) return;
        setDashboards(prev => prev.map(d =>
            d.id === activeDashboardId
                ? { ...d, layout: d.layout.filter((i: WidgetInstance) => i.id !== instanceId) }
                : d
        ));
    };

    const updateWidgetConfig = (instanceId: string, config: WidgetConfig) => {
        if (!activeDashboard) return;
        setDashboards(prev => prev.map((d: Dashboard) =>
            d.id === activeDashboardId
                ? {
                    ...d,
                    layout: d.layout.map((i: WidgetInstance) =>
                        i.id === instanceId ? { ...i, config: { ...i.config, ...config } } : i
                    )
                }
                : d
        ));
    };

    const saveLayout = (newLayout: WidgetInstance[]) => {
        if (!activeDashboard) return;
        setDashboards(prev => prev.map(d =>
            d.id === activeDashboardId
                ? { ...d, layout: newLayout }
                : d
        ));
    };

    const resetToDefault = () => {
        setDashboards([DEFAULT_DASHBOARD]);
        setActiveDashboardId(DEFAULT_DASHBOARD.id);
        localStorage.removeItem("cniap_dashboards_v2");
        localStorage.removeItem("cniap_active_dashboard_id_v2");
    };

    return (
        <WidgetRegistryContext.Provider value={{
            definitions,
            dashboards,
            activeDashboardId,
            activeDashboard,
            registerWidget,
            createDashboard,
            deleteDashboard,
            switchDashboard,
            renameDashboard,
            updateDashboardMetadata,
            addWidgetInstance,
            removeWidgetInstance,
            updateWidgetConfig,
            saveLayout,
            resetToDefault
        }}>
            {children}
        </WidgetRegistryContext.Provider>
    );
}

export const useWidgetRegistry = () => {
    const context = useContext(WidgetRegistryContext);
    if (!context) throw new Error("useWidgetRegistry must be used within WidgetRegistryProvider");
    return context;
};
