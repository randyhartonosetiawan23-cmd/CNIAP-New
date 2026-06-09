// [2026-05-18] engineer@sistem.id
// CHANGE  : Overhauled ProfileDetailPage to use Carbon icons, unified 4px (rounded) corners, high-density metric plates, and premium NOC color palettes.
// REASON  : Satisfy user directive to align detail views with latest NAS page telemetry plates and eliminate low-density legacy rounded-2xl styles.
// IMPACT  : RADIUS Profiles detail analytics page layout, icons, and visual density.
// REF     : none

"use client";

import React from "react";
import { useParams, useRouter } from "@/lib/next-compat";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { 
    Activity, 
    Workspace as LayoutGrid, 
    UserMultiple as Users, 
    Flash as Zap, 
    UserAccess as ShieldCheck, 
    ChartPie as PieChart, 
    Settings, 
    OverflowMenuVertical as MoreVertical, 
    Catalog as FileText, 
    ChartLine as TrendingUp, 
    ChevronLeft
} from "@carbon/icons-react";
import { motion } from "framer-motion";
import { useProfileAnalytics } from "@/hooks/useRadiusData";
import { MetricCard } from "@/components/ui/MetricCard";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { TieredBreadcrumbs } from "@/components/features/monitoring/TieredBreadcrumbs";
import { ComparisonChart } from "@/components/widgets/analytics/ComparisonChart";
import { TrafficTrendChart } from "@/components/widgets/analytics/TrafficTrendChart";

export default function ProfileDetailPage() {
    const params = useParams();
    const router = useRouter();
    const profileName = decodeURIComponent(params.name as string);
    const { data: profile, isLoading } = useProfileAnalytics(profileName);

    if (isLoading && !profile) {
        return (
            <PageContainer>
                <div className="space-y-6 animate-pulse">
                    <div className="h-16 bg-zinc-900/30 border border-zinc-800/40 rounded" />
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {[1, 2, 3].map(i => <div key={i} className="h-24 bg-zinc-900/30 border border-zinc-800/40 rounded" />)}
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                        <div className="lg:col-span-8 h-[360px] bg-zinc-900/30 border border-zinc-800/40 rounded" />
                        <div className="lg:col-span-4 h-[360px] bg-zinc-900/30 border border-zinc-800/40 rounded" />
                    </div>
                </div>
            </PageContainer>
        );
    }

    if (!profile) return null;

    return (
        <PageContainer>
            <div className="space-y-6 pb-16">
                {/* Navigation and Breadcrumbs */}
                <div className="flex flex-col gap-2">
                    <TieredBreadcrumbs 
                        currentTier="group" 
                        groupName={profileName} 
                    />
                    <PageHeader 
                        title={`Group Policy: ${profileName}`}
                        subtitle={`Membership flow and cumulative bandwidth metrics for profile ${profileName}.`}
                        icon={LayoutGrid as any}
                        breadcrumbs={[
                            { label: "Network", href: "/radius" },
                            { label: "Profiles", href: "/radius/profiles" },
                            { label: profileName }
                        ]}
                        actions={
                            <div className="flex items-center gap-2">
                                <Button 
                                    variant="outline" 
                                    className="border-zinc-800/80 bg-zinc-900/20 h-9 rounded font-bold uppercase tracking-widest text-[9px] hover:bg-zinc-800 hover:text-zinc-100 transition-colors"
                                    onClick={() => router.push('/radius/profiles')}
                                >
                                    <ChevronLeft size={14} className="mr-1.5 text-zinc-400" />
                                    Back to Profiles
                                </Button>
                                <Button 
                                    variant="outline" 
                                    className="border-zinc-800/80 bg-zinc-900/20 h-9 rounded font-bold uppercase tracking-widest text-[9px] text-sky-400 hover:bg-zinc-800 hover:text-sky-300 transition-colors"
                                >
                                    <Settings size={14} className="mr-1.5 text-sky-500" />
                                    Policy Config
                                </Button>
                            </div>
                        }
                    />
                </div>

                {/* NOC Compact Metrics Row */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="bg-[#0b0b0d] border border-zinc-900 p-4 rounded flex items-center justify-between group hover:border-zinc-800/80 transition-colors">
                        <div className="flex flex-col gap-1">
                            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Aggregated Users</span>
                            <span className="text-2xl font-black font-mono text-zinc-100 tracking-tight">{profile.active_users}</span>
                            <span className="text-[9px] font-medium text-zinc-500 uppercase tracking-wide">Current Policy Members</span>
                        </div>
                        <div className="w-10 h-10 bg-zinc-900/40 border border-zinc-800/60 rounded flex items-center justify-center text-zinc-400 group-hover:text-sky-400 transition-colors">
                            <Users size={20} />
                        </div>
                    </div>

                    <div className="bg-[#0b0b0d] border border-zinc-900 p-4 rounded flex items-center justify-between group hover:border-zinc-800/80 transition-colors">
                        <div className="flex flex-col gap-1">
                            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Group Sessions</span>
                            <span className="text-2xl font-black font-mono text-emerald-400 tracking-tight">{profile.total_sessions}</span>
                            <span className="text-[9px] font-medium text-zinc-500 uppercase tracking-wide">Lifecycle Session Events</span>
                        </div>
                        <div className="w-10 h-10 bg-zinc-900/40 border border-zinc-800/60 rounded flex items-center justify-center text-zinc-400 group-hover:text-emerald-400 transition-colors">
                            <Activity size={20} />
                        </div>
                    </div>

                    <div className="bg-[#0b0b0d] border border-zinc-900 p-4 rounded flex items-center justify-between group hover:border-zinc-800/80 transition-colors">
                        <div className="flex flex-col gap-1">
                            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Cumulative Data</span>
                            <span className="text-2xl font-black font-mono text-amber-500 tracking-tight">
                                {profile.total_bytes > 0 ? (profile.total_bytes / (1024 * 1024)).toFixed(2) : "0"}{" "}
                                <span className="text-xs text-zinc-400 font-bold uppercase tracking-wider">MiB</span>
                            </span>
                            <span className="text-[9px] font-medium text-zinc-500 uppercase tracking-wide">Network Transmission Volume</span>
                        </div>
                        <div className="w-10 h-10 bg-zinc-900/40 border border-zinc-800/60 rounded flex items-center justify-center text-zinc-400 group-hover:text-amber-400 transition-colors">
                            <Zap size={20} />
                        </div>
                    </div>
                </div>

                {/* Primary Chart and Analytics Grids */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* Left Column: Charts and Quotas */}
                    <div className="lg:col-span-8 space-y-6">
                        {/* Core Trend Chart */}
                        <div className="bg-[#0b0b0d] border border-zinc-900 p-5 rounded">
                            <TrafficTrendChart 
                                title="Group Traffic Consumption"
                                groupName={profileName}
                                height={320}
                            />
                        </div>

                        {/* Quota Enforcement Status */}
                        <Card className="p-6 bg-zinc-950/20 border-zinc-900 relative overflow-hidden group rounded">
                            <div className="absolute top-0 right-0 w-64 h-64 bg-sky-500/5 blur-[100px] rounded-full pointer-events-none group-hover:bg-sky-500/10 transition-colors duration-700" />
                            
                            <div className="flex items-center gap-3.5 mb-6">
                                <div className="p-2.5 bg-zinc-900 border border-zinc-800/80 text-sky-400 rounded">
                                    <ShieldCheck size={20} />
                                </div>
                                <div className="flex flex-col">
                                    <h3 className="text-xs font-bold uppercase tracking-widest text-zinc-200">Quota status</h3>
                                    <p className="text-[9px] font-medium uppercase tracking-wider text-zinc-500">Group Policy Threshold Limits</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                {/* Daily time quota progress */}
                                <div className="p-4 rounded bg-zinc-900/10 border border-zinc-900/80 relative overflow-hidden">
                                    <div className="flex items-center justify-between mb-3">
                                        <span className="text-[9px] font-bold uppercase tracking-wider text-zinc-400">Daily Time Quota</span>
                                        <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20 text-[9px] font-bold tracking-widest uppercase rounded-[2px] px-2 py-0.5">Active</Badge>
                                    </div>
                                    <div className="flex items-baseline gap-1.5 mb-3">
                                        <p className="text-3xl font-black font-mono tracking-tight text-zinc-100">18</p>
                                        <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Hours Used</span>
                                    </div>
                                    <div className="w-full h-1.5 bg-zinc-900 rounded overflow-hidden">
                                        <motion.div 
                                            initial={{ width: 0 }}
                                            animate={{ width: "65%" }}
                                            className="h-full bg-sky-400"
                                            transition={{ duration: 1, ease: "easeOut" }}
                                        />
                                    </div>
                                    <div className="flex justify-between mt-2">
                                        <span className="text-[9px] font-bold text-zinc-500 uppercase tracking-wide">65% Avg Consumption</span>
                                        <span className="text-[9px] font-bold text-sky-400 uppercase tracking-wide">Limit: 24h</span>
                                    </div>
                                </div>

                                {/* Monthly Data Quota progress */}
                                <div className="p-4 rounded bg-zinc-900/10 border border-zinc-900/80 relative overflow-hidden">
                                    <div className="flex items-center justify-between mb-3">
                                        <span className="text-[9px] font-bold uppercase tracking-wider text-zinc-400">Monthly Data Quota</span>
                                        <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20 text-[9px] font-bold tracking-widest uppercase rounded-[2px] px-2 py-0.5">Active</Badge>
                                    </div>
                                    <div className="flex items-baseline gap-1.5 mb-3">
                                        <p className="text-3xl font-black font-mono tracking-tight text-zinc-100">50</p>
                                        <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">GiB Transmitted</span>
                                    </div>
                                    <div className="w-full h-1.5 bg-zinc-900 rounded overflow-hidden">
                                        <motion.div 
                                            initial={{ width: 0 }}
                                            animate={{ width: "42%" }}
                                            className="h-full bg-amber-500"
                                            transition={{ duration: 1, ease: "easeOut", delay: 0.2 }}
                                        />
                                    </div>
                                    <div className="flex justify-between mt-2">
                                        <span className="text-[9px] font-bold text-zinc-500 uppercase tracking-wide">42% Avg Consumption</span>
                                        <span className="text-[9px] font-bold text-amber-500 uppercase tracking-wide">Limit: 100GiB</span>
                                    </div>
                                </div>
                            </div>
                        </Card>
                    </div>

                    {/* Right Column: Member performance & distributions */}
                    <div className="lg:col-span-4 space-y-6 flex flex-col">
                        {/* Member Performance Widget */}
                        <div className="bg-[#0b0b0d] border border-zinc-900 p-5 rounded">
                            <ComparisonChart 
                                title="Member Performance" 
                                subtitle="Top consumers within this group"
                            />
                        </div>

                        {/* Group distribution/details card */}
                        <Card className="p-5 bg-zinc-950/20 border-zinc-900 flex-1 flex flex-col relative group overflow-hidden rounded">
                            <div className="absolute -left-10 -top-10 w-40 h-40 bg-zinc-800/10 blur-[50px] rounded-full pointer-events-none group-hover:bg-zinc-800/20 transition-colors" />
                            
                            <div className="flex items-center justify-between mb-6 relative z-10">
                                <div className="flex items-center gap-2.5">
                                    <div className="p-2 bg-zinc-900 border border-zinc-800/80 rounded text-sky-400">
                                        <PieChart size={16} />
                                    </div>
                                    <h3 className="font-bold uppercase tracking-widest text-[10px] text-zinc-300">Membership Analytics</h3>
                                </div>
                                <MoreVertical size={14} className="text-zinc-600 hover:text-zinc-400 cursor-pointer" />
                            </div>

                            <div className="space-y-6 relative z-10 flex-1 flex flex-col justify-between">
                                <div className="flex flex-col items-center justify-center py-6">
                                    <div className="relative w-36 h-36 flex items-center justify-center">
                                        {/* Pure SVG Minimalist NOC Donut Chart */}
                                        <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                                            <circle cx="50" cy="50" r="40" fill="transparent" stroke="#18181b" strokeWidth="8" />
                                            <circle cx="50" cy="50" r="40" fill="transparent" stroke="#0ea5e9" strokeWidth="8" strokeDasharray="251.2" strokeDashoffset={251.2 * 0.45} />
                                        </svg>
                                        <div className="absolute text-center flex flex-col">
                                            <span className="text-2xl font-black font-mono text-zinc-100 tracking-tight">{profile.active_users}</span>
                                            <span className="text-[8px] font-bold text-zinc-500 uppercase tracking-widest">Accounts</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-3">
                                    <div className="p-3 rounded bg-zinc-900/20 border border-zinc-900 flex items-center justify-between hover:bg-zinc-900/40 transition-colors">
                                        <div className="flex items-center gap-2.5">
                                            <div className="w-6.5 h-6.5 rounded-[2px] bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                                                <Users size={12} />
                                            </div>
                                            <div className="flex flex-col">
                                                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-300">Active Now</span>
                                                <span className="text-[8px] font-medium text-zinc-500 uppercase tracking-wider">Connected Session State</span>
                                            </div>
                                        </div>
                                        <span className="text-sm font-black font-mono text-emerald-400">
                                            {Math.floor(profile.active_users * 0.2)}
                                        </span>
                                    </div>

                                    <div className="p-3 rounded bg-zinc-900/20 border border-zinc-900 flex items-center justify-between hover:bg-zinc-900/40 transition-colors">
                                        <div className="flex items-center gap-2.5">
                                            <div className="w-6.5 h-6.5 rounded-[2px] bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500">
                                                <TrendingUp size={12} />
                                            </div>
                                            <div className="flex flex-col">
                                                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-300">Growth Rate</span>
                                                <span className="text-[8px] font-medium text-zinc-500 uppercase tracking-wider">Membership Velocity</span>
                                            </div>
                                        </div>
                                        <span className="text-sm font-black font-mono text-amber-500">
                                            +4.2%
                                        </span>
                                    </div>
                                </div>
                            </div>
                            
                            <Button className="mt-6 w-full h-10 rounded bg-zinc-900 border border-zinc-800 text-[9px] font-bold uppercase tracking-widest text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 transition-all select-none">
                                Download Profile Audit
                            </Button>
                        </Card>

                        {/* NOC Policy summary text */}
                        <Card className="p-4 bg-zinc-950/20 border-zinc-900 relative overflow-hidden group rounded">
                            <div className="absolute -right-10 -bottom-10 w-32 h-32 bg-sky-500/5 blur-[40px] rounded-full pointer-events-none" />
                            
                            <div className="flex items-center gap-2 mb-3 relative z-10">
                                <FileText size={16} className="text-sky-400" />
                                <h3 className="font-bold uppercase tracking-widest text-[9px] text-zinc-300">Policy Summary</h3>
                            </div>
                            
                            <div className="relative z-10">
                                <p className="text-[10px] font-medium text-zinc-400 leading-relaxed uppercase tracking-wider">
                                    Users in this group are subject to the <span className="text-zinc-200 font-bold">Standard Campus Access</span> policy. Simultaneous sessions are limited to <span className="text-sky-400 font-bold">2</span> devices per identity.
                                </p>
                            </div>
                        </Card>
                    </div>
                </div>
            </div>
        </PageContainer>
    );
}
