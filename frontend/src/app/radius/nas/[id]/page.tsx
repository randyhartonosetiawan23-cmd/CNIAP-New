"use client";

import React, { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { 
    Activity, 
    HardDrive, 
    Wifi, 
    Users, 
    Zap, 
    ArrowLeft,
    CheckCircle2,
    XCircle,
    ShieldCheck,
    Clock,
    Signal,
    MoreVertical,
    BarChart3,
    ArrowUpCircle,
    ArrowDownCircle,
    History
} from "lucide-react";
import { motion } from "framer-motion";
import { useNasAnalytics } from "@/hooks/useRadiusData";
import { MetricCard } from "@/components/ui/MetricCard";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { TrafficTrendChart } from "@/components/widgets/analytics/TrafficTrendChart";
import { format } from "date-fns";
import { Skeleton } from "@/components/ui/Skeleton";
import { ScrollArea } from "@/components/ui/ScrollArea";
import { cn } from "@/lib/utils";
import { TieredBreadcrumbs } from "@/components/features/monitoring/TieredBreadcrumbs";
import { UsageHeatmap } from "@/components/widgets/analytics/UsageHeatmap";

export default function NasDetailPage() {
    const params = useParams();
    const router = useRouter();
    const nasId = parseInt(params.id as string);
    const { data: nas, isLoading } = useNasAnalytics(nasId);
    const [granularity, setGranularity] = useState<"hour" | "day" | "week" | "month">("day");

    if (isLoading && !nas) {
        return (
            <PageContainer>
                <div className="space-y-8 animate-pulse">
                    <div className="h-20 bg-white/5 rounded-2xl" />
                    <div className="grid grid-cols-4 gap-6">
                        {[1, 2, 3, 4].map(i => <div key={i} className="h-32 bg-white/5 rounded-2xl" />)}
                    </div>
                    <div className="h-[400px] bg-white/5 rounded-2xl" />
                </div>
            </PageContainer>
        );
    }

    if (!nas) return null;

    const formatBytes = (bytes: number) => {
        if (bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    };

    return (
        <PageContainer>
            <div className="space-y-8 pb-20">
                <div className="flex flex-col gap-2 mb-8">
                    <TieredBreadcrumbs 
                        currentTier="nas" 
                        nasId={nas.nasname} 
                        nasName={nas.shortname || undefined} 
                    />
                    <PageHeader 
                        title={`NAS Detail: ${nas.shortname || nas.nasname}`}
                        subtitle={`Monitoring telemetry for node ${nas.nasname} infrastructure.`}
                        icon={HardDrive}
                        breadcrumbs={[
                            { label: "Network", href: "/radius" },
                            { label: "NAS Inventory", href: "/radius/nas" },
                            { label: nas.shortname || nas.nasname }
                        ]}
                        actions={
                            <div className="flex items-center gap-3">
                                <Button 
                                    variant="outline" 
                                    className="border-white/5 bg-surface-subtle/30 h-10 rounded-xl font-bold uppercase tracking-widest text-[10px]"
                                    onClick={() => router.back()}
                                >
                                    <ArrowLeft className="w-3.5 h-3.5 mr-2" />
                                    Return
                                </Button>
                                <Badge className={cn(
                                    "h-10 px-4 rounded-xl border font-black uppercase tracking-widest text-[10px] flex items-center gap-2",
                                    nas.health.status === 'online' 
                                        ? "bg-success/10 text-success border-success/20 shadow-lg shadow-success/5" 
                                        : "bg-destructive/10 text-destructive border-destructive/20"
                                )}>
                                    {nas.health.status === 'online' ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                                    {nas.health.status}
                                </Badge>
                            </div>
                        }
                    />
                </div>

                {/* NAS Metrics Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                    <MetricCard 
                        title="Unique User Count"
                        value={nas.unique_users}
                        icon={<Users className="w-5 h-5 text-primary" />}
                        color="primary"
                        subValue="Historical Distinct"
                        variant="compact"
                    />
                    <MetricCard 
                        title="Aggregated Sessions"
                        value={nas.total_sessions}
                        icon={<Wifi className="w-5 h-5 text-success" />}
                        color="success"
                        subValue="Total Lifecycle Starts"
                        variant="compact"
                    />
                    <MetricCard 
                        title="Total Throughput"
                        value={`${nas.total_bytes > 0 ? (nas.total_bytes / (1024 * 1024)).toFixed(2) : "0"} MiB`}
                        icon={<Zap className="w-5 h-5 text-info" />}
                        color="info"
                        subValue="Accumulated Bandwidth"
                        variant="compact"
                    />
                    <MetricCard 
                        title="Access Latency"
                        value={`${nas.health.latency_ms || 0} ms`}
                        icon={<Activity className="w-5 h-5 text-secondary" />}
                        color="secondary"
                        subValue="ICMP RTT Latency"
                        variant="compact"
                    />
                </div>

                {/* Charts Row */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-6">
                    <div className="lg:col-span-8">
                        <TrafficTrendChart 
                            title="Node Traffic Velocity"
                            nasIp={nas.nasname}
                            height={360}
                        />
                    </div>
                    <div className="lg:col-span-4">
                        <UsageHeatmap title="Node Activity Density" />
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Primary Traffic Analytics */}
                    <div className="lg:col-span-2 space-y-6">
                        <Card className="p-6 bg-surface-subtle/20 backdrop-blur-xl border-white/[0.03]">
                            <div className="flex items-center justify-between mb-6">
                                <div className="flex items-center gap-3">
                                    <div className="p-2 bg-primary/10 rounded-lg">
                                        <History size={18} className="text-primary" />
                                    </div>
                                    <h3 className="font-black uppercase tracking-widest text-xs text-primary/80">Active Sessions on this NAS</h3>
                                </div>
                                <Button variant="ghost" size="sm" className="h-8 text-[10px] font-black uppercase tracking-widest text-muted-foreground hover:text-primary">
                                    View All Sessions
                                </Button>
                            </div>
                            <div className="flex flex-col items-center justify-center py-20 opacity-40">
                                <Activity size={48} className="text-muted-foreground/20 mb-4 animate-pulse" />
                                <p className="text-[10px] font-black uppercase tracking-widest">Real-time session stream pending...</p>
                            </div>
                        </Card>
                    </div>

                    {/* Side Info Panel */}
                    <div className="space-y-6">
                        <Card className="p-6 bg-surface-subtle/20 backdrop-blur-xl border-white/[0.03] flex flex-col relative overflow-hidden group">
                            <div className="absolute -right-20 -top-20 w-40 h-40 bg-secondary/5 blur-[50px] rounded-full pointer-events-none group-hover:bg-secondary/10 transition-colors" />
                            
                            <h3 className="font-black uppercase tracking-widest text-[10px] text-muted-foreground/60 mb-6 relative z-10 flex items-center gap-2">
                                <Signal size={12} className="text-secondary" />
                                Device Information
                            </h3>

                            <div className="space-y-4 relative z-10">
                                <div className="flex justify-between items-center py-3 border-b border-white/5">
                                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">NAS Identity</span>
                                    <span className="text-xs font-black tracking-tight">{nas.nasname}</span>
                                </div>
                                <div className="flex justify-between items-center py-3 border-b border-white/5">
                                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Description</span>
                                    <span className="text-xs font-black tracking-tight text-right truncate max-w-[150px]">{nas.shortname || "No Alias"}</span>
                                </div>
                                <div className="flex justify-between items-center py-3 border-b border-white/5">
                                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Last Telemetry</span>
                                    <span className="text-[10px] font-black tracking-tight">{format(new Date(nas.health.last_check), "dd MMM HH:mm:ss")}</span>
                                </div>
                                <div className="flex justify-between items-center py-3 border-b border-white/5">
                                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Uptime Probability</span>
                                    <Badge className="bg-emerald-500/10 text-emerald-500 border-emerald-500/20 text-[9px] font-black tracking-widest uppercase px-2 py-0">99.8%</Badge>
                                </div>
                            </div>

                            <div className="mt-8 pt-6 border-t border-white/5 relative z-10">
                                <h3 className="font-black uppercase tracking-widest text-[10px] text-muted-foreground/60 mb-4">Traffic Breakdown</h3>
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="p-3 bg-black/20 rounded-xl border border-white/5">
                                        <div className="flex items-center gap-2 mb-1">
                                            <ArrowDownCircle size={10} className="text-primary" />
                                            <span className="text-[9px] font-black uppercase text-muted-foreground/40">In</span>
                                        </div>
                                        <p className="text-sm font-black tracking-tighter">64.2 <span className="text-[10px] text-muted-foreground font-bold">GiB</span></p>
                                    </div>
                                    <div className="p-3 bg-black/20 rounded-xl border border-white/5">
                                        <div className="flex items-center gap-2 mb-1">
                                            <ArrowUpCircle size={10} className="text-secondary" />
                                            <span className="text-[9px] font-black uppercase text-muted-foreground/40">Out</span>
                                        </div>
                                        <p className="text-sm font-black tracking-tighter">12.5 <span className="text-[10px] text-muted-foreground font-bold">GiB</span></p>
                                    </div>
                                </div>
                            </div>
                        </Card>

                        <Card className="p-6 bg-destructive/[0.02] border-destructive/10 backdrop-blur-xl relative overflow-hidden group">
                            <div className="absolute -left-10 -bottom-10 w-32 h-32 bg-destructive/5 blur-[40px] rounded-full pointer-events-none group-hover:bg-destructive/10 transition-colors" />
                            
                            <div className="flex items-center gap-3 mb-6 relative z-10">
                                <ShieldCheck size={18} className="text-destructive" />
                                <h3 className="font-black uppercase tracking-widest text-xs text-destructive/80">Exception Logs</h3>
                            </div>
                            
                            <div className="space-y-3 relative z-10">
                                <div className="text-[10px] font-bold text-muted-foreground/40 text-center py-10 border border-dashed border-white/5 rounded-2xl">
                                    No critical exceptions on this node.
                                </div>
                            </div>
                        </Card>
                    </div>
                </div>
            </div>
        </PageContainer>
    );
}

