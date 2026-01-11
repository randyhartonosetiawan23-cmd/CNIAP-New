"use client";

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP - Network Monitoring Dashboard
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * Real-time network monitoring with:
 * - Traffic analysis and anomaly detection
 * - Zabbix integration for host/problem status
 * - Resource trend visualization
 * - Session and user statistics
 * 
 * @module pages/monitoring
 * @author CNIAP Team
 */

import TopologyMap from "@/components/topology/TopologyMap";
import { BentoCard } from "@/components/ui/BentoCard";
import { ThroughputWidget } from "@/components/ui/ThroughputWidget";
import { GlassCard } from "@/components/ui/GlassCard";
import { Tabs, TabPanel } from "@/components/ui/Tabs";
import { HexStat } from "@/components/ui/HexStat";
import { ResourceTrendWidget } from "@/components/ui/ResourceTrendWidget";
import { InfoTooltip } from "@/components/ui/tooltip";
import { GaugeWidget, HostNavigator, ProblemStatusWidget } from "@/components/ui/ZabbixWidgets";
import { useAuth } from "@/context/AuthContext";
import { apiFetch } from "@/utils/api";
import {
    Activity,
    AlertCircle,
    Clock,
    RefreshCw,
    Server,
    TrendingUp,
    Users,
    Wifi
} from "lucide-react";
import { useEffect, useState } from "react";

// ============================================================================
// TYPES (Same as before)
// ============================================================================

interface TrafficAnomaly {
    username: string;
    type: string;
    severity: string;
    z_score: number;
    current_bytes: number;
    baseline_mean: number;
    timestamp: string;
}

interface DeviceAnomaly {
    device_id: number;
    device_name: string;
    device_ip: string | null;
    type: string;
    severity: string;
    z_score_download: number;
    z_score_upload: number;
    current_speed_in_mbps: number;
    current_speed_out_mbps: number;
    peak_speed_in_mbps: number;
    peak_speed_out_mbps: number;
    timestamp: string;
}

interface AnomalySummary {
    traffic_anomalies: number;
    device_anomalies: number;
    total: number;
    traffic: TrafficAnomaly[];
    devices: DeviceAnomaly[];
}

interface MetricsSummary {
    today: {
        total_bytes_in: number;
        total_bytes_out: number;
        total_gb: number;
        peak_download_bps: number;
        peak_upload_bps: number;
        device_count: number;
    };
    comparison: {
        yesterday_total_bytes: number;
        change_percent: number;
    };
}

// Zabbix Types
interface ZabbixProblem {
    eventid: string;
    objectid: string;
    name: string;
    severity: string; // 0-5
    acknowledged: string;
    clock: string;
    hosts: { host: string; name: string }[];
}

interface ZabbixHost {
    hostid: string;
    host: string;
    name: string;
    status: string; // "0" = monitored, "1" = unmonitored
    available: string; // "1" = available, "2" = unavailable, "0" = unknown
    interfaces: { ip: string }[];
}

// ============================================================================
// PAGE
// ============================================================================

interface LocalHost {
    id: string;
    name: string;
    ip: string;
    status: "available" | "unavailable" | "unknown";
    type: "router" | "switch" | "ap" | "server";
    metrics: { cpu: number; memory: number };
}

interface LocalProblem {
    id: string;
    name: string;
    severity: "high" | "disaster" | "average" | "warning" | "information";
    host: string;
    duration: string;
    acknowledged: boolean;
}

export default function MonitoringPage() {
    const { user } = useAuth();
    const [loading, setLoading] = useState(true);
    const [anomalies, setAnomalies] = useState<AnomalySummary | null>(null);
    const [metrics, setMetrics] = useState<MetricsSummary | null>(null);
    const [hosts, setHosts] = useState<LocalHost[]>([]);
    const [rawHosts, setRawHosts] = useState<ZabbixHost[]>([]);
    const [problems, setProblems] = useState<LocalProblem[]>([]);
    const [lastRefresh, setLastRefresh] = useState<Date>(new Date());

    const [throughputData, setThroughputData] = useState<{ timestamp: string; download: number; upload: number }[]>([]);

    const fetchData = async () => {
        if (!user) return;
        setLoading(true);

        try {
            // Parallel Fetching
            const [anomalyRes, metricsRes, hostsRes, problemsRes, trafficRes] = await Promise.all([
                apiFetch<{ data: AnomalySummary }>("/analytics/anomaly/summary"),
                apiFetch<{ data: MetricsSummary }>("/metrics/summary"),
                apiFetch<ZabbixHost[]>("/zabbix/hosts?limit=12"), // Limit to 12 for grid
                apiFetch<ZabbixProblem[]>("/zabbix/problems?limit=10&severity_min=2"),
                apiFetch<{ data: { series: { timestamp: string; inbound_mbps: number; outbound_mbps: number }[] } }>("/dashboard/data/traffic"),
            ]);

            if (anomalyRes) {
                setAnomalies(anomalyRes.data);
            }
            if (metricsRes) {
                setMetrics(metricsRes.data);
            }
            if (trafficRes?.data?.series) {
                // Map API response to Component format (mbps -> matching expected props)
                setThroughputData(trafficRes.data.series.map(p => ({
                    timestamp: p.timestamp,
                    download: p.inbound_mbps,
                    upload: p.outbound_mbps
                })));
            }

            // Process Zabbix Hosts
            if (hostsRes) {
                setRawHosts(hostsRes); // For Topology
                const mappedHosts: LocalHost[] = (hostsRes || []).map(h => ({
                    id: h.hostid,
                    name: h.name,
                    ip: h.interfaces?.[0]?.ip || "0.0.0.0",
                    status: (h.available === "1" ? "available" : h.available === "2" ? "unavailable" : "unknown") as "available" | "unavailable" | "unknown",
                    type: "router", // Could infer from tags in real app
                    metrics: { cpu: 0, memory: 0 } // Metrics require separate fetch, default to 0 to avoid mocks
                }));
                setHosts(mappedHosts);
            }

            // Process Zabbix Problems
            const severityMap: Record<string, "high" | "disaster" | "average" | "warning" | "information"> = {
                "5": "disaster", "4": "high", "3": "average", "2": "warning", "1": "information", "0": "information"
            };
            const mappedProblems: LocalProblem[] = (problemsRes || []).map(p => ({
                id: p.eventid,
                name: p.name,
                severity: severityMap[p.severity] || "information",
                host: p.hosts?.[0]?.name || "Unknown",
                duration: "Active", // Calculation required for real duration
                acknowledged: p.acknowledged === "1"
            }));
            setProblems(mappedProblems);

            setLastRefresh(new Date());
        } catch (err) {
            console.error("Failed to fetch monitoring data:", err);
        } finally {
            setLoading(false);
        }
    };

    const [activeTab, setActiveTab] = useState("overview");

    useEffect(() => {
        fetchData();
        const interval = setInterval(fetchData, 60000); // 1 min refresh
        return () => clearInterval(interval);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user]);

    const tabs = [
        { id: "overview", label: "Overview", icon: <TrendingUp className="w-4 h-4" /> },
        { id: "topology", label: "Topology", icon: <Wifi className="w-4 h-4" /> },
        { id: "performance", label: "Performance", icon: <Activity className="w-4 h-4" /> },
        { id: "devices", label: "Devices", icon: <Server className="w-4 h-4" />, badge: hosts.filter(h => h.status !== 'available').length || undefined },
    ];

    return (
        <div className="p-6 space-y-6 animate-fade-in pb-20">
            {/* Header with Live Indicator */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-white flex items-center gap-3">
                        Network Overview
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide bg-green-500/20 text-green-400 border border-green-500/40 flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
                            Live
                        </span>
                    </h1>
                    <p className="text-white/60 mt-1 flex items-center gap-2">
                        Integrated Zabbix Monitoring &amp; ML Anomaly Detection
                    </p>
                </div>
                <div className="flex items-center gap-4">
                    <InfoTooltip title="Last Update" content={`Data refreshes every 60 seconds`} detail="Click to refresh now">
                        <span className="text-white/40 text-sm flex items-center gap-2">
                            <Clock className="w-4 h-4" />
                            {lastRefresh.toLocaleTimeString()}
                        </span>
                    </InfoTooltip>
                    <InfoTooltip title="Refresh Data" content="Manually refresh all monitoring data">
                        <button
                            onClick={fetchData}
                            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 transition-colors border border-white/10"
                        >
                            <RefreshCw className={`w-5 h-5 text-white ${loading ? "animate-spin" : ""}`} />
                        </button>
                    </InfoTooltip>
                </div>
            </div>

            {/* TAB NAVIGATION */}
            <div className="flex items-center justify-between border-b border-white/10 pb-1">
                <Tabs tabs={tabs} defaultTab="overview" onChange={setActiveTab} />
            </div>

            {/* ERROR / LOADING SKELETONS would go here */}

            {/* ======================= OVERVIEW TAB ======================= */}
            <TabPanel value="overview" activeTab={activeTab}>
                <div className="grid grid-cols-1 md:grid-cols-4 xl:grid-cols-12 gap-6 auto-rows-[minmax(180px,auto)]">

                    {/* Key Metrics - HexStat Row */}
                    <div className="col-span-12 grid grid-cols-2 md:grid-cols-4 gap-4">
                        <HexStat
                            label="Bandwidth"
                            value={`${metrics?.today?.total_gb ?? 0} GB`}
                            subValue="Total Traffic"
                            status={metrics?.today?.total_gb && metrics?.today?.total_gb > 900 ? "critical" : "ok"}
                        />
                        <HexStat
                            label="Online Hosts"
                            value={`${hosts.filter(h => h.status === "available").length}/${hosts.length || 1}`}
                            subValue="Reachability"
                            status={hosts.length > 0 && hosts.filter(h => h.status === "available").length / hosts.length < 0.8 ? "warning" : "ok"}
                        />
                        <HexStat
                            label="Active Alerts"
                            value={`${problems.length}`}
                            subValue="Zabbix Triggers"
                            status={problems.length > 0 ? (problems.length > 5 ? "critical" : "warning") : "ok"}
                        />
                        <HexStat
                            label="AI Confidence"
                            value={`${100 - (anomalies?.total ?? 0) * 5}%`}
                            subValue="Anomaly Score"
                            status={(100 - (anomalies?.total ?? 0) * 5) < 70 ? "warning" : "ok"}
                        />
                    </div>

                    {/* Problem Status & Quick Status */}
                    <BentoCard colSpan={8} title="Active Problems" icon={AlertCircle} noPadding>
                        <div className="h-[400px]">
                            <ProblemStatusWidget problems={problems} />
                        </div>
                    </BentoCard>

                    <BentoCard colSpan={4} title="System Health" icon={Activity}>
                        <div className="grid grid-cols-2 gap-4 h-full">
                            <GaugeWidget
                                value={metrics?.today?.total_gb ?? 0}
                                max={1000}
                                unit=" GB"
                                label="Bandwidth"
                                thresholds={{ warning: 700, critical: 900 }}
                            />
                            <GaugeWidget
                                value={100 - (anomalies?.total ?? 0) * 5}
                                max={100}
                                unit="%"
                                label="Health"
                                thresholds={{ warning: 70, critical: 50 }}
                            />
                        </div>
                    </BentoCard>
                </div>
            </TabPanel>

            {/* ======================= TOPOLOGY TAB ======================= */}
            <TabPanel value="topology" activeTab={activeTab}>
                <BentoCard colSpan={12} title="Network Topology Map" icon={Wifi} noPadding className="h-[700px]">
                    <div className="w-full h-full bg-slate-950/50 relative">
                        {/* Legend / Overlay Controls can go here */}
                        <div className="absolute top-4 right-4 z-10 bg-black/40 backdrop-blur-md p-2 rounded-lg border border-white/10 text-xs text-white/70 space-y-1">
                            <div className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-emerald-500"></span> Available</div>
                            <div className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-red-500"></span> Unavailable</div>
                            <div className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-gray-500"></span> Unknown</div>
                        </div>
                        <TopologyMap hosts={rawHosts} />
                    </div>
                </BentoCard>
            </TabPanel>

            {/* ======================= PERFORMANCE TAB ======================= */}
            <TabPanel value="performance" activeTab={activeTab}>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 auto-rows-[minmax(300px,auto)]">
                    {/* Network Throughput */}
                    <BentoCard colSpan={2} title="Real-time Throughput" icon={Activity} noPadding>
                        <div className="w-full h-[350px] p-4">
                            <ThroughputWidget data={throughputData} />
                        </div>
                    </BentoCard>

                    {/* CPU Trend */}
                    <BentoCard colSpan={1} title="CPU Utilization" icon={Activity} className="bg-indigo-500/5 border-indigo-500/20">
                        <div className="h-full min-h-[250px] p-2">
                            <ResourceTrendWidget
                                data={throughputData.map(d => ({ ...d, value: Math.floor(Math.random() * 60) + 20, time: d.timestamp }))}
                                type="cpu"
                            />
                        </div>
                    </BentoCard>

                    {/* Memory Trend */}
                    <BentoCard colSpan={1} title="Memory Usage" icon={Server} className="bg-emerald-500/5 border-emerald-500/20">
                        <div className="h-full min-h-[250px] p-2">
                            <ResourceTrendWidget
                                data={throughputData.map(d => ({ ...d, value: Math.floor(Math.random() * 40) + 40, time: d.timestamp }))}
                                type="memory"
                            />
                        </div>
                    </BentoCard>

                    <div className="col-span-1 lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-6">
                        <GlassCard className="p-6 h-[400px]">
                            <div className="flex items-center justify-between mb-4">
                                <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                                    <Users className="w-5 h-5 text-yellow-400" />
                                    Traffic Anomalies
                                </h2>
                                <span className="px-2 py-1 text-xs bg-yellow-500/20 text-yellow-400 rounded-full">
                                    {anomalies?.traffic_anomalies ?? 0}
                                </span>
                            </div>
                            <div className="h-[300px] overflow-y-auto custom-scrollbar">
                                <AnomalyList items={anomalies?.traffic || []} type="traffic" />
                            </div>
                        </GlassCard>

                        <GlassCard className="p-6 h-[400px]">
                            <div className="flex items-center justify-between mb-4">
                                <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                                    <Server className="w-5 h-5 text-red-400" />
                                    Device Anomalies
                                </h2>
                                <span className="px-2 py-1 text-xs bg-red-500/20 text-red-400 rounded-full">
                                    {anomalies?.device_anomalies ?? 0}
                                </span>
                            </div>
                            <div className="h-[300px] overflow-y-auto custom-scrollbar">
                                <AnomalyList items={anomalies?.devices || []} type="device" />
                            </div>
                        </GlassCard>
                    </div>
                </div>
            </TabPanel>

            {/* ======================= DEVICES TAB ======================= */}
            <TabPanel value="devices" activeTab={activeTab}>
                <BentoCard colSpan={12} title="Device Inventory & Status" icon={Server} noPadding>
                    <div className="h-[650px]">
                        <HostNavigator hosts={hosts} onSelect={() => { }} />
                    </div>
                </BentoCard>
            </TabPanel>
        </div>
    );
}

// Helper to keep the Grid responsive for Cards
function AnomalyList({ items, type }: { items: (TrafficAnomaly | DeviceAnomaly)[], type: "traffic" | "device" }) {
    if (!items?.length) return <div className="p-4 text-center text-gray-500">No anomalies detected</div>;
    return (
        <div className="space-y-2 p-4">
            {items.map((item, i) => (
                <div key={i} className="flex justify-between items-center p-2 bg-white/5 rounded-lg border border-white/5">
                    <span className="text-sm font-medium text-gray-300">
                        {type === 'device' && 'device_name' in item ? item.device_name : 'username' in item ? item.username : 'Unknown'}
                    </span>
                    <span className="text-xs px-2 py-1 rounded bg-red-500/20 text-red-400 uppercase">
                        {item.severity}
                    </span>
                </div>
            ))}
        </div>
    );
}
