"use client";

import { useEffect, useState } from "react";
import { useLayout } from "@/context/LayoutContext";
import { AlertCircle, Activity, Clock, CalendarDays, RefreshCw, Server } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { AdvancedBandwidthChart } from "@/components/features/widgets/charts/AdvancedBandwidthChart";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { FilterBar } from "@/components/features/monitoring/FilterBar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/TabsRadix";
import { Button } from "@/components/ui/Button";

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

    const periodOptions: Array<{ id: typeof period; label: string; icon: typeof Clock }> = [
        { id: "1h", label: "1 Hour", icon: Clock },
        { id: "24h", label: "24 Hours", icon: Clock },
        { id: "7d", label: "7 Days", icon: CalendarDays },
        { id: "30d", label: "30 Days", icon: CalendarDays },
        { id: "365d", label: "1 Year", icon: CalendarDays },
    ];

    return (
        <PageContainer>
            <PageHeader
                title="MikroTik Core Bandwidth Analytics"
                subtitle="Advanced traffic inspection segmented by physical and VLAN interfaces (via Zabbix integration)."
                icon={Server}
                breadcrumbs={[{ label: "Monitoring" }, { label: "Router Bandwidth" }]}
                actions={
                    <Button type="button" variant="outline" size="sm" onClick={() => setHostId(null)}>
                        <RefreshCw className="h-4 w-4" /> Re-resolve host
                    </Button>
                }
            />

            <FilterBar
                chips={[
                    { id: "period", label: `Window: ${period}` },
                    { id: "host", label: hostId ? `Host: ${hostId}` : "Host: resolving…" },
                ]}
                trailing={
                    <div className="flex flex-wrap gap-2">
                        {periodOptions.map((p) => {
                            const Icon = p.icon;
                            const isActive = period === p.id;
                            return (
                                <Button
                                    key={p.id}
                                    type="button"
                                    variant={isActive ? "default" : "outline"}
                                    size="sm"
                                    onClick={() => setPeriod(p.id)}
                                >
                                    <Icon className="h-4 w-4" /> {p.label}
                                </Button>
                            );
                        })}
                    </div>
                }
            />

            {error && (
                <div className="mt-6 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-destructive">
                    <div className="flex items-start gap-3">
                        <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
                        <div>
                            <p className="text-sm font-semibold">Analytics Error</p>
                            <p className="text-sm opacity-90">{error}</p>
                        </div>
                    </div>
                </div>
            )}

            <div className="mt-6 rounded-xl border border-border bg-card/40 overflow-hidden">
                <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "physical" | "vlan")} className="w-full">
                    <div className="border-b border-border/60 px-3 py-2">
                        <TabsList className="w-fit">
                            <TabsTrigger value="physical">
                                Physical {report ? <span className="ml-1 opacity-70">({report.physical.length})</span> : null}
                            </TabsTrigger>
                            <TabsTrigger value="vlan">
                                VLAN {report ? <span className="ml-1 opacity-70">({report.vlan.length})</span> : null}
                            </TabsTrigger>
                        </TabsList>
                    </div>

                    <div className="p-6 min-h-[500px] relative">
                        {loading && (
                            <div className="absolute inset-0 z-10 bg-background/50 backdrop-blur-sm flex items-center justify-center rounded-b-xl flex-col gap-3">
                                <RefreshCw className="w-8 h-8 text-primary animate-spin" />
                                <span className="text-muted-foreground font-medium">Aggregating Zabbix data…</span>
                            </div>
                        )}

                        <TabsContent value="physical" className="mt-0 outline-none">
                            {!loading && !error && report ? (
                                report.physical.length > 0 ? (
                                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                                        {report.physical.map((series) => (
                                            <AdvancedBandwidthChart key={series.name} series={series} />
                                        ))}
                                    </div>
                                ) : (
                                    <div className="flex flex-col items-center justify-center py-20 text-muted-foreground text-center">
                                        <Activity className="w-12 h-12 mb-4 opacity-50" />
                                        <p className="text-lg font-semibold">No physical interface data</p>
                                        <p className="text-sm">Try a different window.</p>
                                    </div>
                                )
                            ) : null}
                        </TabsContent>

                        <TabsContent value="vlan" className="mt-0 outline-none">
                            {!loading && !error && report ? (
                                report.vlan.length > 0 ? (
                                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                                        {report.vlan.map((series) => (
                                            <AdvancedBandwidthChart key={series.name} series={series} />
                                        ))}
                                    </div>
                                ) : (
                                    <div className="flex flex-col items-center justify-center py-20 text-muted-foreground text-center">
                                        <Activity className="w-12 h-12 mb-4 opacity-50" />
                                        <p className="text-lg font-semibold">No VLAN data</p>
                                        <p className="text-sm">Try a different window.</p>
                                    </div>
                                )
                            ) : null}
                        </TabsContent>
                    </div>
                </Tabs>
            </div>
        </PageContainer>
    );
}
