"use client";

import { GlassCard } from "@/components/ui/GlassCard";
import { Activity, ArrowDownRight, ArrowUpRight, CheckCircle, Shield, Users, Wifi } from "lucide-react";
import { useRouter } from "next/navigation";
import React from "react";
import { Area, AreaChart, ResponsiveContainer } from "recharts";

// =============================================================================
// TYPES
// =============================================================================

interface TrendData {
    value: number;
    trend: number; // Percentage change
    status: 'up' | 'down' | 'neutral';
    history: number[]; // For sparkline
}

interface KPICardProps {
    title: string;
    value: string | number;
    subValue?: string;
    icon: React.ElementType;
    trend?: TrendData;
    status?: 'healthy' | 'warning' | 'critical' | 'neutral';
    loading?: boolean;
    lastUpdated?: Date | null;
    onClick?: () => void;
}

export interface AlertItem {
    id: number | string;
    title: string;
    description: string;
    severity: 'critical' | 'warning' | 'info';
    time: string;
}

export interface SystemPostureProps {
    networkHealth?: 'healthy' | 'degraded' | 'critical';
    activeSessions?: number;
    sessionsTrend?: { value: string; direction: 'up' | 'down' | 'neutral' };
    aaaSuccessRate?: number;
    nasOnline?: number;
    nasTotal?: number;
    lastUpdated?: Date | null;
}

// =============================================================================
// SUB-COMPONENT: SPARKLINE
// =============================================================================

function Sparkline({ data, color }: { data: number[]; color: string }) {
    const chartData = data.map((val, i) => ({ i, val }));
    return (
        <div className="h-12 w-24">
            <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                    <defs>
                        <linearGradient id={`gradient-${color}`} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor={color} stopOpacity={0.3} />
                            <stop offset="95%" stopColor={color} stopOpacity={0} />
                        </linearGradient>
                    </defs>
                    <Area
                        type="monotone"
                        dataKey="val"
                        stroke={color}
                        fill={`url(#gradient-${color})`}
                        strokeWidth={2}
                        dot={false}
                    />
                </AreaChart>
            </ResponsiveContainer>
        </div>
    );
}

// =============================================================================
// SUB-COMPONENT: KPI CARD
// =============================================================================

function KPICard({ title, value, subValue, icon: Icon, trend, status = 'neutral', loading, lastUpdated, onClick }: KPICardProps) {
    const statusColors = {
        healthy: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
        warning: "text-amber-400 bg-amber-500/10 border-amber-500/20",
        critical: "text-red-400 bg-red-500/10 border-red-500/20",
        neutral: "text-blue-400 bg-blue-500/10 border-blue-500/20",
    };

    const trendColor = trend?.status === 'up' ? 'text-emerald-400' : trend?.status === 'down' ? 'text-red-400' : 'text-gray-400';
    const TrendIcon = trend?.status === 'up' ? ArrowUpRight : trend?.status === 'down' ? ArrowDownRight : Activity;

    return (
        <GlassCard
            className={`p-5 flex flex-col justify-between h-full relative overflow-hidden group ${onClick ? 'cursor-pointer active:scale-[0.98] transition-all' : ''}`}
            hoverEffect
            onClick={onClick}
        >
            {/* Background Icon Decoration */}
            <Icon className="absolute -right-4 -bottom-4 w-24 h-24 opacity-[0.03] group-hover:scale-110 transition-transform duration-500" />

            <div className="flex justify-between items-start mb-4">
                <div className="space-y-1">
                    <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{title}</p>
                    {loading ? (
                        <div className="h-8 w-24 bg-white/10 rounded animate-pulse" />
                    ) : (
                        <h3 className="text-2xl font-bold tracking-tight text-foreground">{value}</h3>
                    )}
                </div>
                <div className={`p-2 rounded-lg border ${statusColors[status]} transition-colors`}>
                    <Icon className="w-5 h-5" />
                </div>
            </div>

            <div className="flex items-end justify-between">
                <div>
                    {loading ? (
                        <div className="h-4 w-16 bg-white/10 rounded animate-pulse mt-1" />
                    ) : (
                        <>
                            {trend && (
                                <div className={`flex items-center gap-1 text-xs font-medium ${trendColor}`}>
                                    <TrendIcon className="w-3 h-3" />
                                    <span>{trend.trend}%</span>
                                    <span className="text-muted-foreground ml-1">vs last hour</span>
                                </div>
                            )}
                            {subValue && (
                                <p className="text-xs text-muted-foreground mt-1">{subValue}</p>
                            )}
                            {lastUpdated && (
                                <p className="text-[10px] text-muted-foreground/40 mt-1">
                                    Updated {lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </p>
                            )}
                        </>
                    )}
                </div>
                {trend?.history && !loading && (
                    <Sparkline
                        data={trend.history}
                        color={status === 'critical' ? '#EF4444' : status === 'warning' ? '#F59E0B' : '#10B981'}
                    />
                )}
            </div>
        </GlassCard>
    );
}

// =============================================================================
// SUB-COMPONENT: ATTENTION PANEL
// =============================================================================

export function AttentionPanel({ items }: { items: AlertItem[] }) {
    // Mock items if none provided
    const alerts = items.length > 0 ? items : [
        { id: 1, title: 'NAS-03 Unreachable', description: 'Device not responding to SNMP checks', severity: 'critical', time: '2m ago' },
        { id: 2, title: 'High Auth Failure Rate', description: 'Building B Access Point reporting 15% failures', severity: 'warning', time: '15m ago' },
        { id: 3, title: 'License Expiry Warning', description: 'Zabbix license expires in 14 days', severity: 'info', time: '1h ago' },
    ] as AlertItem[];

    return (
        <GlassCard className="p-0 overflow-hidden flex flex-col h-full">
            <div className="p-4 border-b border-white/5 flex justify-between items-center bg-white/5">
                <div className="flex items-center gap-2">
                    <div className="p-1.5 rounded-lg bg-orange-500/10 text-orange-400">
                        <Activity className="w-4 h-4" />
                    </div>
                    <h3 className="font-semibold text-foreground">Attention Required</h3>
                </div>
                <span className="text-xs font-medium px-2 py-1 rounded-full bg-white/5 text-muted-foreground">
                    {alerts.length} Issues
                </span>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-2">
                {alerts.map((alert) => (
                    <div
                        key={alert.id}
                        className="p-3 rounded-xl bg-white/5 border border-white/5 hover:border-white/10 transition-all group cursor-pointer flex gap-3"
                    >
                        <div className={`w-1 shrink-0 rounded-full ${alert.severity === 'critical' ? 'bg-red-500' : alert.severity === 'warning' ? 'bg-amber-500' : 'bg-blue-500'}`} />

                        <div className="flex-1 min-w-0">
                            <div className="flex justify-between items-start mb-0.5">
                                <h4 className="text-sm font-medium text-foreground truncate pr-2 group-hover:text-primary transition-colors">
                                    {alert.title}
                                </h4>
                                <span className="text-[10px] text-muted-foreground whitespace-nowrap bg-black/20 px-1.5 py-0.5 rounded">
                                    {alert.time}
                                </span>
                            </div>
                            <p className="text-xs text-muted-foreground line-clamp-1">
                                {alert.description}
                            </p>
                        </div>
                    </div>
                ))}
            </div>
        </GlassCard>
    );
}

// =============================================================================
// MAIN COMPONENT: SYSTEM POSTURE
// =============================================================================

export default function SystemPosture({
    networkHealth = "healthy",
    activeSessions = 0,
    sessionsTrend,
    aaaSuccessRate = 0,
    nasOnline = 0,
    nasTotal = 0,
    lastUpdated
}: SystemPostureProps) {
    const router = useRouter();

    return (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            <KPICard
                title="System Health"
                value={networkHealth === "healthy" ? "Healthy" : "Degraded"}
                subValue={`${nasOnline}/${nasTotal} NAS Online`}
                icon={CheckCircle}
                status={networkHealth === "healthy" ? "healthy" : "warning"}
                lastUpdated={lastUpdated}
                trend={{
                    value: 0,
                    trend: 0,
                    status: 'neutral',
                    history: [1, 1, 1, 1, 1, 1, 1]
                }}
                onClick={() => router.push('/health')}
            />
            <KPICard
                title="Active Sessions"
                value={activeSessions.toLocaleString()}
                subValue="Current concurrent users"
                icon={Users}
                status="neutral"
                lastUpdated={lastUpdated}
                trend={{
                    value: activeSessions,
                    trend: parseFloat(sessionsTrend?.value || '0'),
                    status: sessionsTrend?.direction === 'up' ? 'up' : 'down',
                    history: [Math.max(0, activeSessions - 50), Math.max(0, activeSessions - 20), activeSessions]
                }}
                onClick={() => router.push('/sessions')}
            />
            <KPICard
                title="Auth Success Rate"
                value={`${aaaSuccessRate}%`}
                subValue="Last 1 hour"
                icon={Shield}
                status={aaaSuccessRate > 98 ? "healthy" : "warning"}
                lastUpdated={lastUpdated}
                trend={{ value: aaaSuccessRate, trend: 0, status: 'neutral', history: [99, 99.5, 99.2, 99.8, 99.9] }}
                onClick={() => router.push('/radius/logs')}
            />
            <KPICard
                title="Traffic Ingest"
                value="2.4 Gbps"
                subValue="Aggregated Throughput"
                icon={Wifi}
                status="neutral"
                lastUpdated={lastUpdated}
                trend={{ value: 2.4, trend: 5.4, status: 'up', history: [1.8, 2.0, 2.1, 2.3, 2.4, 2.4] }}
                onClick={() => router.push('/analytics/traffic')}
            />
        </div>
    );
}
