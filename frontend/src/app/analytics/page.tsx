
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
    CalendarHeatmap,
} from '@/components/features/charts';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { AnomalyAlertWidget } from '@/components/features/widgets/AnomalyAlertWidget';
import { AnalyticsReportWidget } from '@/components/features/widgets/AnalyticsReportWidget';
import { HourlyBandwidthChart } from '@/components/features/widgets/HourlyBandwidthChart';
import { SystemAutomationWidget } from '@/components/features/widgets/SystemAutomationWidget';
import { TopTalkersWidget } from '@/components/features/widgets/TopTalkersWidget';
import { TopWebsitesWidget } from '@/components/features/widgets/TopWebsitesWidget';
import { TrendForecastWidget } from '@/components/features/widgets/TrendForecastWidget';
import { WidgetSelector } from '@/components/features/widgets/WidgetSelector';
import { apiFetch } from '@/lib/api-client';
import { DateRangePicker, type DateRange } from '@/components/ui/DateRangePicker';
import { startOfDay, subDays } from 'date-fns';
import {
    BarChart3,
    Plus,
    Server,
    TrendingUp,
    Users,
    Wifi,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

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
    const [dateRange, setDateRange] = useState<DateRange>({
        from: startOfDay(subDays(new Date(), 7)),
        to: new Date()
    });

    // Real data states
    const [dashboardStats, setDashboardStats] = useState<DashboardStats>({
        active_users: 0,
        total_aps: 0,
        total_servers: 0,
        uptime_percent: 0,
    });
    const [protocolData, setProtocolData] = useState<ProtocolStats[]>([]);
    const [topDestinations, setTopDestinations] = useState<DestinationStats[]>([]);
    interface CalendarDataPoint {
        date: string;
        value: number;
    }
    const [calendarData, setCalendarData] = useState<CalendarDataPoint[]>([]);

    const fetchAnalyticsData = useCallback(async () => {
        try {
            const start = dateRange.from.toISOString();
            const end = dateRange.to.toISOString();

            const [statsRes, protocolRes, destRes, dailyRes] = await Promise.allSettled([
                apiFetch<DashboardStats>('/analytics/dashboard/stats'),
                apiFetch<{ protocols: ProtocolStats[] }>(`/analytics/protocols?start_time=${start}&end_time=${end}`),
                apiFetch<{ destinations: DestinationStats[] }>(`/analytics/destinations?start_time=${start}&end_time=${end}`),
                apiFetch<{ period_start: string; total_bytes: number }[]>(`/analytics/daily?days=365`),
            ]);

            // Process dashboard stats
            if (statsRes.status === 'fulfilled' && statsRes.value) {
                setDashboardStats(statsRes.value);
            }

            // Process protocol distribution
            if (protocolRes.status === 'fulfilled' && protocolRes.value?.protocols) {
                setProtocolData(protocolRes.value.protocols);
            }

            // Process top destinations
            if (destRes.status === 'fulfilled' && destRes.value?.destinations) {
                setTopDestinations(destRes.value.destinations);
            }

            // Process daily data for calendar heatmap
            if (dailyRes.status === 'fulfilled' && dailyRes.value) {
                setCalendarData(dailyRes.value.map(d => ({
                    date: d.period_start.split('T')[0],
                    value: Math.round(d.total_bytes / (1024 * 1024 * 1024)), // GB
                })));
            }

        } catch (err) {
            console.error('Failed to fetch analytics data:', err);
        }
    }, [dateRange]);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            void fetchAnalyticsData();
        }, 0);

        return () => window.clearTimeout(timer);
    }, [fetchAnalyticsData]);

    return (
        <PageContainer>
            <PageHeader
                title="Network Analytics"
                subtitle="High-Performance Infrastructure Analysis & Reporting Engine"
                icon={BarChart3}
                breadcrumbs={[{ label: 'Analytics' }]}
                actions={
                    <div className="flex items-center gap-3">
                        <DateRangePicker 
                            value={dateRange} 
                            onChange={setDateRange} 
                        />
                        <Button onClick={() => setIsWidgetSelectorOpen(true)}>
                            <Plus className="w-4 h-4 mr-2" />
                            Add Widget
                        </Button>
                    </div>
                }
            />

            {/* Quick Stats Row */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                <Card className="p-4 border-border bg-surface-1/50 rounded-none">
                    <div className="flex items-center gap-3">
                        <div className="p-3 rounded-none bg-info/10 border border-info/20">
                            <Users className="w-5 h-5 text-info" />
                        </div>
                        <div>
                            <p className="text-2xl font-black text-foreground tracking-tighter">{dashboardStats.active_users.toLocaleString()}</p>
                            <p className="text-[10px] font-bold text-foreground-muted uppercase tracking-widest">Active Users</p>
                        </div>
                    </div>
                </Card>
                <Card className="p-4 border-border bg-surface-1/50 rounded-none">
                    <div className="flex items-center gap-3">
                        <div className="p-3 rounded-none bg-cyan-500/10 border border-cyan-500/20">
                            <Wifi className="w-5 h-5 text-cyan-400" />
                        </div>
                        <div>
                            <p className="text-2xl font-black text-foreground tracking-tighter">{dashboardStats.total_aps || '--'}</p>
                            <p className="text-[10px] font-bold text-foreground-muted uppercase tracking-widest">Nodes Active</p>
                        </div>
                    </div>
                </Card>
                <Card className="p-4 border-border bg-surface-1/50 rounded-none">
                    <div className="flex items-center gap-3">
                        <div className="p-3 rounded-none bg-success/10 border border-success/20">
                            <Server className="w-5 h-5 text-success" />
                        </div>
                        <div>
                            <p className="text-2xl font-black text-foreground tracking-tighter">{dashboardStats.total_servers || '--'}</p>
                            <p className="text-[10px] font-bold text-foreground-muted uppercase tracking-widest">Infrastructure</p>
                        </div>
                    </div>
                </Card>
                <Card className="p-4 border-border bg-surface-1/50 rounded-none">
                    <div className="flex items-center gap-3">
                        <div className="p-3 rounded-none bg-warning/10 border border-warning/20">
                            <TrendingUp className="w-5 h-5 text-warning" />
                        </div>
                        <div>
                            <p className="text-2xl font-black text-foreground tracking-tighter">{dashboardStats.uptime_percent ? `${dashboardStats.uptime_percent}%` : '--'}</p>
                            <p className="text-[10px] font-bold text-foreground-muted uppercase tracking-widest">Service SLA</p>
                        </div>
                    </div>
                </Card>
            </div>

            {/* Main Grid */}
            <div className="grid grid-cols-12 gap-6">
                {/* Traffic Trend & Analysis Summary */}
                <div className="col-span-12 lg:col-span-8">
                    <HourlyBandwidthChart 
                        hours={24} 
                        start_time={dateRange.from.toISOString()} 
                        end_time={dateRange.to.toISOString()} 
                    />
                </div>
                <div className="col-span-12 lg:col-span-4">
                    <AnalyticsReportWidget dateRange={dateRange} />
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

                {/* Additional Insights */}
                <div className="col-span-12 lg:col-span-4">
                    <TopWebsitesWidget title="Top Domains" />
                </div>

                <div className="col-span-12 lg:col-span-4">
                    <DonutChart
                        data={protocolData.length > 0 ? protocolData : [{ name: 'No Data', value: 1 }]}
                        title="Protocol Distribution"
                        height={300}
                    />
                </div>

                <div className="col-span-12 lg:col-span-4">
                    <HorizontalBarChart
                        data={topDestinations.length > 0 ? topDestinations : [{ name: 'No Data', value: 0 }]}
                        title="Top Destinations"
                        height={300}
                        unit=" MB"
                    />
                </div>

                {/* Activity Calendar Heatmap */}
                <div className="col-span-12">
                    <CalendarHeatmap
                        data={calendarData}
                        title="Annual Network Activity Index"
                        year={new Date().getFullYear()}
                        height={180}
                    />
                </div>
            </div>

            {/* Footer Branding */}
            <div className="mt-10 pt-6 border-t border-border/50 text-center">
                <p className="text-[10px] font-black uppercase tracking-[0.3em] text-foreground-muted">
                    CNIAP <span className="text-border-strong">•</span> ENTERPRISE ANALYSIS ENGINE <span className="text-border-strong">•</span> VER 0.9.0
                </p>
            </div>

            {/* Widget Selector Modal */}
            <WidgetSelector
                isOpen={isWidgetSelectorOpen}
                onClose={() => setIsWidgetSelectorOpen(false)}
                onSelect={() => {}}
            />
        </PageContainer>
    );
}
