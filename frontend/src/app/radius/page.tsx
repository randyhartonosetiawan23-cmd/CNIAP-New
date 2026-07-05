"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useRouter, useSearchParams } from "@/lib/next-compat";
import { 
    Globe, 
    Users, 
    Wifi, 
    Zap, 
    Shield,
    Activity,
    Clock
} from "lucide-react";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { TieredBreadcrumbs } from "@/components/features/monitoring/TieredBreadcrumbs";
import { Button } from "@/components/ui/Button";
import { MetricCard } from "@/components/ui/MetricCard";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { ScrollArea } from "@/components/ui/ScrollArea";
import { format } from "date-fns";
import ReactECharts from "echarts-for-react";

import { RadiusSystemHero } from "@/components/features/radius/RadiusSystemHero";
import { MonitoringFilter, type MonitoringGranularity, type MonitoringRange, type MonitoringStatus, type MonitoringEntity } from "@/components/features/monitoring/MonitoringFilter";
import { TrafficTrendChart } from "@/components/widgets/analytics/TrafficTrendChart";
import { UsageHeatmap } from "@/components/widgets/analytics/UsageHeatmap";
import { TopConsumersWidget } from "@/components/features/monitoring/TopConsumersWidget";
import { NasHealthWidget } from "@/components/features/radius/NasHealthWidget";
import { CoAMetricsWidget } from "@/components/features/radius/CoAMetricsWidget";
import { RadiusQuickActions } from "@/components/features/radius/RadiusQuickActions";

import { 
    useRadiusStats, 
    useFailedLogins, 
    useUserDistribution,
    useActiveSessions,
    useNasHealth
} from "@/hooks/useRadiusData";
import { useNasSlaSummary } from "@/hooks/useNasOutageData";
import { useRealtime } from "@/context/RealtimeContext";
import { type DateRange } from "@/components/ui/DateRangePicker";

// [2026-05-07] Antigravity
// CHANGE  : Fixed component paths, imports, and implicit any types
// REASON  : Resolve lint errors and align with project structure
// IMPACT  : RADIUS Dashboard stability
// REF     : LINT-FIX-2026

function SlaCard({ label, uptime, within, total, target }: {
    label: string;
    uptime: number;
    within: number;
    total: number;
    target: number;
}) {
    const met = uptime >= target;
    const status = met ? "Met" : "Violated";
    const statusColor = met ? "text-zinc-300" : "text-rose-400";

    return (
        <div className="rounded border border-zinc-800 bg-zinc-900/60 p-4">
            <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-400">SLA {label}</span>
                <span className={`text-[10px] font-bold ${statusColor}`}>{status}</span>
            </div>
            <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-2xl font-bold tabular-nums text-zinc-100">{uptime.toFixed(2)}%</span>
                <span className="text-[10px] text-zinc-500">target {target.toFixed(1)}%</span>
            </div>
            <div className="mt-2 flex items-center justify-between text-[10px] text-zinc-500">
                <span>{within}/{total} compliant</span>
            </div>
        </div>
    );
}

export default function RadiusDashboardPage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const nasParam = searchParams.get("nas");
    
    const [granularity, setGranularity] = useState<MonitoringGranularity>("day");
    const [customDateRange, setCustomDateRange] = useState<DateRange | undefined>();
    const [searchQuery, setSearchQuery] = useState("");
    const [selectedStatus, setSelectedStatus] = useState<MonitoringStatus>("all");
    const [selectedEntity, setSelectedEntity] = useState<MonitoringEntity>("all");
    const [anomaliesOnly, setAnomaliesOnly] = useState(false);
    const [lookbackDays, setLookbackDays] = useState<MonitoringRange>(30);
    const [selectedNasIp, setSelectedNasIp] = useState<string>(nasParam || "all");
    
    // Data Fetching
    const { data: stats, isLoading: statsLoading, refetch: refetchStats } = useRadiusStats();
    const { data: failedLogins, isLoading: failedLoading, refetch: refetchFailed } = useFailedLogins(50);
    const { data: distribution } = useUserDistribution();
    const { data: activeSessions, isLoading: sessionsLoading } = useActiveSessions({});
    const { data: nasHealth } = useNasHealth();
    const { pulse, clearPulse } = useRealtime();
    const { data: slaSummary } = useNasSlaSummary();
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 60000);
        return () => clearInterval(timer);
    }, []);

    // Auto-clear pulses after a few seconds
    React.useEffect(() => {
        if (pulse.radius) setTimeout(() => clearPulse("radius"), 3000);
        if (pulse.flow) setTimeout(() => clearPulse("flow"), 3000);
        if (pulse.alerts) setTimeout(() => clearPulse("alerts"), 3000);
    }, [pulse.radius, pulse.flow, pulse.alerts, clearPulse]);

    const handleRefresh = () => {
        refetchStats();
        refetchFailed();
    };

    const activeUsernames = useMemo(() => new Set((activeSessions ?? []).map(session => session.username).filter(Boolean)), [activeSessions]);
    const isAnomalousFailure = (reason: string) => /reject|invalid|expired|locked|timeout|denied|fail/i.test(reason);
    
    const filteredFailedLogins = useMemo(() => {
        return (failedLogins ?? []).filter((log) => {
            const matchesQuery = !searchQuery || [log.username, log.reason].some(value => value.toLowerCase().includes(searchQuery.toLowerCase()));
            const loginDate = new Date(log.date);
            const withinLookback = Number.isNaN(loginDate.getTime())
                ? true
                : now - loginDate.getTime() <= lookbackDays * 24 * 60 * 60 * 1000;
            const matchesStatus = selectedStatus === "all"
                || (selectedStatus === "online" && activeUsernames.has(log.username))
                || (selectedStatus === "offline" && !activeUsernames.has(log.username));
            const matchesAnomaly = !anomaliesOnly || isAnomalousFailure(log.reason);

            return matchesQuery && withinLookback && matchesStatus && matchesAnomaly;
        });
    }, [failedLogins, searchQuery, now, lookbackDays, selectedStatus, activeUsernames, anomaliesOnly]);

    const topConsumersCategory: "user" | "nas" | "group" = selectedEntity === "nas" ? "nas" : selectedEntity === "profile" ? "group" : "user";
    
    const nasOptions = useMemo(() => {
        return (nasHealth?.results || [])
            .map((nas) => ({
                value: nas.nasname,
                label: nas.shortname || nas.nasname,
                helper: nas.nasname,
            }))
            .sort((a, b) => a.label.localeCompare(b.label));
    }, [nasHealth]);

    const selectedNasLabel = selectedNasIp === "all"
        ? undefined
        : nasOptions.find((option) => option.value === selectedNasIp)?.label;

    const distChartOption = useMemo(() => ({
        backgroundColor: "transparent",
        tooltip: { 
            trigger: "item", 
            backgroundColor: "rgba(9, 9, 11, 0.95)", 
            textStyle: { color: "#fafafa", fontSize: 11, fontWeight: '700' },
            borderWidth: 1,
            borderColor: "rgba(255, 255, 255, 0.1)",
            padding: [10, 15],
            formatter: (params: { name: string; value: number }) => `
                <div class="flex flex-col gap-1">
                    <span class="text-[10px] uppercase tracking-widest text-zinc-500 font-black">${params.name}</span>
                    <span class="text-lg font-mono text-blue-500">${params.value} <small class="text-[10px] text-zinc-400">USERS</small></span>
                </div>
            `
        },
        legend: { 
            bottom: "0%", 
            left: "center", 
            textStyle: { color: "#71717a", fontSize: 10, fontWeight: '700' },
            itemWidth: 8,
            itemHeight: 8,
            icon: "circle"
        },
        color: ["#3b82f6", "#10b981", "#06b6d6", "#a855f7", "#f97316", "#ef4444"],
        series: [
            {
                name: "User Groups",
                type: "pie",
                radius: ["55%", "75%"],
                center: ["50%", "42%"],
                avoidLabelOverlap: false,
                itemStyle: { 
                    borderRadius: 8, 
                    borderColor: "rgba(9, 9, 11, 0.8)", 
                    borderWidth: 2 
                },
                label: { show: false },
                emphasis: { 
                    scale: true,
                    itemStyle: {
                        shadowBlur: 10,
                        shadowColor: "rgba(59, 130, 246, 0.2)"
                    }
                },
                labelLine: { show: false },
                data: distribution?.map(d => ({ name: d.name, value: d.users })) || []
            }
        ]
    }), [distribution]);

    return (
        <PageContainer>
            <div className="space-y-6 pb-16">
                {/* 1. Header & Navigation */}
                <div className="flex flex-col gap-2">
                    <TieredBreadcrumbs currentTier="global" />
                    <PageHeader 
                        title="RADIUS Dashboard"
                        subtitle="Real-time authentication and session monitoring."
                        icon={Globe}
                    />
                </div>

                {/* 2. Live System Hero */}
                <RadiusSystemHero />

                {/* 3. Global Control Filter */}
                <MonitoringFilter 
                    granularity={granularity}
                    onGranularityChange={setGranularity}
                    onCustomDateRangeChange={setCustomDateRange}
                    onRefresh={handleRefresh}
                    isRefreshing={statsLoading}
                    eyebrow="AAA MONITORING"
                    title="Activity Filter"
                    subtitle={selectedNasIp !== "all" 
                        ? `Viewing activity for NAS: ${selectedNasLabel || selectedNasIp}` 
                        : "Filter monitoring by node, profile, or failure status."}
                    statusLabel="Connection State"
                    searchPlaceholder="Search user, NAS, profile..."
                    nasOptions={nasOptions}
                    selectedNas={selectedNasIp}
                    onNasChange={setSelectedNasIp}
                    searchValue={searchQuery}
                    onSearchChange={setSearchQuery}
                    selectedStatus={selectedStatus}
                    onStatusChange={setSelectedStatus}
                    selectedEntity={selectedEntity}
                    onEntityChange={setSelectedEntity}
                    anomaliesOnly={anomaliesOnly}
                    onAnomaliesChange={setAnomaliesOnly}
                    lookbackDays={lookbackDays}
                    onLookbackChange={setLookbackDays}
                    onClearAll={() => {
                        setSearchQuery("");
                        setSelectedStatus("all");
                        setSelectedEntity("all");
                        setAnomaliesOnly(false);
                        setLookbackDays(30);
                        setCustomDateRange(undefined);
                    }}
                />

                {/* 4. Top Metrics Bento Grid */}
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
                    <MetricCard 
                        title="Provisioned Identities"
                        value={stats?.total_users || 0}
                        icon={<Users className="w-5 h-5" />}
                        color="primary"
                        loading={statsLoading}
                        subValue="Total RADIUS Users"
                        onClick={() => router.push('/radius/users')}
                    />
                    <MetricCard 
                        title="Concurrent Sessions"
                        value={stats?.active_sessions || 0}
                        icon={<Wifi className="w-5 h-5" />}
                        color="success"
                        loading={statsLoading}
                        subValue="Live Online"
                        onClick={() => router.push('/radius/sessions')}
                    />
                    <MetricCard 
                        title="Daily Throughput"
                        value={stats?.today_bandwidth_mib || 0}
                        icon={<Zap className="w-5 h-5" />}
                        color="info"
                        loading={statsLoading}
                        subValue="MiB Consumed Today"
                    />
                    <MetricCard 
                        title="Auth Exceptions"
                        value={filteredFailedLogins.length}
                        icon={<Shield className="w-5 h-5" />}
                        color="danger"
                        loading={failedLoading || sessionsLoading}
                        subValue={`${lookbackDays}d Analysis`}
                    />
                </div>

                {/* SLA Compliance Summary */}
                {slaSummary && (
                    <div className="grid grid-cols-3 gap-4">
                        <SlaCard label="24h" uptime={slaSummary.overall_uptime_24h} within={slaSummary.within_sla_24h} total={slaSummary.monitored_nas} target={slaSummary.sla_target_pct} />
                        <SlaCard label="7d" uptime={slaSummary.overall_uptime_7d} within={slaSummary.within_sla_7d} total={slaSummary.monitored_nas} target={slaSummary.sla_target_pct} />
                        <SlaCard label="30d" uptime={slaSummary.overall_uptime_30d} within={slaSummary.within_sla_30d} total={slaSummary.monitored_nas} target={slaSummary.sla_target_pct} />
                    </div>
                )}

                {/* 5. Quick Administrative Actions */}
                <RadiusQuickActions />

                {/* 6. Analytics Deep-Dive Row */}
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                    {/* Traffic Velocity */}
                    <div className="lg:col-span-8">
                        <TrafficTrendChart 
                            title="Authentication Traffic Velocity"
                            height={420} 
                            granularity={granularity}
                            onGranularityChange={(value: "hour" | "day" | "week" | "month" | "year" | "custom") => {
                                if (value !== "custom") {
                                    setGranularity(value as MonitoringGranularity);
                                }
                            }}
                            nasIp={selectedNasIp === "all" ? undefined : selectedNasIp}
                            customDateRange={customDateRange}
                            showControls={false}
                        />
                    </div>
                    
                    {/* Heatmap */}
                    <div className="lg:col-span-4">
                        <UsageHeatmap isLoading={statsLoading} />
                    </div>
                </div>

                {/* 7. Distribution & Health Matrix */}
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                    {/* Top Consumers */}
                    <div className="lg:col-span-4">
                        <TopConsumersWidget category={topConsumersCategory} onCategoryChange={(category: string) => {
                            setSelectedEntity(category === "nas" ? "nas" : category === "group" ? "profile" : "all");
                        }} />
                    </div>

                    {/* Matrix Row */}
                    <div className="grid grid-cols-1 gap-6 lg:col-span-8 md:grid-cols-2">
                        <Card className="flex h-full flex-col border-zinc-800 bg-zinc-950/60 p-6">
                            <div className="mb-6 flex items-center justify-between">
                                <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
                                    <Users size={14} /> Group Distribution
                                </h3>
                            </div>
                            <div className="flex-1 min-h-[320px]">
                                <ReactECharts 
                                    option={distChartOption} 
                                    style={{ height: "100%", width: "100%" }}
                                />
                            </div>
                        </Card>

                        <NasHealthWidget />
                    </div>
                </div>

                {/* 8. CoA Metrics & Security Audit Row */}
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                    {/* CoA Intelligence */}
                    <div className="lg:col-span-4">
                        <CoAMetricsWidget />
                    </div>

                    {/* Security Audit Terminal */}
                    <div className="lg:col-span-8">
                        <Card className="flex h-full flex-col border-zinc-800 bg-zinc-950/60 p-6">
                            <div className="mb-6 flex items-center justify-between">
                                <div className="flex items-center gap-4">
                                    <div className="p-2 bg-rose-500/10 rounded-lg border border-rose-500/20">
                                        <Shield className="w-4 h-4 text-rose-500" />
                                    </div>
                                    <div>
                                        <h3 className="text-sm font-semibold text-rose-300">Security Audit Log</h3>
                                        <p className="mt-1 text-xs text-zinc-400">Latest failed authentication events</p>
                                    </div>
                                </div>
                                <Activity size={14} className="text-rose-500" />
                            </div>

                            <ScrollArea className="flex-1 pr-4 max-h-[440px]">
                                <div className="space-y-2">
                                    {filteredFailedLogins.map((log, idx) => (
                                        <div 
                                            key={`${log.username}-${log.date}-${idx}`}
                                            className="group/row flex cursor-pointer items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900/40 p-3.5 transition-colors hover:border-rose-500/30 hover:bg-rose-500/[0.04]"
                                        >
                                            <div className="flex items-center gap-4">
                                                <div className="flex h-9 w-9 items-center justify-center rounded border border-zinc-700 bg-zinc-900 text-xs font-semibold text-zinc-400 group-hover/row:text-rose-300">
                                                    {log.username.substring(0, 2).toUpperCase()}
                                                </div>
                                                <div>
                                                    <div className="flex items-center gap-2">
                                                        <p className="text-sm font-medium text-zinc-100">{log.username}</p>
                                                    </div>
                                                    <div className="flex items-center gap-2 mt-0.5">
                                                        <Clock size={12} className="text-zinc-500" />
                                                        <p className="text-xs text-zinc-400">{format(new Date(log.date), "HH:mm:ss")}</p>
                                                        <span className="text-zinc-700">•</span>
                                                        <p className="max-w-[220px] truncate text-xs text-zinc-400">{log.reason}</p>
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="flex flex-col items-end gap-1.5">
                                                <Badge className="border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10px] font-semibold text-rose-300">
                                                    {log.reason.split('-')[1]?.trim() || "REJECT"}
                                                </Badge>
                                            </div>
                                        </div>
                                    ))}
                                    
                                    {filteredFailedLogins.length === 0 && (
                                        <div className="flex flex-col items-center justify-center gap-4 rounded-lg border border-dashed border-zinc-800 py-20 text-center opacity-80">
                                            <Shield className="w-10 h-10 text-zinc-600" />
                                            <div>
                                                <p className="text-sm font-medium text-zinc-300">No security exceptions</p>
                                                <p className="mt-1 text-xs text-zinc-500">No failed authentication events for the current filters.</p>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </ScrollArea>
                            
                            {/* Bottom Footer */}
                            <div className="mt-4 flex items-center justify-between border-t border-zinc-800 pt-4">
                                <span className="text-xs font-medium text-zinc-500">Total events: {filteredFailedLogins.length}</span>
                                <Button variant="ghost" className="h-7 text-xs font-medium text-zinc-400 hover:text-zinc-200">
                                    Export Audit Log
                                </Button>
                            </div>
                        </Card>
                    </div>
                </div>
            </div>
        </PageContainer>
    );
}
