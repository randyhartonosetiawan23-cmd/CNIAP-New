"use client";

import React, { useState, useEffect } from "react";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { 
    Activity, 
    Users, 
    Wifi, 
    Zap, 
    ShieldAlert,
    ArrowUpRight,
    Server,
    LayoutGrid,
    Globe
} from "lucide-react";
import { motion, type Variants } from "framer-motion";
import { MetricCard } from "@/components/ui/MetricCard";
import { Card } from "@/components/ui/Card";
import { 
    useRadiusStats, 
    useFailedLogins,
    useUserDistribution,
    useActiveSessions 
} from "@/hooks/useRadiusData";
import { useRealtime } from "@/context/RealtimeContext";
import ReactECharts from "echarts-for-react";
import { format } from "date-fns";
import { Badge } from "@/components/ui/Badge";
import { ScrollArea } from "@/components/ui/ScrollArea";
import { Button } from "@/components/ui/Button";
import { useRouter } from "next/navigation";
import { TrafficTrendChart } from "@/components/widgets/analytics/TrafficTrendChart";
import { NasHealthWidget } from "@/components/features/radius/NasHealthWidget";
import { CoAMetricsWidget } from "@/components/features/radius/CoAMetricsWidget";
import { MonitoringFilter, type MonitoringGranularity } from "@/components/features/monitoring/MonitoringFilter";
import type { MonitoringEntity, MonitoringStatus, MonitoringRange } from "@/components/features/monitoring/MonitoringFilter";
import { TieredBreadcrumbs } from "@/components/features/monitoring/TieredBreadcrumbs";
import { UsageHeatmap } from "@/components/widgets/analytics/UsageHeatmap";
import { TopConsumersWidget } from "@/components/features/monitoring/TopConsumersWidget";

export default function RadiusDashboardPage() {
    const router = useRouter();
    const [granularity, setGranularity] = useState<MonitoringGranularity>("day");
    const [searchQuery, setSearchQuery] = useState("");
    const [selectedStatus, setSelectedStatus] = useState<MonitoringStatus>("all");
    const [selectedEntity, setSelectedEntity] = useState<MonitoringEntity>("all");
    const [anomaliesOnly, setAnomaliesOnly] = useState(false);
    const [lookbackDays, setLookbackDays] = useState<MonitoringRange>(30);
    
    // Data Fetching
    const { data: stats, isLoading: statsLoading, refetch: refetchStats } = useRadiusStats();
    const { data: failedLogins, isLoading: failedLoading, refetch: refetchFailed } = useFailedLogins(50);
    const { data: distribution } = useUserDistribution();
    const { data: activeSessions, isLoading: sessionsLoading } = useActiveSessions({});
    const { pulse, clearPulse } = useRealtime();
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

    const activeUsernames = new Set((activeSessions ?? []).map(session => session.username).filter(Boolean));
    const isAnomalousFailure = (reason: string) => /reject|invalid|expired|locked|timeout|denied|fail/i.test(reason);
    const filteredFailedLogins = (failedLogins ?? []).filter((log) => {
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

    const topConsumersCategory: "user" | "nas" | "group" = selectedEntity === "nas" ? "nas" : selectedEntity === "profile" ? "group" : "user";

    const distChartOption = {
        backgroundColor: "transparent",
        tooltip: { 
            trigger: "item", 
            backgroundColor: "rgba(17, 24, 39, 0.8)", 
            backdropFilter: "blur(8px)",
            textStyle: { color: "#fff" },
            borderWidth: 0,
            padding: [10, 15]
        },
        legend: { 
            bottom: "0%", 
            left: "center", 
            textStyle: { color: "#9ca3af", fontSize: 10, fontWeight: 'bold' },
            itemWidth: 10,
            itemHeight: 10,
            icon: "circle"
        },
        color: ["#8b5cf6", "#ec4899", "#3b82f6", "#10b981", "#f59e0b"],
        series: [
            {
                name: "User Groups",
                type: "pie",
                radius: ["55%", "75%"],
                center: ["50%", "42%"],
                avoidLabelOverlap: false,
                itemStyle: { 
                    borderRadius: 8, 
                    borderColor: "rgba(17, 24, 39, 0.5)", 
                    borderWidth: 2 
                },
                label: { show: false },
                emphasis: { 
                    label: { 
                        show: true, 
                        fontSize: 14, 
                        fontWeight: "900", 
                        color: "#fff",
                        formatter: "{b}\n{c} users"
                    },
                    itemStyle: {
                        shadowBlur: 10,
                        shadowOffsetX: 0,
                        shadowColor: "rgba(0, 0, 0, 0.5)"
                    }
                },
                labelLine: { show: false },
                data: distribution?.map(d => ({ name: d.name, value: d.users })) || []
            }
        ]
    };

    const containerVariants = {
        hidden: { opacity: 0 },
        visible: {
            opacity: 1,
            transition: { staggerChildren: 0.1 }
        }
    };

    const itemVariants: Variants = {
        hidden: { opacity: 0, y: 20 },
        visible: { opacity: 1, y: 0, transition: { duration: 0.5, ease: "easeOut" } }
    };

    return (
        <PageContainer>
            <motion.div 
                initial="hidden" 
                animate="visible" 
                variants={containerVariants}
                className="space-y-8 pb-20"
            >
                <div className="flex flex-col gap-2 mb-4">
                    <TieredBreadcrumbs currentTier="global" />
                    <PageHeader 
                        title="RADIUS Global Control"
                        subtitle="Centralized authentication telemetry and campus-wide bandwidth orchestration."
                        icon={Globe}
                        breadcrumbs={[
                            { label: "Dashboard", href: "/dashboard" },
                            { label: "RADIUS Overview" }
                        ]}
                        actions={
                            <div className="flex items-center gap-3">
                                <Button 
                                    variant="outline" 
                                    className="border-white/5 bg-surface-subtle/30 h-10 rounded-xl font-bold uppercase tracking-widest text-[10px]"
                                    onClick={() => router.push('/radius/nas')}
                                >
                                    <Server className="w-3.5 h-3.5 mr-2 text-primary" />
                                    NAS Inventory
                                </Button>
                                <Button 
                                    variant="outline" 
                                    className="border-white/5 bg-surface-subtle/30 h-10 rounded-xl font-bold uppercase tracking-widest text-[10px]"
                                    onClick={() => router.push('/radius/profiles')}
                                >
                                    <LayoutGrid className="w-3.5 h-3.5 mr-2 text-secondary" />
                                    Group Management
                                </Button>
                            </div>
                        }
                    />
                </div>

                <motion.div variants={itemVariants}>
                    <MonitoringFilter 
                        granularity={granularity}
                        onGranularityChange={(v) => setGranularity(v as MonitoringGranularity)}
                        onRefresh={handleRefresh}
                        isRefreshing={statsLoading}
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
                        }}
                        className="mb-8"
                    />
                </motion.div>

                {/* Top Metrics Row - Bento Style */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                    <motion.div variants={itemVariants}>
                        <MetricCard 
                            title="Total Network Users"
                            value={stats?.total_users || 0}
                            icon={<Users className="w-5 h-5" />}
                            color="primary"
                            loading={statsLoading}
                            subValue="Active Identities"
                            onClick={() => router.push('/radius/users')}
                        />
                    </motion.div>
                    <motion.div variants={itemVariants}>
                        <MetricCard 
                            title="Live Sessions"
                            value={stats?.active_sessions || 0}
                            icon={<Wifi className="w-5 h-5" />}
                            color="success"
                            loading={statsLoading}
                            isPulsing={pulse.radius}
                            subValue="Online Concurrent"
                            onClick={() => router.push('/radius/sessions')}
                        />
                    </motion.div>
                    <motion.div variants={itemVariants}>
                        <MetricCard 
                            title="Aggregate Traffic"
                            value={stats?.today_bandwidth_mib || 0}
                            icon={<Zap className="w-5 h-5" />}
                            color="info"
                            loading={statsLoading}
                            isPulsing={pulse.flow}
                            subValue="MiB Consumed Today"
                        />
                    </motion.div>
                    <motion.div variants={itemVariants}>
                        <MetricCard 
                            title="Auth Exceptions"
                            value={filteredFailedLogins.length}
                            icon={<ShieldAlert className="w-5 h-5" />}
                            color="danger"
                            loading={failedLoading || sessionsLoading}
                            isPulsing={pulse.alerts}
                            subValue={`Filtered ${lookbackDays}d window`}
                            trend={{ value: 2, isPositive: false, label: "potential threats" }}
                        />
                    </motion.div>
                </div>

                {/* Main Analytics Row */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-6">
                    <motion.div variants={itemVariants} className="lg:col-span-8">
                        <TrafficTrendChart 
                            title="Global Traffic Velocity"
                            height={400} 
                            granularity={granularity}
                            onGranularityChange={(v) => setGranularity(v as MonitoringGranularity)}
                        />
                    </motion.div>
                    <motion.div variants={itemVariants} className="lg:col-span-4">
                        <UsageHeatmap isLoading={statsLoading} />
                    </motion.div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-6">
                    <motion.div variants={itemVariants} className="lg:col-span-4">
                        <TopConsumersWidget category={topConsumersCategory} onCategoryChange={(category) => {
                            setSelectedEntity(category === "nas" ? "nas" : category === "group" ? "profile" : "all");
                        }} />
                    </motion.div>
                    <motion.div variants={itemVariants} className="lg:col-span-8">
                        {/* Distribution Charts */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 h-full">
                            <Card className="p-6 bg-surface-subtle/20 backdrop-blur-xl border-white/[0.03] flex flex-col h-full">
                                <h3 className="text-sm font-black uppercase tracking-widest text-info/80 mb-6 flex items-center gap-2">
                                    <Users size={14} /> Group Distribution
                                </h3>
                                <div className="flex-1 min-h-[300px]">
                                    <ReactECharts 
                                        option={distChartOption} 
                                        style={{ height: "100%", width: "100%" }}
                                    />
                                </div>
                            </Card>
                            <Card className="p-6 bg-surface-subtle/20 backdrop-blur-xl border-white/[0.03] flex flex-col h-full">
                                <h3 className="text-sm font-black uppercase tracking-widest text-primary/80 mb-6 flex items-center gap-2">
                                    <Activity size={14} /> Device Health Matrix
                                </h3>
                                <div className="flex-1">
                                    <NasHealthWidget />
                                </div>
                            </Card>
                        </div>
                    </motion.div>
                </div>

                {/* Third Tier Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* Left: CoA Metrics */}
                    <motion.div variants={itemVariants} className="lg:col-span-4">
                        <CoAMetricsWidget />
                    </motion.div>

                    {/* Right: Security Audit */}
                    <motion.div variants={itemVariants} className="lg:col-span-8">
                        <Card className="p-6 border-destructive/10 bg-destructive/[0.02] backdrop-blur-xl h-full flex flex-col relative group overflow-hidden">
                            <div className="absolute -left-10 -bottom-10 w-40 h-40 bg-destructive/5 blur-[50px] rounded-full pointer-events-none" />
                            
                            <div className="flex items-center justify-between mb-8 relative z-10">
                                <div className="flex items-center gap-4">
                                    <div className="p-2.5 bg-destructive/10 rounded-xl border border-destructive/20">
                                        <ShieldAlert className="w-5 h-5 text-destructive" />
                                    </div>
                                    <div>
                                        <h3 className="text-sm font-black uppercase tracking-widest text-destructive/80">Security Audit</h3>
                                        <p className="text-[10px] font-bold text-muted-foreground/60">Rejected access attempts</p>
                                    </div>
                                </div>
                                <div className="p-1 rounded-lg bg-destructive/10 border border-destructive/20 animate-pulse">
                                    <Activity size={12} className="text-destructive" />
                                </div>
                            </div>

                            <ScrollArea className="flex-1 pr-4 relative z-10 max-h-[400px]">
                                <div className="space-y-3">
                                    {filteredFailedLogins.map((log, idx) => (
                                        <div 
                                            key={idx}
                                            className="flex items-center justify-between p-3 rounded-xl bg-black/20 border border-white/5 hover:border-destructive/30 hover:bg-destructive/[0.02] transition-all cursor-default group/row"
                                        >
                                            <div className="flex items-center gap-3">
                                                <div className="w-8 h-8 rounded-lg bg-destructive/10 flex items-center justify-center text-[10px] font-black text-destructive/60 group-hover/row:text-destructive group-hover/row:bg-destructive/20 transition-all">
                                                    {log.username.substring(0, 2).toUpperCase()}
                                                </div>
                                                <div>
                                                    <p className="text-xs font-black tracking-tight truncate w-24 group-hover/row:text-foreground transition-colors">{log.username}</p>
                                                    <p className="text-[9px] font-bold text-muted-foreground/40 mt-0.5">{format(new Date(log.date), "HH:mm:ss")}</p>
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <Badge className="bg-destructive/10 text-destructive border-destructive/20 text-[8px] font-black uppercase tracking-widest px-1.5 py-0">
                                                    {log.reason.split('-')[1] || "REJECT"}
                                                </Badge>
                                                <p className="text-[8px] font-bold text-muted-foreground/30 mt-1 uppercase tracking-tighter">Access-Reject</p>
                                            </div>
                                        </div>
                                    ))}
                                    {filteredFailedLogins.length === 0 && (
                                        <div className="py-16 text-center text-muted-foreground/50 border border-dashed border-white/5 rounded-2xl">
                                            <p className="text-[10px] font-black uppercase tracking-[0.3em]">No audit events match the active filters</p>
                                            <p className="mt-2 text-[9px] font-bold uppercase tracking-[0.25em]">Try clearing the search, status, or anomaly filter.</p>
                                        </div>
                                    )}
                                </div>
                            </ScrollArea>
                        </Card>
                    </motion.div>
                </div>

                {/* Session Launchpad */}
                <motion.div variants={itemVariants}>
                    <Card className="p-10 border-white/[0.03] bg-surface-subtle/20 backdrop-blur-3xl relative overflow-hidden group">
                        <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_20%_20%,rgba(6,182,212,0.05),transparent_50%)]" />
                        <div className="absolute bottom-0 right-0 w-full h-full bg-[radial-gradient(circle_at_80%_80%,rgba(139,92,246,0.05),transparent_50%)]" />
                        
                        <div className="flex flex-col md:flex-row items-center justify-between gap-10 relative z-10">
                            <div className="flex-1 text-center md:text-left">
                                <div className="flex items-center justify-center md:justify-start gap-4 mb-6">
                                    <div className="p-4 bg-primary/10 rounded-2xl border border-primary/20 shadow-2xl shadow-primary/20 animate-pulse">
                                        <Wifi className="w-8 h-8 text-primary" />
                                    </div>
                                    <div>
                                        <h3 className="text-3xl font-black tracking-tighter text-foreground uppercase italic underline decoration-primary/30 decoration-4 underline-offset-8">Deep Control</h3>
                                        <p className="text-[10px] font-black uppercase tracking-[0.3em] text-primary/60 mt-1">Real-time session orchestration</p>
                                    </div>
                                </div>
                                <p className="text-sm text-muted-foreground max-w-xl font-bold leading-relaxed opacity-80 group-hover:opacity-100 transition-opacity">
                                    Access Tier 4 monitoring for individual session forensic analysis. Implement <span className="text-primary underline decoration-primary/20">CoA/PoD</span> overrides, dynamic bandwidth shaping, and instant disconnection across the entire NAS fleet.
                                </p>
                            </div>
                            
                            <div className="w-full md:w-auto">
                                <Button 
                                    className="w-full md:w-80 h-16 rounded-[2rem] font-black uppercase tracking-[0.2em] text-[11px] bg-primary hover:bg-primary/90 shadow-2xl shadow-primary/20 group/btn transition-all border border-white/10"
                                    onClick={() => router.push('/radius/sessions')}
                                >
                                    Launch Tier 4 Session Center
                                    <ArrowUpRight className="w-5 h-5 ml-3 group-hover/btn:translate-x-2 group-hover/btn:-translate-y-2 transition-transform duration-500" />
                                </Button>
                            </div>
                        </div>
                    </Card>
                </motion.div>
            </motion.div>
        </PageContainer>
    );
}
