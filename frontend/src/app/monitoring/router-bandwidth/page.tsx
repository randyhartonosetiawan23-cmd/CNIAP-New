"use client";

import { useEffect, useState } from "react";
import { useLayout } from "@/context/LayoutContext";
import { AlertCircle, Activity, Server, Clock, CalendarDays, RefreshCw } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { AdvancedBandwidthChart } from "@/components/features/widgets/charts/AdvancedBandwidthChart";

interface BandwidthSeries {
    name: string;
    in: { timestamp: number; value: number }[];
    out: { timestamp: number; value: number }[];
}

interface BandwidthReport {
    period: string;
    host_id: string;
    physical: BandwidthSeries[];
    vlan: BandwidthSeries[];
}

export default function RouterBandwidthPage() {
    const { setTheaterMode } = useLayout();
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [period, setPeriod] = useState<"1h" | "24h" | "7d" | "30d" | "365d">("24h");
    const [activeTab, setActiveTab] = useState<"physical" | "vlan">("physical");
    const [report, setReport] = useState<BandwidthReport | null>(null);

    // Auto-fetch Mikrotik Host ID (usually 10776 or resolved by backend if we had a dedicated endpoint, 
    // but we can query the backend proxy to get the ID for mikrotik-core).
    // For now, let's assume we can fetch it or hardcode for demo, but better to fetch.
    const [hostId, setHostId] = useState<string | null>(null);

    useEffect(() => {
        // Enforce theater mode on mount for NOC feel
        setTheaterMode(true);
        return () => setTheaterMode(false);
    }, [setTheaterMode]);

    useEffect(() => {
        const fetchHostId = async () => {
            try {
                // Fetch hosts and find mikrotik-core
                const hosts = await apiFetch<Array<{ host: string; name: string; hostid: string }>>("/zabbix/hosts");
                const mikrotik = hosts.find((h) => h.host === "mikrotik-core" || h.name === "mikrotik-core");
                if (mikrotik) {
                    setHostId(mikrotik.hostid);
                } else {
                    setError("Mikrotik Core host not found in Zabbix integration.");
                    setLoading(false);
                }
            } catch (err: unknown) {
                const errorObj = err as Error;
                setError(errorObj.message || "Failed to fetch Zabbix hosts.");
                setLoading(false);
            }
        };

        if (!hostId) {
            fetchHostId();
        }
    }, [hostId]);

    useEffect(() => {
        const fetchReport = async () => {
            if (!hostId) return;
            setLoading(true);
            setError(null);
            try {
                const data = await apiFetch<BandwidthReport>(`/zabbix/hosts/${hostId}/advanced-bandwidth-analytics?period=${period}`);
                setReport(data);
            } catch (err: unknown) {
                const errorObj = err as Error;
                setError(errorObj.message || "Failed to fetch bandwidth analytics.");
            } finally {
                setLoading(false);
            }
        };

        fetchReport();
        // Set up polling every 5 minutes if period is 1h or 24h
        let interval: NodeJS.Timeout;
        if (period === "1h" || period === "24h") {
            interval = setInterval(fetchReport, 5 * 60 * 1000);
        }
        return () => {
            if (interval) clearInterval(interval);
        };
    }, [hostId, period]);

    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            {/* Header Section */}
            <div className={`p-6 rounded-xl border border-[rgba(2,6,23,0.5)] bg-[rgba(2,6,23,0.5)] backdrop-blur-md shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-4`}>
                <div>
                    <h1 className="text-2xl font-bold text-white flex items-center gap-3">
                        <Server className="w-7 h-7 text-blue-400" />
                        Mikrotik Core Bandwidth Analytics
                    </h1>
                    <p className="text-gray-400 mt-1">
                        Advanced traffic inspection segmented by Physical and VLAN interfaces.
                    </p>
                </div>

                <div className="flex bg-[rgba(2,6,23,0.5)] p-1 rounded-lg border border-[rgba(2,6,23,0.5)]">
                    {[
                        { id: "1h", label: "1 Hour", icon: Clock },
                        { id: "24h", label: "24 Hours", icon: Clock },
                        { id: "7d", label: "7 Days", icon: CalendarDays },
                        { id: "30d", label: "30 Days", icon: CalendarDays },
                        { id: "365d", label: "1 Year", icon: CalendarDays },
                    ].map((p) => {
                        const Icon = p.icon;
                        return (
                            <button
                                key={p.id}
                                onClick={() => setPeriod(p.id as "1h" | "24h" | "7d" | "30d" | "365d")}
                                className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm transition-all duration-200 ${period === p.id
                                    ? "bg-blue-600/20 text-blue-400 border border-blue-500/30 shadow-inner"
                                    : "text-gray-400 hover:text-gray-200 hover:bg-[rgba(2,6,23,0.5)] border border-transparent"
                                    }`}
                            >
                                <Icon className="w-4 h-4" />
                                {p.label}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Error State */}
            {error && (
                <div className="bg-red-500/10 border border-red-500/20 p-4 rounded-xl flex items-start gap-3 text-red-400">
                    <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                    <div>
                        <h3 className="font-semibold text-red-300">Analytics Error</h3>
                        <p className="text-sm opacity-[0.9]">{error}</p>
                    </div>
                </div>
            )}

            {/* Main Content */}
            <div className={`rounded-xl border border-[rgba(2,6,23,0.5)] bg-[rgba(2,6,23,0.5)] backdrop-blur-md shadow-lg overflow-hidden flex flex-col`}>
                {/* Tabs */}
                <div className="flex border-b border-[rgba(2,6,23,0.5)] bg-[rgba(2,6,23,0.4)] px-2 pt-2">
                    <button
                        onClick={() => setActiveTab("physical")}
                        className={`px-6 py-3 text-sm font-medium border-b-2 transition-colors ${activeTab === "physical"
                            ? "border-blue-500 text-blue-400 bg-blue-500/5"
                            : "border-transparent text-gray-400 hover:text-gray-200 hover:bg-[rgba(255,255,255,0.05)]"
                            } rounded-t-lg`}
                    >
                        Physical Interfaces
                        {report && <span className="ml-2 bg-slate-800 text-xs px-2 py-0.5 rounded-full">{report.physical.length}</span>}
                    </button>
                    <button
                        onClick={() => setActiveTab("vlan")}
                        className={`px-6 py-3 text-sm font-medium border-b-2 transition-colors ${activeTab === "vlan"
                            ? "border-purple-500 text-purple-400 bg-purple-500/5"
                            : "border-transparent text-gray-400 hover:text-gray-200 hover:bg-[rgba(255,255,255,0.05)]"
                            } rounded-t-lg`}
                    >
                        VLAN Interfaces
                        {report && <span className="ml-2 bg-slate-800 text-xs px-2 py-0.5 rounded-full">{report.vlan.length}</span>}
                    </button>
                </div>

                {/* Content Area */}
                <div className="p-6 min-h-[500px] relative">
                    {loading && (
                        <div className="absolute inset-0 z-10 bg-[rgba(2,6,23,0.5)] backdrop-blur-sm flex items-center justify-center rounded-b-xl flex-col gap-3">
                            <RefreshCw className="w-8 h-8 text-blue-400 animate-spin" />
                            <span className="text-gray-300 font-medium">Aggregating Zabbix data...</span>
                        </div>
                    )}

                    {!loading && !error && report && (
                        <div className="space-y-8">
                            {activeTab === "physical" ? (
                                report.physical.length > 0 ? (
                                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                                        {report.physical.map((series) => (
                                            <AdvancedBandwidthChart key={series.name} series={series} />
                                        ))}
                                    </div>
                                ) : (
                                    <div className="flex flex-col items-center justify-center py-20 text-gray-400 text-center">
                                        <Activity className="w-12 h-12 mb-4 opacity-[0.5]" />
                                        <p className="text-lg">No physical interface data available for this period</p>
                                    </div>
                                )
                            ) : (
                                report.vlan.length > 0 ? (
                                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                                        {report.vlan.map((series) => (
                                            <AdvancedBandwidthChart key={series.name} series={series} />
                                        ))}
                                    </div>
                                ) : (
                                    <div className="flex flex-col items-center justify-center py-20 text-gray-400 text-center">
                                        <Activity className="w-12 h-12 mb-4 opacity-[0.5]" />
                                        <p className="text-lg">No VLAN data available for this period</p>
                                    </div>
                                )
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
