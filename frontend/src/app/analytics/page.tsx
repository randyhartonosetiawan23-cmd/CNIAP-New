
'use client';

/**
 * [ENTERPRISE] Analytics Dashboard - CNIAP Enterprise (CNIAP)
 *
 * Comprehensive analytics with real-time data from backend APIs:
 * - User distribution (Sunburst) - from /analytics/top-talkers
 * - Top bandwidth (Bar Race) - from /analytics/bandwidth-by-user
 * - Activity patterns (Calendar Heatmap) - from /analytics/daily
 * - Event timeline - from /audit/logs
 * - Network topology (Graph) - from /topology/visual
 * - System metrics (Gauges) - from monitoring endpoints
 */

import {
    DonutChart,
    HorizontalBarChart,
} from '@/components/features/charts';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { AnomalyAlertWidget } from '@/components/features/widgets/AnomalyAlertWidget';
import { DailySummaryWidget } from '@/components/features/widgets/DailySummaryWidget';
import { HourlyBandwidthChart } from '@/components/features/widgets/HourlyBandwidthChart';
import { SystemAutomationWidget } from '@/components/features/widgets/SystemAutomationWidget';
import { TopTalkersWidget } from '@/components/features/widgets/TopTalkersWidget';
import { TopWebsitesWidget } from '@/components/features/widgets/TopWebsitesWidget';
import { TrendForecastWidget } from '@/components/features/widgets/TrendForecastWidget';
import type { WidgetConfig } from '@/components/features/widgets/WidgetSelector';
import { WidgetSelector } from '@/components/features/widgets/WidgetSelector';
import { apiFetch } from '@/lib/api-client';
import {
    BarChart3,
    Loader2,
    Plus,
    Server,
    TrendingUp,
    Users,
    Wifi,
    Zap,
} from 'lucide-react';
import { Suspense, lazy, useCallback, useEffect, useState } from 'react';

// Lazy Load Heavy Chart Components
const SunburstChart = lazy(() => import('@/components/features/charts').then(mod => ({ default: mod.SunburstChart })));
const BarRaceChart = lazy(() => import('@/components/features/charts').then(mod => ({ default: mod.BarRaceChart })));
const CalendarHeatmap = lazy(() => import('@/components/features/charts').then(mod => ({ default: mod.CalendarHeatmap })));
const TimelineChart = lazy(() => import('@/components/features/charts').then(mod => ({ default: mod.TimelineChart })));
const NetworkGraph = lazy(() => import('@/components/features/charts').then(mod => ({ default: mod.NetworkGraph })));
const LiquidFillChart = lazy(() => import('@/components/features/charts/LiquidFillChart').then(mod => ({ default: mod.LiquidFillChart })));

import { WidgetSkeleton } from '@/components/ui/Skeleton';

// Types for API responses
interface ProtocolStats {
    name: string;
    value: number;
}

interface DestinationStats {
    name: string;
    value: number;
}

interface DashboardStats {
    active_users: number;
    total_aps: number;
    total_servers: number;
    uptime_percent: number;
}

export default function AnalyticsPage() {
    const [isWidgetSelectorOpen, setIsWidgetSelectorOpen] = useState(false);
    const [loading, setLoading] = useState(true);

    // Real data states
    const [dashboardStats, setDashboardStats] = useState<DashboardStats>({
        active_users: 0,
        total_aps: 0,
        total_servers: 0,
        uptime_percent: 0,
    });
    const [protocolData, setProtocolData] = useState<ProtocolStats[]>([]);
    const [topDestinations, setTopDestinations] = useState<DestinationStats[]>([]);
    // Type definitions matching chart component interfaces
    interface SunburstNode {
        name: string;
        value?: number;
        children?: SunburstNode[];
    }
    interface CalendarDataPoint {
        date: string;
        value: number;
    }
    interface TimelineEvent {
        time: string;
        title: string;
        type: 'info' | 'warning' | 'error' | 'success';
        description?: string;
    }

    const [sunburstData, setSunburstData] = useState<SunburstNode[]>([]);
    const [barRaceData, setBarRaceData] = useState<{ name: string; value: number }[]>([]);
    const [calendarData, setCalendarData] = useState<CalendarDataPoint[]>([]);
    const [timelineEvents, setTimelineEvents] = useState<TimelineEvent[]>([]);
    const [networkData, setNetworkData] = useState<{ nodes: { id: string; name: string }[]; links: { source: string; target: string }[] }>({ nodes: [], links: [] });
    const [systemMetrics, setSystemMetrics] = useState({ cpu: 0, memory: 0, storage: 0 });

    const fetchAnalyticsData = useCallback(async () => {
        try {
            setLoading(true);

            // Fetch all data in parallel
            const [
                statsRes,
                protocolRes,
                destRes,
                talkersRes,
                dailyRes,
                auditRes,
                topoRes,
            ] = await Promise.allSettled([
                apiFetch<DashboardStats>('/analytics/dashboard/stats'),
                apiFetch<{ protocols: ProtocolStats[] }>('/analytics/protocols'),
                apiFetch<{ destinations: DestinationStats[] }>('/analytics/destinations'),
                apiFetch<{ talkers: { username: string; total_bytes: number }[] }>('/analytics/top-talkers?limit=10'),
                apiFetch<{ period_start: string; total_bytes: number }[]>('/analytics/daily?days=365'),
                apiFetch<{ logs: { created_at: string; action: string; details: string; level: string }[] }>('/audit/logs?limit=20'),
                apiFetch<{ nodes: { id: string; label: string }[]; edges: { source: string; target: string }[] }>('/topology/visual/enhanced'),
            ]);

            // Process dashboard stats
            if (statsRes.status === 'fulfilled' && statsRes.value) {
                setDashboardStats(statsRes.value);
            } else {
                // Fallback: fetch from sessions endpoint
                try {
                    const sessions = await apiFetch<{ active_sessions: number }>('/radius/sessions/count');
                    setDashboardStats(prev => ({ ...prev, active_users: sessions.active_sessions || 0 }));
                } catch { /* ignore */ }
            }

            // Process protocol distribution
            if (protocolRes.status === 'fulfilled' && protocolRes.value?.protocols) {
                setProtocolData(protocolRes.value.protocols);
            }

            // Process top destinations
            if (destRes.status === 'fulfilled' && destRes.value?.destinations) {
                setTopDestinations(destRes.value.destinations);
            }

            // Process top talkers for sunburst and bar race
            if (talkersRes.status === 'fulfilled' && talkersRes.value?.talkers) {
                const talkers = talkersRes.value.talkers;
                // Sunburst: group by first letter for hierarchy
                const grouped = talkers.reduce((acc, t) => {
                    const group = t.username.charAt(0).toUpperCase();
                    if (!acc[group]) acc[group] = [];
                    acc[group].push({ name: t.username, value: t.total_bytes });
                    return acc;
                }, {} as Record<string, SunburstNode[]>);

                setSunburstData(Object.entries(grouped).map(([key, children]): SunburstNode => ({
                    name: `Group ${key}`,
                    children,
                })));

                setBarRaceData(talkers.slice(0, 8).map(t => ({
                    name: t.username,
                    value: Math.round(t.total_bytes / (1024 * 1024)), // Convert to MB
                })));
            }

            // Process daily data for calendar heatmap
            if (dailyRes.status === 'fulfilled' && dailyRes.value) {
                setCalendarData(dailyRes.value.map(d => ({
                    date: d.period_start.split('T')[0],
                    value: Math.round(d.total_bytes / (1024 * 1024 * 1024)), // GB
                })));
            }

            // Process audit logs for timeline
            if (auditRes.status === 'fulfilled' && auditRes.value?.logs) {
                const mapLogLevel = (level: string): 'info' | 'warning' | 'error' | 'success' => {
                    if (level === 'error' || level === 'critical') return 'error';
                    if (level === 'warning') return 'warning';
                    if (level === 'success') return 'success';
                    return 'info';
                };
                setTimelineEvents(auditRes.value.logs.map(log => ({
                    time: log.created_at,
                    title: log.action,
                    description: log.details || '',
                    type: mapLogLevel(log.level),
                })));
            }

            // Process topology for network graph
            if (topoRes.status === 'fulfilled' && topoRes.value) {
                const topo = topoRes.value;
                setNetworkData({
                    nodes: (topo.nodes || []).map(n => ({ id: n.id, name: n.label || n.id })),
                    links: (topo.edges || []).map(e => ({ source: e.source, target: e.target })),
                });
            }

            // Fetch system metrics from monitoring
            try {
                const metrics = await apiFetch<{ cpu: number; memory: number; disk: number }>('/monitoring/system/metrics');
                if (metrics) {
                    setSystemMetrics({
                        cpu: metrics.cpu || 0,
                        memory: metrics.memory || 0,
                        storage: metrics.disk || 0,
                    });
                }
            } catch { /* ignore */ }

        } catch (err) {
            console.error('Failed to fetch analytics data:', err);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const initialTimer = setTimeout(() => {
            void fetchAnalyticsData();
        }, 0);
        const interval = setInterval(() => {
            void fetchAnalyticsData();
        }, 60000); // Refresh every minute
        return () => {
            clearTimeout(initialTimer);
            clearInterval(interval);
        };
    }, [fetchAnalyticsData]);

    const handleWidgetSelect = (widget: WidgetConfig) => {
        // Widget selection handler - will add widget to dashboard in production
        void widget; // Acknowledge unused param until dashboard customization is implemented
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-background flex items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <Loader2 className="w-8 h-8 text-indigo-400 animate-spin" />
                    <p className="text-gray-400">Loading analytics data...</p>
                </div>
            </div>
        );
    }

    return (
        <PageContainer>
            <PageHeader
                title="Analytics Dashboard"
                subtitle="Campus Network Intelligence & Automation Platform"
                icon={BarChart3}
                breadcrumbs={[{ label: 'Analytics' }]}
                actions={
                    <Button onClick={() => setIsWidgetSelectorOpen(true)}>
                        <Plus className="w-4 h-4 mr-2" />
                        Add Widget
                    </Button>
                }
            />

            {/* Quick Stats Row - Real Data */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                <Card className="p-4">
                    <div className="flex items-center gap-3">
                        <div className="p-3 rounded-xl bg-[rgba(79,70,229,0.2)]">
                            <Users className="w-5 h-5 text-indigo-400" />
                        </div>
                        <div>
                            <p className="text-2xl font-bold text-white">{dashboardStats.active_users.toLocaleString()}</p>
                            <p className="text-sm text-gray-400">Active Users</p>
                        </div>
                    </div>
                </Card>
                <Card className="p-4">
                    <div className="flex items-center gap-3">
                        <div className="p-3 rounded-xl bg-[rgba(6,182,212,0.2)]">
                            <Wifi className="w-5 h-5 text-cyan-400" />
                        </div>
                        <div>
                            <p className="text-2xl font-bold text-white">{dashboardStats.total_aps || '--'}</p>
                            <p className="text-sm text-gray-400">Access Points</p>
                        </div>
                    </div>
                </Card>
                <Card className="p-4">
                    <div className="flex items-center gap-3">
                        <div className="p-3 rounded-xl bg-[rgba(16,185,129,0.2)]">
                            <Server className="w-5 h-5 text-emerald-400" />
                        </div>
                        <div>
                            <p className="text-2xl font-bold text-white">{dashboardStats.total_servers || '--'}</p>
                            <p className="text-sm text-gray-400">Servers</p>
                        </div>
                    </div>
                </Card>
                <Card className="p-4">
                    <div className="flex items-center gap-3">
                        <div className="p-3 rounded-xl bg-amber-500/20">
                            <TrendingUp className="w-5 h-5 text-amber-400" />
                        </div>
                        <div>
                            <p className="text-2xl font-bold text-white">{dashboardStats.uptime_percent ? `${dashboardStats.uptime_percent}%` : '--'}</p>
                            <p className="text-sm text-gray-400">Uptime</p>
                        </div>
                    </div>
                </Card>
            </div>

            {/* Main Grid */}
            <div className="grid grid-cols-12 gap-6">
                {/* Real-Time Analytics Row */}
                <div className="col-span-12 lg:col-span-8">
                    <HourlyBandwidthChart hours={24} />
                </div>
                <div className="col-span-12 lg:col-span-4">
                    <DailySummaryWidget />
                </div>

                <div className="col-span-12 lg:col-span-6">
                    <TopTalkersWidget hours={24} maxItems={10} />
                </div>

                {/* Security & Automation Row */}
                <div className="col-span-12 lg:col-span-6">
                    <AnomalyAlertWidget />
                </div>
                <div className="col-span-12 md:col-span-6 lg:col-span-3">
                    <TrendForecastWidget />
                </div>
                <div className="col-span-12 md:col-span-6 lg:col-span-3">
                    <SystemAutomationWidget />
                </div>

                {/* Top Websites Row */}
                <div className="col-span-12 lg:col-span-4">
                    <TopWebsitesWidget title="Top Domains" />
                </div>

                {/* Protocol Distribution - Donut */}
                <div className="col-span-12 lg:col-span-4">
                    <DonutChart
                        data={protocolData.length > 0 ? protocolData : [{ name: 'No Data', value: 1 }]}
                        title="Protocol Distribution"
                        height={300}
                    />
                </div>

                {/* Top Destinations - Horizontal Bar */}
                <div className="col-span-12 lg:col-span-4">
                    <HorizontalBarChart
                        data={topDestinations.length > 0 ? topDestinations : [{ name: 'No Data', value: 0 }]}
                        title="Top Destinations"
                        height={300}
                        unit=" MB"
                    />
                </div>

                {/* User Distribution - Sunburst */}
                <div className="col-span-12 lg:col-span-4">
                    <Suspense fallback={<WidgetSkeleton />}>
                        <SunburstChart
                            data={sunburstData.length > 0 ? sunburstData : [{ name: 'No Data', value: 1 }]}
                            title="User Distribution"
                            height={400}
                            centerLabel="Users"
                        />
                    </Suspense>
                </div>

                {/* Top Bandwidth - Bar Race */}
                <div className="col-span-12 lg:col-span-4">
                    <Suspense fallback={<WidgetSkeleton />}>
                        <BarRaceChart
                            data={barRaceData.length > 0 ? barRaceData : [{ name: 'No Data', value: 0 }]}
                            title="Bandwidth Race"
                            height={400}
                            unit=" MB/s"
                            autoPlay={true}
                        />
                    </Suspense>
                </div>

                {/* Activity Calendar */}
                <div className="col-span-12">
                    <Suspense fallback={<WidgetSkeleton />}>
                        <CalendarHeatmap
                            data={calendarData}
                            title="Network Activity Heatmap"
                            year={new Date().getFullYear()}
                            height={180}
                        />
                    </Suspense>
                </div>

                {/* System Metrics - Liquid Fill */}
                <div className="col-span-12 lg:col-span-3">
                    <Card className="p-6">
                        <div className="flex items-center gap-2 mb-6">
                            <Zap className="w-5 h-5 text-amber-400" />
                            <h3 className="text-lg font-bold text-white">System Metrics</h3>
                        </div>
                        <div className="flex flex-wrap justify-center gap-6">
                            <Suspense fallback={<div className="h-32 w-32 rounded-full bg-[rgba(255,255,255,0.05)] animate-pulse" />}>
                                <LiquidFillChart value={systemMetrics.cpu} title="CPU" size="sm" color="indigo" />
                            </Suspense>
                            <Suspense fallback={<div className="h-32 w-32 rounded-full bg-[rgba(255,255,255,0.05)] animate-pulse" />}>
                                <LiquidFillChart value={systemMetrics.memory} title="Memory" size="sm" color="cyan" />
                            </Suspense>
                            <Suspense fallback={<div className="h-32 w-32 rounded-full bg-[rgba(255,255,255,0.05)] animate-pulse" />}>
                                <LiquidFillChart value={systemMetrics.storage} title="Storage" size="sm" color="emerald" />
                            </Suspense>
                        </div>
                    </Card>
                </div>

                {/* Network Graph */}
                <div className="col-span-12 lg:col-span-5">
                    <Suspense fallback={<WidgetSkeleton />}>
                        <NetworkGraph
                            nodes={networkData.nodes}
                            links={networkData.links}
                            title="Network Topology"
                            height={350}
                            layout="force"
                        />
                    </Suspense>
                </div>

                {/* Event Timeline */}
                <div className="col-span-12 lg:col-span-4">
                    <Suspense fallback={<WidgetSkeleton />}>
                        <TimelineChart
                            events={timelineEvents}
                            title="Recent Events"
                            height={350}
                        />
                    </Suspense>
                </div>
            </div>

            {/* Footer Branding */}
            <div className="mt-10 pt-6 border-t border-[rgba(255,255,255,0.05)] text-center">
                <p className="text-sm text-gray-500">
                    <span className="font-bold text-indigo-400">CNIAP</span>
                    {' '}- Campus Network Intelligence & Automation Platform
                </p>
                <p className="text-xs text-gray-600 mt-1">
                    Powered by Apache ECharts • Enterprise Dashboard
                </p>
            </div>

            {/* Widget Selector Modal */}
            <WidgetSelector
                isOpen={isWidgetSelectorOpen}
                onClose={() => setIsWidgetSelectorOpen(false)}
                onSelect={handleWidgetSelect}
            />
        </PageContainer>
    );
}
