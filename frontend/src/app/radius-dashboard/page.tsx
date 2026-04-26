"use client";

import React, { useState } from "react";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { 
    Activity, 
    Users, 
    Wifi, 
    Zap, 
    TrendingUp, 
    ShieldAlert,
    ShieldCheck,
    Clock,
    ArrowUpRight
} from "lucide-react";
import { motion } from "framer-motion";
import { MetricCard } from "@/components/ui/MetricCard";
import { Card } from "@/components/ui/Card";
import { 
    useRadiusStats, 
    useNetworkUsageTrends, 
    useFailedLogins,
    useUserDistribution 
} from "@/hooks/useRadiusData";
import ReactECharts from "echarts-for-react";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { Spinner } from "@/components/ui/Spinner";
import { Badge } from "@/components/ui/Badge";
import { ScrollArea } from "@/components/ui/ScrollArea";
import { Button } from "@/components/ui/Button";
import { useRouter } from "next/navigation";

export default function RadiusDashboardPage() {
    const router = useRouter();
    const [granularity, setGranularity] = useState<"hour" | "day" | "week" | "month">("day");
    
    // Data Fetching
    const { data: stats, isLoading: statsLoading } = useRadiusStats();
    const { data: trends, isLoading: trendsLoading } = useNetworkUsageTrends(granularity);
    const { data: failedLogins, isLoading: failedLoading } = useFailedLogins(10);
    const { data: distribution } = useUserDistribution();

    // Chart Configuration (ECharts)
    const usageChartOption = {
        backgroundColor: "transparent",
        tooltip: {
            trigger: "axis",
            axisPointer: { 
                type: "line", 
                lineStyle: { color: "rgba(139, 92, 246, 0.5)", width: 2, type: "dashed" } 
            },
            backgroundColor: "rgba(17, 24, 39, 0.8)",
            backdropFilter: "blur(8px)",
            borderColor: "rgba(139, 92, 246, 0.3)",
            borderWidth: 1,
            textStyle: { color: "#fff", fontSize: 12 },
            padding: [10, 15],
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            formatter: (params: any) => {
                let res = `<div style="font-weight: bold; margin-bottom: 5px; color: #9ca3af">${params[0].axisValue}</div>`;
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                params.forEach((item: any) => {
                    const value = item.seriesName === "Sessions" 
                        ? item.value 
                        : `${(item.value / (1024 * 1024)).toFixed(2)} MiB`;
                    res += `
                        <div style="display: flex; align-items: center; justify-content: space-between; gap: 20px;">
                            <span style="display: flex; align-items: center; gap: 5px;">
                                <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background-color:${item.color};"></span>
                                ${item.seriesName}
                            </span>
                            <span style="font-weight: bold; color: #fff">${value}</span>
                        </div>`;
                });
                return res;
            }
        },
        legend: {
            data: ["Download", "Upload", "Sessions"],
            textStyle: { color: "#9ca3af", fontSize: 11 },
            top: 0,
            itemWidth: 12,
            itemHeight: 12,
            itemGap: 20
        },
        grid: { left: "2%", right: "2%", bottom: "3%", top: "15%", containLabel: true },
        xAxis: [
            {
                type: "category",
                boundaryGap: false,
                data: trends?.map(t => format(new Date(t.time), granularity === "hour" ? "HH:mm" : "dd MMM")).reverse() || [],
                axisLabel: { color: "#6b7280", fontSize: 10, margin: 15 },
                axisLine: { show: false },
                axisTick: { show: false }
            }
        ],
        yAxis: [
            {
                type: "value",
                name: "Traffic (MiB)",
                nameTextStyle: { color: "#4b5563", fontSize: 10, padding: [0, 0, 0, 40] },
                axisLabel: { color: "#4b5563", fontSize: 10, formatter: (value: number) => `${(value / (1024 * 1024)).toFixed(0)}` },
                splitLine: { lineStyle: { color: "rgba(255, 255, 255, 0.03)", type: "dashed" } }
            },
            {
                type: "value",
                name: "Sessions",
                nameTextStyle: { color: "#4b5563", fontSize: 10, padding: [0, 40, 0, 0] },
                axisLabel: { color: "#4b5563", fontSize: 10 },
                splitLine: { show: false }
            }
        ],
        series: [
            {
                name: "Download",
                type: "line",
                smooth: true,
                showSymbol: false,
                lineStyle: { width: 3, color: "#10b981" },
                areaStyle: { 
                    opacity: 0.1, 
                    color: {
                        type: "linear",
                        x: 0, y: 0, x2: 0, y2: 1,
                        colorStops: [{ offset: 0, color: "#10b981" }, { offset: 1, color: "transparent" }]
                    }
                },
                itemStyle: { color: "#10b981" },
                data: trends?.map(t => t.download).reverse() || []
            },
            {
                name: "Upload",
                type: "line",
                smooth: true,
                showSymbol: false,
                lineStyle: { width: 3, color: "#3b82f6" },
                areaStyle: { 
                    opacity: 0.1, 
                    color: {
                        type: "linear",
                        x: 0, y: 0, x2: 0, y2: 1,
                        colorStops: [{ offset: 0, color: "#3b82f6" }, { offset: 1, color: "transparent" }]
                    }
                },
                itemStyle: { color: "#3b82f6" },
                data: trends?.map(t => t.upload).reverse() || []
            },
            {
                name: "Sessions",
                type: "bar",
                yAxisIndex: 1,
                barWidth: "20%",
                itemStyle: { 
                    color: "rgba(245, 158, 11, 0.3)",
                    borderRadius: [4, 4, 0, 0] 
                },
                data: trends?.map(t => t.sessions).reverse() || []
            }
        ]
    };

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
            textStyle: { color: "#9ca3af", fontSize: 10 },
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
                        fontSize: 16, 
                        fontWeight: "bold", 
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

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const itemVariants: any = {
        hidden: { opacity: 0, y: 20 },
        visible: { opacity: 1, y: 0, transition: { duration: 0.5, ease: "easeOut" } }
    };

    return (
        <PageContainer>
            <motion.div 
                initial="hidden" 
                animate="visible" 
                variants={containerVariants}
                className="space-y-8"
            >
                <PageHeader 
                    title="RADIUS Enterprise Analytics"
                    subtitle="Comprehensive monitoring of authentication traffic, session health, and network usage."
                    icon={Activity}
                    breadcrumbs={[{ label: "Network" }, { label: "RADIUS" }, { label: "Analytics" }]}
                    actions={
                        <div className="flex items-center gap-1 bg-surface-subtle/50 p-1 rounded-xl border border-[rgba(255,255,255,0.05)] backdrop-blur-md">
                            {["hour", "day", "week", "month"].map((g) => (
                                <button
                                    key={g}
                                    onClick={() => setGranularity(g as "hour" | "day" | "week" | "month")}
                                    className={cn(
                                        "px-4 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all relative overflow-hidden",
                                        granularity === g 
                                            ? "text-primary-foreground" 
                                            : "text-muted-foreground hover:text-foreground"
                                    )}
                                >
                                    {granularity === g && (
                                        <motion.div 
                                            layoutId="active-gran"
                                            className="absolute inset-0 bg-primary shadow-lg shadow-[rgba(6,182,212,0.2)] z-0"
                                            transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                                        />
                                    )}
                                    <span className="relative z-10">{g}</span>
                                </button>
                            ))}
                        </div>
                    }
                />

                {/* Top Metrics Row */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                    <motion.div variants={itemVariants}>
                        <MetricCard 
                            title="Total Radius Users"
                            value={stats?.total_users || 0}
                            icon={<Users className="w-5 h-5" />}
                            color="primary"
                            loading={statsLoading}
                            subValue="Provisioned Accounts"
                            trend={{ value: 12, isPositive: true, label: "this month" }}
                        />
                    </motion.div>
                    <motion.div variants={itemVariants}>
                        <MetricCard 
                            title="Active Sessions"
                            value={stats?.active_sessions || 0}
                            icon={<Wifi className="w-5 h-5" />}
                            color="success"
                            loading={statsLoading}
                            subValue="Concurrent Online"
                            trend={{ value: 5, isPositive: true }}
                        />
                    </motion.div>
                    <motion.div variants={itemVariants}>
                        <MetricCard 
                            title="Bandwidth Today"
                            value={stats?.today_bandwidth_mib || 0}
                            icon={<Zap className="w-5 h-5" />}
                            color="info"
                            loading={statsLoading}
                            subValue="MiB Consumed"
                            trend={{ value: 8, isPositive: false }}
                        />
                    </motion.div>
                    <motion.div variants={itemVariants}>
                        <MetricCard 
                            title="Failed Logins"
                            value={failedLogins?.length || 0}
                            icon={<ShieldAlert className="w-5 h-5" />}
                            color="danger"
                            loading={failedLoading}
                            subValue="Recent Rejections"
                            trend={{ value: 2, isPositive: false, label: "Access-Reject" }}
                        />
                    </motion.div>
                </div>

                {/* Main Content Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Usage Trends Chart */}
                    <motion.div variants={itemVariants} className="lg:col-span-2">
                        <Card className="p-6 overflow-hidden relative group bg-surface-subtle/30 backdrop-blur-xl border-[rgba(255,255,255,0.05)] hover:border-[rgba(255,255,255,0.1)] transition-colors">
                            <div className="flex items-center justify-between mb-8">
                                <div className="flex items-center gap-4">
                                    <div className="p-2.5 bg-[rgba(6,182,212,0.1)] rounded-xl">
                                        <TrendingUp className="w-6 h-6 text-primary" />
                                    </div>
                                    <div>
                                        <h3 className="text-xl font-black tracking-tight">Network Usage Trends</h3>
                                        <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold">Real-time Traffic Telemetry</p>
                                    </div>
                                </div>
                            </div>
                            
                            <div className="h-[400px] w-full">
                                {trendsLoading ? (
                                    <div className="h-full w-full flex items-center justify-center">
                                        <Spinner size="lg" />
                                    </div>
                                ) : (
                                    <ReactECharts 
                                        option={usageChartOption} 
                                        style={{ height: "100%", width: "100%" }}
                                        theme="dark"
                                    />
                                )}
                            </div>
                        </Card>
                    </motion.div>

                    {/* User Distribution */}
                    <motion.div variants={itemVariants}>
                        <Card className="p-6 overflow-hidden flex flex-col h-full bg-surface-subtle/30 backdrop-blur-xl border-[rgba(255,255,255,0.05)] hover:border-[rgba(255,255,255,0.1)] transition-colors">
                            <div className="flex items-center gap-4 mb-8">
                                <div className="p-2.5 bg-info/10 rounded-xl">
                                    <Users className="w-6 h-6 text-info" />
                                </div>
                                <div>
                                    <h3 className="text-xl font-black tracking-tight">User Groups</h3>
                                    <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold">Profile Distribution</p>
                                </div>
                            </div>
                            
                            <div className="flex-1 min-h-[350px]">
                                <ReactECharts 
                                    option={distChartOption} 
                                    style={{ height: "100%", width: "100%" }}
                                />
                            </div>
                        </Card>
                    </motion.div>
                </div>

                {/* Bottom Row */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pb-8">
                    {/* Recent Failed Logins */}
                    <motion.div variants={itemVariants}>
                        <Card className="p-6 border-destructive/20 bg-destructive/[0.03] backdrop-blur-md">
                            <div className="flex items-center justify-between mb-8">
                                <div className="flex items-center gap-4">
                                    <div className="p-2.5 bg-destructive/10 rounded-xl">
                                        <ShieldAlert className="w-6 h-6 text-destructive" />
                                    </div>
                                    <div>
                                        <h3 className="text-xl font-black tracking-tight text-destructive">Security Audit</h3>
                                        <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold">Failed Login Attempts</p>
                                    </div>
                                </div>
                                <Badge variant="outline" className="border-destructive/30 text-destructive bg-destructive/10 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider">
                                    Threat Intel
                                </Badge>
                            </div>

                            <ScrollArea className="h-[350px] pr-4">
                                <div className="space-y-3">
                                    {failedLogins?.map((log, idx) => (
                                        <motion.div 
                                            key={idx}
                                            initial={{ opacity: 0, x: -10 }}
                                            animate={{ opacity: 1, x: 0 }}
                                            transition={{ delay: idx * 0.05 }}
                                            className="flex items-center justify-between p-4 rounded-2xl bg-surface-subtle/50 border border-[rgba(255,255,255,0.05)] group hover:bg-surface-highlight/40 hover:border-[rgba(255,255,255,0.1)] transition-all cursor-default"
                                        >
                                            <div className="flex items-center gap-4">
                                                <div className="w-10 h-10 rounded-xl bg-destructive/20 flex items-center justify-center text-xs font-black text-destructive ring-1 ring-destructive/30">
                                                    {log.username.substring(0, 2).toUpperCase()}
                                                </div>
                                                <div>
                                                    <p className="text-sm font-black tracking-tight">{log.username}</p>
                                                    <div className="flex items-center gap-2 mt-1">
                                                        <span className="text-[10px] text-muted-foreground font-medium flex items-center gap-1">
                                                            <Clock size={10} className="text-muted-foreground/50" />
                                                            {format(new Date(log.date), "HH:mm:ss")}
                                                        </span>
                                                        <span className="w-1 h-1 rounded-full bg-[rgba(255,255,255,0.1)]" />
                                                        <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-tighter">
                                                            {format(new Date(log.date), "dd MMM yyyy")}
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="flex flex-col items-end gap-1">
                                                <Badge className="bg-destructive/10 text-destructive border-destructive/20 text-[9px] font-black uppercase tracking-widest px-2 py-0.5">
                                                    {log.reason}
                                                </Badge>
                                                <span className="text-[8px] text-muted-foreground font-bold tracking-widest uppercase">Reject</span>
                                            </div>
                                        </motion.div>
                                    ))}
                                    {(!failedLogins || failedLogins.length === 0) && (
                                        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
                                            <ShieldCheck className="w-12 h-12 text-success/20 mb-4" />
                                            <p className="font-bold text-sm">Security Perimeter Intact</p>
                                            <p className="text-xs">No failed login attempts detected in recent logs.</p>
                                        </div>
                                    )}
                                </div>
                            </ScrollArea>
                        </Card>
                    </motion.div>

                    {/* Active Sessions Mini Monitor */}
                    <motion.div variants={itemVariants}>
                        <Card className="p-6 border-success/20 bg-success/[0.03] backdrop-blur-md flex flex-col h-full">
                             <div className="flex items-center justify-between mb-8">
                                <div className="flex items-center gap-4">
                                    <div className="p-2.5 bg-success/10 rounded-xl">
                                        <Wifi className="w-6 h-6 text-success" />
                                    </div>
                                    <div>
                                        <h3 className="text-xl font-black tracking-tight text-success">Live Monitor</h3>
                                        <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold">Orchestration Health</p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2 bg-success/10 px-3 py-1 rounded-full border border-success/20">
                                    <span className="relative flex h-2 w-2">
                                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-success opacity-[0.75]"></span>
                                        <span className="relative inline-flex rounded-full h-2 w-2 bg-success"></span>
                                    </span>
                                    <span className="text-[9px] font-black text-success uppercase tracking-widest">Active</span>
                                </div>
                            </div>

                            <div className="flex-1 flex flex-col items-center justify-center text-center px-8 relative overflow-hidden">
                                {/* Decorative elements */}
                                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 bg-success/5 rounded-full blur-3xl -z-10" />
                                
                                <div className="relative">
                                    <motion.div 
                                        animate={{ scale: [1, 1.05, 1] }}
                                        transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
                                        className="w-24 h-24 rounded-3xl bg-success/10 flex items-center justify-center mb-6 shadow-2xl shadow-success/10 border border-success/20"
                                    >
                                        <Activity className="w-12 h-12 text-success" />
                                    </motion.div>
                                    <motion.div 
                                        className="absolute -top-2 -right-2 bg-primary p-2 rounded-full shadow-lg"
                                        animate={{ y: [0, -5, 0] }}
                                        transition={{ duration: 2, repeat: Infinity }}
                                    >
                                        <Zap className="w-4 h-4 text-primary-foreground" />
                                    </motion.div>
                                </div>
                                
                                <h4 className="text-2xl font-black tracking-tight text-success uppercase mb-2">Orchestration Engine</h4>
                                <p className="text-xs text-muted-foreground max-w-[320px] leading-relaxed font-medium">
                                    Advanced session lifecycle management with <span className="text-foreground font-bold italic">Change of Authorization</span> and <span className="text-foreground font-bold italic">Packet of Disconnect</span> capabilities.
                                </p>
                                
                                <div className="grid grid-cols-2 gap-4 w-full mt-10">
                                    <div className="p-4 rounded-2xl bg-surface-subtle/50 border border-[rgba(255,255,255,0.05)]">
                                        <p className="text-lg font-black text-foreground">{stats?.active_sessions || 0}</p>
                                        <p className="text-[8px] uppercase tracking-widest font-black text-muted-foreground mt-1">Live Users</p>
                                    </div>
                                    <div className="p-4 rounded-2xl bg-surface-subtle/50 border border-[rgba(255,255,255,0.05)]">
                                        <p className="text-lg font-black text-foreground">{(stats?.today_bandwidth_mib || 0).toLocaleString()}</p>
                                        <p className="text-[8px] uppercase tracking-widest font-black text-muted-foreground mt-1">MiB Today</p>
                                    </div>
                                </div>

                                <Button 
                                    className="mt-8 w-full h-12 rounded-2xl font-black uppercase tracking-widest text-xs bg-success hover:bg-success/90 shadow-xl shadow-success/20"
                                    onClick={() => router.push('/radius-sessions')}
                                >
                                    Launch Session Manager
                                    <ArrowUpRight className="w-4 h-4 ml-2" />
                                </Button>
                            </div>
                        </Card>
                    </motion.div>
                </div>
            </motion.div>
        </PageContainer>
    );
}
