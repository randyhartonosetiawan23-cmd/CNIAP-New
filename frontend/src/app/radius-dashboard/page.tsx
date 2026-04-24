"use client";

import React, { useState } from "react";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { 
    Activity, 
    Users, 
    Wifi, 
    Zap, 
    AlertCircle, 
    TrendingUp, 
    ShieldAlert,
    Clock,
    ArrowUpRight,
    ArrowDownRight,
    Search
} from "lucide-react";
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

export default function RadiusDashboardPage() {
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
            axisPointer: { type: "cross", label: { backgroundColor: "#6a7985" } },
            backgroundColor: "rgba(17, 24, 39, 0.8)",
            borderColor: "rgba(75, 85, 99, 0.3)",
            textStyle: { color: "#fff" },
        },
        legend: {
            data: ["Download", "Upload", "Sessions"],
            textStyle: { color: "#9ca3af" },
            top: 0
        },
        grid: { left: "3%", right: "4%", bottom: "3%", containLabel: true },
        xAxis: [
            {
                type: "category",
                boundaryGap: false,
                data: trends?.map(t => format(new Date(t.time), granularity === "hour" ? "HH:mm" : "dd MMM")).reverse() || [],
                axisLabel: { color: "#6b7280" },
                axisLine: { lineStyle: { color: "#374151" } }
            }
        ],
        yAxis: [
            {
                type: "value",
                name: "Traffic (MiB)",
                axisLabel: { color: "#6b7280", formatter: (value: number) => `${(value / (1024 * 1024)).toFixed(1)}` },
                splitLine: { lineStyle: { color: "#1f2937" } }
            },
            {
                type: "value",
                name: "Sessions",
                axisLabel: { color: "#6b7280" },
                splitLine: { show: false }
            }
        ],
        series: [
            {
                name: "Download",
                type: "line",
                stack: "Total",
                smooth: true,
                areaStyle: { opacity: 0.2, color: "#10b981" },
                itemStyle: { color: "#10b981" },
                data: trends?.map(t => t.download).reverse() || []
            },
            {
                name: "Upload",
                type: "line",
                stack: "Total",
                smooth: true,
                areaStyle: { opacity: 0.2, color: "#3b82f6" },
                itemStyle: { color: "#3b82f6" },
                data: trends?.map(t => t.upload).reverse() || []
            },
            {
                name: "Sessions",
                type: "bar",
                yAxisIndex: 1,
                itemStyle: { color: "rgba(245, 158, 11, 0.3)", borderRadius: [4, 4, 0, 0] },
                data: trends?.map(t => t.sessions).reverse() || []
            }
        ]
    };

    const distChartOption = {
        backgroundColor: "transparent",
        tooltip: { trigger: "item", backgroundColor: "rgba(17, 24, 39, 0.8)", textStyle: { color: "#fff" } },
        legend: { bottom: "5%", left: "center", textStyle: { color: "#9ca3af" } },
        series: [
            {
                name: "User Distribution",
                type: "pie",
                radius: ["40%", "70%"],
                avoidLabelOverlap: false,
                itemStyle: { borderRadius: 10, borderColor: "#111827", borderWidth: 2 },
                label: { show: false, position: "center" },
                emphasis: { label: { show: true, fontSize: 20, fontWeight: "bold", color: "#fff" } },
                labelLine: { show: false },
                data: distribution?.map(d => ({ name: d.name, value: d.users })) || []
            }
        ]
    };

    return (
        <PageContainer>
            <PageHeader 
                title="RADIUS Enterprise Analytics"
                subtitle="Comprehensive monitoring of authentication traffic, session health, and network usage."
                icon={Activity}
                breadcrumbs={[{ label: "Network" }, { label: "RADIUS" }, { label: "Analytics" }]}
                actions={
                    <div className="flex items-center gap-2 bg-surface-subtle p-1 rounded-lg border border-white/5">
                        {["hour", "day", "week", "month"].map((g) => (
                            <button
                                key={g}
                                onClick={() => setGranularity(g as any)}
                                className={cn(
                                    "px-3 py-1 rounded-md text-xs font-medium transition-all",
                                    granularity === g 
                                        ? "bg-primary text-primary-foreground shadow-lg shadow-primary/20" 
                                        : "text-muted-foreground hover:text-foreground hover:bg-white/5"
                                )}
                            >
                                {g.toUpperCase()}
                            </button>
                        ))}
                    </div>
                }
            />

            {/* Top Metrics Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mt-8">
                <MetricCard 
                    title="Total Radius Users"
                    value={stats?.total_users || 0}
                    icon={<Users />}
                    color="primary"
                    loading={statsLoading}
                    subValue="Provisioned Accounts"
                    trend={{ value: 12, isPositive: true, label: "this month" }}
                />
                <MetricCard 
                    title="Active Sessions"
                    value={stats?.active_sessions || 0}
                    icon={<Wifi />}
                    color="success"
                    loading={statsLoading}
                    subValue="Concurrent Online"
                    trend={{ value: 5, isPositive: true }}
                />
                <MetricCard 
                    title="Bandwidth Today"
                    value={stats?.today_bandwidth_mib || 0}
                    icon={<Zap />}
                    color="info"
                    loading={statsLoading}
                    subValue="MiB Consumed"
                    trend={{ value: 8, isPositive: false }}
                />
                <MetricCard 
                    title="Failed Logins"
                    value={failedLogins?.length || 0}
                    icon={<ShieldAlert />}
                    color="danger"
                    loading={failedLoading}
                    subValue="Recent Rejections"
                    trend={{ value: 2, isPositive: false, label: "Access-Reject" }}
                />
            </div>

            {/* Main Content Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-8">
                {/* Usage Trends Chart */}
                <Card className="lg:col-span-2 p-6 overflow-hidden relative group">
                    <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-3">
                            <div className="p-2 bg-primary/10 rounded-lg">
                                <TrendingUp className="w-5 h-5 text-primary" />
                            </div>
                            <div>
                                <h3 className="text-lg font-bold">Network Usage Trends</h3>
                                <p className="text-xs text-muted-foreground">Traffic volume and session count over time</p>
                            </div>
                        </div>
                    </div>
                    
                    <div className="h-[350px] w-full">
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

                {/* User Distribution */}
                <Card className="p-6 overflow-hidden flex flex-col">
                    <div className="flex items-center gap-3 mb-6">
                        <div className="p-2 bg-info/10 rounded-lg">
                            <Search className="w-5 h-5 text-info" />
                        </div>
                        <div>
                            <h3 className="text-lg font-bold">User Groups</h3>
                            <p className="text-xs text-muted-foreground">Distribution by RADIUS Profile</p>
                        </div>
                    </div>
                    
                    <div className="flex-1 min-h-[300px]">
                        <ReactECharts 
                            option={distChartOption} 
                            style={{ height: "100%", width: "100%" }}
                        />
                    </div>
                </Card>
            </div>

            {/* Bottom Row */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-8">
                {/* Recent Failed Logins */}
                <Card className="p-6 border-destructive/10 bg-destructive/5">
                    <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-3">
                            <div className="p-2 bg-destructive/10 rounded-lg">
                                <AlertCircle className="w-5 h-5 text-destructive" />
                            </div>
                            <div>
                                <h3 className="text-lg font-bold text-destructive">Recent Failed Logins</h3>
                                <p className="text-xs text-muted-foreground">Suspicious activity and credential errors</p>
                            </div>
                        </div>
                        <Badge variant="outline" className="border-destructive/20 text-destructive">
                            Security Audit
                        </Badge>
                    </div>

                    <ScrollArea className="h-[300px] pr-4">
                        <div className="space-y-4">
                            {failedLogins?.map((log, idx) => (
                                <div key={idx} className="flex items-center justify-between p-3 rounded-lg bg-surface-highlight/30 border border-white/5 group hover:bg-surface-highlight/50 transition-colors">
                                    <div className="flex items-center gap-3">
                                        <div className="w-8 h-8 rounded-full bg-destructive/20 flex items-center justify-center text-[10px] font-bold text-destructive">
                                            {log.username.substring(0, 2).toUpperCase()}
                                        </div>
                                        <div>
                                            <p className="text-sm font-semibold">{log.username}</p>
                                            <p className="text-[10px] text-muted-foreground flex items-center gap-1">
                                                <Clock size={10} />
                                                {format(new Date(log.date), "dd MMM yyyy, HH:mm:ss")}
                                            </p>
                                        </div>
                                    </div>
                                    <Badge className="bg-destructive/10 text-destructive border-destructive/20">
                                        {log.reason}
                                    </Badge>
                                </div>
                            ))}
                            {(!failedLogins || failedLogins.length === 0) && (
                                <div className="text-center py-12 text-muted-foreground italic text-sm">
                                    No failed login attempts detected.
                                </div>
                            )}
                        </div>
                    </ScrollArea>
                </Card>

                {/* Active Sessions Mini Table or Placeholder */}
                <Card className="p-6 border-success/10 bg-success/5">
                     <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-3">
                            <div className="p-2 bg-success/10 rounded-lg">
                                <Wifi className="w-5 h-5 text-success" />
                            </div>
                            <div>
                                <h3 className="text-lg font-bold text-success">Live Session Monitor</h3>
                                <p className="text-xs text-muted-foreground">Currently authenticated network endpoints</p>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="relative flex h-2 w-2">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-success opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-success"></span>
                            </span>
                            <span className="text-[10px] font-bold text-success uppercase tracking-wider">Live</span>
                        </div>
                    </div>

                    <div className="bg-surface-subtle/50 rounded-xl border border-white/5 p-8 flex flex-col items-center justify-center text-center">
                        <div className="w-16 h-16 rounded-full bg-success/10 flex items-center justify-center mb-4">
                            <Activity className="w-8 h-8 text-success animate-pulse" />
                        </div>
                        <h4 className="font-bold text-success">Real-time Orchestration</h4>
                        <p className="text-xs text-muted-foreground max-w-[250px] mt-2">
                            Advanced session management with CoA/PoD capabilities is available in the specialized Sessions view.
                        </p>
                        <button className="mt-6 px-4 py-2 bg-success/10 hover:bg-success/20 text-success text-xs font-bold rounded-lg border border-success/20 transition-all">
                            Go to Session Manager
                        </button>
                    </div>
                </Card>
            </div>
        </PageContainer>
    );
}
