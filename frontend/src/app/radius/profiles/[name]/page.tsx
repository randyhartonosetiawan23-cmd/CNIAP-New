"use client";

import React, { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { 
    Activity, 
    LayoutGrid, 
    Users, 
    Zap, 
    ArrowLeft,
    ShieldCheck,
    BarChart3,
    ArrowUpCircle,
    ArrowDownCircle,
    PieChart,
    Settings,
    MoreVertical,
    FileText,
    TrendingUp
} from "lucide-react";
import { motion } from "framer-motion";
import { useProfileAnalytics } from "@/hooks/useRadiusData";
import { MetricCard } from "@/components/ui/MetricCard";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { TieredBreadcrumbs } from "@/components/features/monitoring/TieredBreadcrumbs";
import { ComparisonChart } from "@/components/widgets/analytics/ComparisonChart";
import { TrafficTrendChart } from "@/components/widgets/analytics/TrafficTrendChart";
import { format } from "date-fns";

export default function ProfileDetailPage() {
    const params = useParams();
    const router = useRouter();
    const profileName = decodeURIComponent(params.name as string);
    const { data: profile, isLoading } = useProfileAnalytics(profileName);

    if (isLoading && !profile) {
        return (
            <PageContainer>
                <div className="space-y-8 animate-pulse">
                    <div className="h-20 bg-white/5 rounded-2xl" />
                    <div className="grid grid-cols-3 gap-6">
                        {[1, 2, 3].map(i => <div key={i} className="h-32 bg-white/5 rounded-2xl" />)}
                    </div>
                    <div className="h-[400px] bg-white/5 rounded-2xl" />
                </div>
            </PageContainer>
        );
    }

    if (!profile) return null;

    return (
        <PageContainer>
            <div className="space-y-8 pb-20">
                <div className="flex flex-col gap-2 mb-8">
                    <TieredBreadcrumbs 
                        currentTier="group" 
                        groupName={profileName} 
                    />
                    <PageHeader 
                        title={`Group Analytics: ${profileName}`}
                        subtitle={`Membership velocity and bandwidth consumption for profile ${profileName}.`}
                        icon={LayoutGrid}
                        breadcrumbs={[
                            { label: "Network", href: "/radius" },
                            { label: "Profiles", href: "/radius/profiles" },
                            { label: profileName }
                        ]}
                        actions={
                            <div className="flex items-center gap-3">
                                <Button 
                                    variant="outline" 
                                    className="border-white/5 bg-surface-subtle/30 h-10 rounded-xl font-bold uppercase tracking-widest text-[10px]"
                                    onClick={() => router.push('/radius/profiles')}
                                >
                                    <ArrowLeft className="w-3.5 h-3.5 mr-2" />
                                    Profiles
                                </Button>
                                <Button 
                                    variant="outline" 
                                    className="border-white/5 bg-surface-subtle/30 h-10 rounded-xl font-bold uppercase tracking-widest text-[10px] text-primary"
                                >
                                    <Settings className="w-3.5 h-3.5 mr-2" />
                                    Policy Config
                                </Button>
                            </div>
                        }
                    />
                </div>

                {/* Charts Row */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-6">
                    <div className="lg:col-span-8">
                        <TrafficTrendChart 
                            title="Group Usage Velocity"
                            groupName={profileName}
                            height={400}
                        />
                    </div>
                    <div className="lg:col-span-4">
                        <ComparisonChart 
                            title="Member Performance" 
                            subtitle="Top consumers within this group"
                        />
                    </div>
                </div>

                {/* Profile Metrics */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <MetricCard 
                        title="Aggregated Users"
                        value={profile.active_users}
                        icon={<Users className="w-5 h-5 text-secondary" />}
                        color="secondary"
                        subValue="Profile Membership"
                        variant="compact"
                    />
                    <MetricCard 
                        title="Group Sessions"
                        value={profile.total_sessions}
                        icon={<Activity className="w-5 h-5 text-success" />}
                        color="success"
                        subValue="Lifecycle Events"
                        variant="compact"
                    />
                    <MetricCard 
                        title="Cumulative Data"
                        value={`${profile.total_bytes > 0 ? (profile.total_bytes / (1024 * 1024)).toFixed(2) : "0"} MiB`}
                        icon={<Zap className="w-5 h-5 text-info" />}
                        color="info"
                        subValue="Network Consumption"
                        variant="compact"
                    />
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* Traffic Trends for this Group */}
                    <div className="lg:col-span-8 space-y-6">
                        <TrafficTrendChart 
                            title={`${profileName} - Collective Traffic Analysis`}
                            height={400}
                        />

                        <Card className="p-8 bg-surface-subtle/20 backdrop-blur-xl border-white/[0.03] relative overflow-hidden group">
                            <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 blur-[100px] rounded-full pointer-events-none group-hover:bg-primary/10 transition-colors duration-700" />
                            
                            <div className="flex items-center gap-4 mb-8">
                                <div className="p-3 bg-primary/10 rounded-2xl border border-primary/20">
                                    <ShieldCheck className="w-6 h-6 text-primary" />
                                </div>
                                <div>
                                    <h3 className="text-xl font-black tracking-tighter uppercase italic">Quota Status</h3>
                                    <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/60">Policy enforcement for this group</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                <div className="space-y-6">
                                    <div className="p-6 rounded-[2rem] bg-black/20 border border-white/5 relative overflow-hidden">
                                        <div className="flex items-center justify-between mb-4">
                                            <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/60">Daily Time Quota</span>
                                            <Badge className="bg-success/10 text-success border-success/20 text-[9px] font-black tracking-widest uppercase">Active</Badge>
                                        </div>
                                        <div className="flex items-baseline gap-2 mb-4">
                                            <p className="text-4xl font-black tracking-tighter">18 <span className="text-sm text-muted-foreground uppercase">Hours</span></p>
                                        </div>
                                        <div className="w-full h-2 bg-white/5 rounded-full overflow-hidden">
                                            <motion.div 
                                                initial={{ width: 0 }}
                                                animate={{ width: "65%" }}
                                                className="h-full bg-primary"
                                                transition={{ duration: 1, ease: "easeOut" }}
                                            />
                                        </div>
                                        <div className="flex justify-between mt-2">
                                            <span className="text-[9px] font-bold text-muted-foreground/40 italic">65% Avg Consumption</span>
                                            <span className="text-[9px] font-bold text-primary/60">Limit: 24h</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-6">
                                    <div className="p-6 rounded-[2rem] bg-black/20 border border-white/5 relative overflow-hidden">
                                        <div className="flex items-center justify-between mb-4">
                                            <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/60">Monthly Data Quota</span>
                                            <Badge className="bg-success/10 text-success border-success/20 text-[9px] font-black tracking-widest uppercase">Active</Badge>
                                        </div>
                                        <div className="flex items-baseline gap-2 mb-4">
                                            <p className="text-4xl font-black tracking-tighter">50 <span className="text-sm text-muted-foreground uppercase">GiB</span></p>
                                        </div>
                                        <div className="w-full h-2 bg-white/5 rounded-full overflow-hidden">
                                            <motion.div 
                                                initial={{ width: 0 }}
                                                animate={{ width: "42%" }}
                                                className="h-full bg-secondary"
                                                transition={{ duration: 1, ease: "easeOut", delay: 0.2 }}
                                            />
                                        </div>
                                        <div className="flex justify-between mt-2">
                                            <span className="text-[9px] font-bold text-muted-foreground/40 italic">42% Avg Consumption</span>
                                            <span className="text-[9px] font-bold text-secondary/60">Limit: 100GiB</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </Card>
                    </div>

                    {/* Side Distribution */}
                    <div className="lg:col-span-4 space-y-6 flex flex-col">
                        <Card className="p-6 bg-surface-subtle/20 backdrop-blur-xl border-white/[0.03] flex-1 flex flex-col relative group overflow-hidden">
                            <div className="absolute -left-10 -top-10 w-40 h-40 bg-secondary/5 blur-[50px] rounded-full pointer-events-none group-hover:bg-secondary/10 transition-colors" />
                            
                            <div className="flex items-center justify-between mb-8 relative z-10">
                                <div className="flex items-center gap-3">
                                    <div className="p-2 bg-secondary/10 rounded-lg">
                                        <PieChart size={18} className="text-secondary" />
                                    </div>
                                    <h3 className="font-black uppercase tracking-widest text-xs text-secondary/80">Membership Analytics</h3>
                                </div>
                                <MoreVertical size={14} className="text-muted-foreground/40" />
                            </div>

                            <div className="space-y-6 relative z-10 flex-1">
                                <div className="flex flex-col items-center justify-center py-10">
                                    <div className="relative w-40 h-40 flex items-center justify-center">
                                        <div className="absolute inset-0 rounded-full border-[10px] border-white/5" />
                                        <div className="absolute inset-0 rounded-full border-[10px] border-secondary border-t-transparent -rotate-45" />
                                        <div className="text-center">
                                            <p className="text-3xl font-black tracking-tighter text-foreground">{profile.active_users}</p>
                                            <p className="text-[10px] font-black uppercase text-muted-foreground/40 tracking-widest">Accounts</p>
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-4">
                                    <div className="p-4 rounded-2xl bg-black/20 border border-white/5 flex items-center justify-between group/row hover:bg-white/5 transition-all">
                                        <div className="flex items-center gap-3">
                                            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center">
                                                <Users size={14} className="text-emerald-500" />
                                            </div>
                                            <div>
                                                <p className="text-[11px] font-black uppercase tracking-widest">Active Now</p>
                                                <p className="text-[9px] font-bold text-muted-foreground/40">Real-time status</p>
                                            </div>
                                        </div>
                                        <div className="text-right font-black tracking-tighter text-emerald-500">
                                            {Math.floor(profile.active_users * 0.2)}
                                        </div>
                                    </div>

                                    <div className="p-4 rounded-2xl bg-black/20 border border-white/5 flex items-center justify-between group/row hover:bg-white/5 transition-all">
                                        <div className="flex items-center gap-3">
                                            <div className="w-8 h-8 rounded-lg bg-amber-500/10 flex items-center justify-center">
                                                <TrendingUp size={14} className="text-amber-500" />
                                            </div>
                                            <div>
                                                <p className="text-[11px] font-black uppercase tracking-widest">Growth Rate</p>
                                                <p className="text-[9px] font-bold text-muted-foreground/40">Last 30 days</p>
                                            </div>
                                        </div>
                                        <div className="text-right font-black tracking-tighter text-amber-500">
                                            +4.2%
                                        </div>
                                    </div>
                                </div>
                            </div>
                            
                            <Button className="mt-8 w-full h-12 rounded-2xl bg-white/5 border border-white/5 hover:bg-white/10 text-[10px] font-black uppercase tracking-[0.2em] transition-all">
                                Download Profile Audit
                            </Button>
                        </Card>

                        <Card className="p-6 bg-info/[0.02] border-info/10 backdrop-blur-xl relative overflow-hidden group">
                             <div className="absolute -right-10 -bottom-10 w-32 h-32 bg-info/5 blur-[40px] rounded-full pointer-events-none group-hover:bg-info/10 transition-colors" />
                            
                            <div className="flex items-center gap-3 mb-6 relative z-10">
                                <FileText size={18} className="text-info" />
                                <h3 className="font-black uppercase tracking-widest text-xs text-info/80">Policy Summary</h3>
                            </div>
                            
                            <div className="space-y-4 relative z-10">
                                <p className="text-[10px] font-bold text-muted-foreground leading-relaxed">
                                    Users in this group are subject to the <span className="text-foreground italic">Standard Campus Access</span> policy. Simultaneous sessions are limited to <span className="text-info font-black">2</span> devices per identity.
                                </p>
                            </div>
                        </Card>
                    </div>
                </div>
            </div>
        </PageContainer>
    );
}
