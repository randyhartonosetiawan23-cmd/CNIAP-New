'use client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP - Executive Dashboard
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * C-level executive summary view with:
 * - High-level network health metrics
 * - Security posture overview
 * - Traffic and usage statistics
 * - Alert summaries
 * 
 * @module pages/executive
 * @author CNIAP Team
 */

import React, { useEffect, useState } from 'react';
import { Activity, Shield, Server, Network, AlertTriangle, TrendingUp, TrendingDown, CheckCircle, Loader2 } from 'lucide-react';
import { GlassCard } from '@/components/ui/GlassCard';
import { Progress } from '@/components/ui/progress';
import type { ExecutiveSummary } from '@/services/dashboardApi';
import { dashboardApi } from '@/services/dashboardApi';
import { cn } from '@/lib/utils';

export default function ExecutiveDashboard() {
    const [data, setData] = useState<ExecutiveSummary | null>(null);
    const [loading, setLoading] = useState(true);

    const fetchData = async () => {
        try {
            const res = await dashboardApi.getExecutiveSummary();
            setData(res);
        } catch (e) {
            console.error("Failed to fetch executive summary", e);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
        const interval = setInterval(fetchData, 30000);
        return () => clearInterval(interval);
    }, []);

    if (loading) {
        return (
            <div className="flex h-screen items-center justify-center bg-slate-950">
                <Loader2 className="animate-spin text-blue-500 w-12 h-12" />
                <span className="ml-3 text-slate-400">Loading Executive View...</span>
            </div>
        );
    }

    if (!data) return null;

    return (
        <div className="min-h-screen bg-slate-950 p-8 space-y-8 animate-fade-in text-white font-sans">
            {/* Header */}
            <div className="flex justify-between items-center">
                <div>
                    <h1 className="text-4xl font-extrabold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-purple-400">
                        Executive Overview
                    </h1>
                    <p className="text-slate-400 mt-2 text-sm">
                        Unified C-Level View • Last updated: {new Date(data.generated_at).toLocaleTimeString()}
                    </p>
                </div>
                <div className="flex gap-2">
                    <span className="px-3 py-1 bg-slate-800 rounded-full text-xs text-slate-400 border border-slate-700">
                        Auto-Refresh: 30s
                    </span>
                </div>
            </div>

            {/* Hero: Health Score */}
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
                <GlassCard className="col-span-1 lg:col-span-1 p-6 flex flex-col items-center justify-center text-center bg-gradient-to-br from-blue-900/20 to-slate-900/50 border-blue-500/20">
                    <h3 className="text-gray-400 uppercase text-xs font-bold tracking-widest mb-4">Network Health</h3>
                    <div className="relative w-40 h-40 flex items-center justify-center rounded-full border-8 border-slate-800">
                        {/* Circular Progress Visualization */}
                        <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 100 100">
                            <circle cx="50" cy="50" r="40" stroke="#1e293b" strokeWidth="8" fill="none" />
                            <circle
                                cx="50" cy="50" r="40"
                                stroke={data.health_score > 80 ? "#3b82f6" : data.health_score > 60 ? "#eab308" : "#ef4444"}
                                strokeWidth="8" fill="none"
                                strokeDasharray="251.2"
                                strokeDashoffset={251.2 - (251.2 * data.health_score) / 100}
                                className="transition-all duration-1000 ease-out"
                            />
                        </svg>
                        <div className="flex flex-col items-center">
                            <span className="text-5xl font-black text-white">{data.health_score}</span>
                            <span className={cn("text-lg font-bold",
                                data.health_grade === 'A' ? "text-green-400" :
                                    data.health_grade === 'B' ? "text-blue-400" : "text-yellow-400"
                            )}>Grade {data.health_grade}</span>
                        </div>
                    </div>
                </GlassCard>

                {/* KPI Cards */}
                <div className="col-span-1 lg:col-span-3 grid grid-cols-1 md:grid-cols-3 gap-6">
                    <KpiCard
                        title="Infrastructure"
                        icon={<Server className="w-5 h-5 text-blue-400" />}
                        value={data.infrastructure.total_hosts}
                        sublabel="Total Hosts"
                        trend={`${data.infrastructure.online_hosts} Online`}
                        trendColor="text-green-400"
                    />
                    <KpiCard
                        title="Security Alerts"
                        icon={<Shield className="w-5 h-5 text-red-400" />}
                        value={data.security.critical_alerts}
                        sublabel="Critical Issues"
                        trend={"Compliance " + data.security.compliance_score + "%"}
                        trendColor="text-blue-400"
                    />
                    <KpiCard
                        title="Peak Traffic"
                        icon={<Activity className="w-5 h-5 text-purple-400" />}
                        value={data.traffic.peak_throughput}
                        sublabel="Last 24 Hours"
                        trend={data.traffic.trend === 'up' ? 'Trending Up' : 'Stable'}
                        trendIcon={data.traffic.trend === 'up' ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                        trendColor="text-purple-400"
                    />

                    {/* Secondary Row */}
                    <GlassCard className="p-4 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="p-2 bg-slate-800 rounded-lg"><Network className="w-4 h-4 text-gray-300" /></div>
                            <div>
                                <div className="text-xs text-gray-400 uppercase font-bold">Managed Sites</div>
                                <div className="text-xl font-bold">{data.infrastructure.managed_sites}</div>
                            </div>
                        </div>
                    </GlassCard>
                    <GlassCard className="p-4 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="p-2 bg-slate-800 rounded-lg"><CheckCircle className="w-4 h-4 text-green-400" /></div>
                            <div>
                                <div className="text-xs text-gray-400 uppercase font-bold">Online Rate</div>
                                <div className="text-xl font-bold">
                                    {((data.infrastructure.online_hosts / (data.infrastructure.total_hosts || 1)) * 100).toFixed(1)}%
                                </div>
                            </div>
                        </div>
                    </GlassCard>
                    <GlassCard className="p-4 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="p-2 bg-slate-800 rounded-lg"><AlertTriangle className="w-4 h-4 text-orange-400" /></div>
                            <div>
                                <div className="text-xs text-gray-400 uppercase font-bold">Active Threats</div>
                                <div className="text-xl font-bold">{data.security.active_threats}</div>
                            </div>
                        </div>
                    </GlassCard>
                </div>
            </div>

            {/* Bottom Section: Details */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <GlassCard className="p-6">
                    <h3 className="text-lg font-bold mb-4 flex items-center gap-2">
                        <Shield className="w-5 h-5 text-blue-400" /> Security Compliance
                    </h3>
                    <div className="space-y-4">
                        <div className="flex justify-between text-sm mb-1">
                            <span className="text-gray-400">Identify (Asset Mgmt)</span>
                            <span className="text-white font-mono">100%</span>
                        </div>
                        <Progress value={100} className="h-2 bg-slate-800" />

                        <div className="flex justify-between text-sm mb-1">
                            <span className="text-gray-400">Protect (Access Control)</span>
                            <span className="text-white font-mono">92%</span>
                        </div>
                        <Progress value={92} className="h-2 bg-slate-800" />

                        <div className="flex justify-between text-sm mb-1">
                            <span className="text-gray-400">Detect (AI Anomalies)</span>
                            <span className="text-white font-mono">88%</span>
                        </div>
                        <Progress value={88} className="h-2 bg-slate-800" />
                    </div>
                </GlassCard>

                <GlassCard className="p-6 flex flex-col justify-center items-center text-center">
                    <h3 className="text-lg font-bold mb-2">Automated Report</h3>
                    <p className="text-sm text-gray-400 mb-4">
                        Weekly Health Check PDF scheduled for Monday 08:00 AM.
                    </p>
                    <button className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-md text-sm font-medium transition-colors">
                        Generate Now
                    </button>
                    <p className="text-xs text-slate-500 mt-2">Next Run: Mon, 08:00 AM</p>
                </GlassCard>
            </div>
        </div>
    );
}

interface KpiCardProps {
    title: string;
    icon: React.ReactNode;
    value: string | number;
    sublabel: string;
    trend?: string;
    trendIcon?: React.ReactNode;
    trendColor?: string;
}

function KpiCard({ title, icon, value, sublabel, trend, trendIcon, trendColor }: KpiCardProps) {
    return (
        <GlassCard className="p-5 flex flex-col justify-between h-[140px]">
            <div className="flex justify-between items-start">
                <span className="text-xs text-gray-400 font-bold uppercase tracking-wider">{title}</span>
                <div className="p-2 bg-white/5 rounded-lg border border-white/5">
                    {icon}
                </div>
            </div>
            <div>
                <div className="text-3xl font-bold text-white mb-1">{value}</div>
                <div className="flex items-center gap-2 text-xs">
                    <span className="text-slate-400">{sublabel}</span>
                    {trend && (
                        <div className={cn("flex items-center gap-1 font-medium ml-auto", trendColor)}>
                            {trendIcon}
                            {trend}
                        </div>
                    )}
                </div>
            </div>
        </GlassCard>
    );
}
