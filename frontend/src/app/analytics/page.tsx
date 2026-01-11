/* eslint-disable no-console */
'use client';

/**
 * [ENTERPRISE] Analytics Dashboard - Campus NMS (CNIAP)
 *
 * Comprehensive analytics with all ECharts visualizations:
 * - User distribution (Sunburst)
 * - Top bandwidth (Bar Race)
 * - Activity patterns (Calendar Heatmap)
 * - Event timeline
 * - Network topology (Graph)
 * - System metrics (Gauges)
 */

import { useState, Suspense, lazy } from 'react';
import { GlassCard } from '@/components/ui/GlassCard';
import type { WidgetConfig } from '@/components/widgets/WidgetSelector';
import { WidgetSelector } from '@/components/widgets/WidgetSelector';
import {
    BarChart3,
    Plus,
    TrendingUp,
    Users,
    Wifi,
    Server,
    Zap,
} from 'lucide-react';
import { TopWebsitesWidget } from '@/components/widgets/TopWebsitesWidget';
import { AnomalyAlertWidget } from '@/components/widgets/AnomalyAlertWidget';
import { TrendForecastWidget } from '@/components/widgets/TrendForecastWidget';
import { SystemAutomationWidget } from '@/components/widgets/SystemAutomationWidget';

// Lazy Load Heavy Chart Components
const SunburstChart = lazy(() => import('@/components/charts').then(mod => ({ default: mod.SunburstChart })));
const BarRaceChart = lazy(() => import('@/components/charts').then(mod => ({ default: mod.BarRaceChart })));
const CalendarHeatmap = lazy(() => import('@/components/charts').then(mod => ({ default: mod.CalendarHeatmap })));
const TimelineChart = lazy(() => import('@/components/charts').then(mod => ({ default: mod.TimelineChart })));
const NetworkGraph = lazy(() => import('@/components/charts').then(mod => ({ default: mod.NetworkGraph })));
const LiquidFillChart = lazy(() => import('@/components/charts/LiquidFillChart').then(mod => ({ default: mod.LiquidFillChart })));
import {
    generateDemoSunburstData,
    generateDemoBarRaceData,
    generateDemoCalendarData,
    generateDemoTimelineEvents,
    generateDemoNetworkData,
    DonutChart,
    HorizontalBarChart,
} from '@/components/charts';

// Demo Data
const PROTOCOL_DATA = [
    { name: 'HTTPS', value: 45230 },
    { name: 'HTTP', value: 12450 },
    { name: 'DNS', value: 8920 },
    { name: 'SSH', value: 3210 },
    { name: 'SMTP', value: 2100 },
    { name: 'Other', value: 5890 },
];

const TOP_DESTINATIONS = [
    { name: 'google.com', value: 28500 },
    { name: 'youtube.com', value: 22100 },
    { name: 'microsoft.com', value: 18700 },
    { name: 'facebook.com', value: 15200 },
    { name: 'cloudflare.com', value: 12800 },
    { name: 'amazon.com', value: 9400 },
    { name: 'apple.com', value: 7600 },
    { name: 'github.com', value: 5200 },
];

import { WidgetSkeleton } from '@/components/ui/skeleton';

export default function AnalyticsPage() {
    const [isWidgetSelectorOpen, setIsWidgetSelectorOpen] = useState(false);

    // Demo data
    const sunburstData = generateDemoSunburstData();
    const barRaceData = generateDemoBarRaceData();
    const calendarData = generateDemoCalendarData();
    const timelineEvents = generateDemoTimelineEvents();
    const networkData = generateDemoNetworkData();

    const handleWidgetSelect = (widget: WidgetConfig) => {
        console.log('Selected widget:', widget);
        // In production, this would add the widget to the dashboard
    };

    return (
        <div className="min-h-screen bg-background pb-20">
            <div className="p-6">
                {/* Header */}
                <div className="flex items-center justify-between mb-8">
                    <div>
                        <h1 className="text-3xl font-bold flex items-center gap-3">
                            <BarChart3 className="w-8 h-8 text-indigo-400" />
                            <span className="text-gradient-primary">Analytics Dashboard</span>
                        </h1>
                        <p className="text-gray-400 mt-1">
                            CNIAP – Campus Network Intelligence & Automation Platform
                        </p>
                    </div>
                    <button
                        onClick={() => setIsWidgetSelectorOpen(true)}
                        className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 rounded-xl text-white font-medium transition-colors"
                    >
                        <Plus className="w-4 h-4" />
                        Add Widget
                    </button>
                </div>

                {/* Quick Stats Row */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                    <GlassCard className="p-4">
                        <div className="flex items-center gap-3">
                            <div className="p-3 rounded-xl bg-indigo-500/20">
                                <Users className="w-5 h-5 text-indigo-400" />
                            </div>
                            <div>
                                <p className="text-2xl font-bold text-white">3,847</p>
                                <p className="text-sm text-gray-400">Active Users</p>
                            </div>
                        </div>
                    </GlassCard>
                    <GlassCard className="p-4">
                        <div className="flex items-center gap-3">
                            <div className="p-3 rounded-xl bg-cyan-500/20">
                                <Wifi className="w-5 h-5 text-cyan-400" />
                            </div>
                            <div>
                                <p className="text-2xl font-bold text-white">156</p>
                                <p className="text-sm text-gray-400">Access Points</p>
                            </div>
                        </div>
                    </GlassCard>
                    <GlassCard className="p-4">
                        <div className="flex items-center gap-3">
                            <div className="p-3 rounded-xl bg-emerald-500/20">
                                <Server className="w-5 h-5 text-emerald-400" />
                            </div>
                            <div>
                                <p className="text-2xl font-bold text-white">24</p>
                                <p className="text-sm text-gray-400">Servers</p>
                            </div>
                        </div>
                    </GlassCard>
                    <GlassCard className="p-4">
                        <div className="flex items-center gap-3">
                            <div className="p-3 rounded-xl bg-amber-500/20">
                                <TrendingUp className="w-5 h-5 text-amber-400" />
                            </div>
                            <div>
                                <p className="text-2xl font-bold text-white">99.8%</p>
                                <p className="text-sm text-gray-400">Uptime</p>
                            </div>
                        </div>
                    </GlassCard>
                </div>

                {/* Main Grid */}
                <div className="grid grid-cols-12 gap-6">
                    {/* Security & Automation Row (New) */}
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
                            data={PROTOCOL_DATA}
                            title="Protocol Distribution"
                            height={300}
                        />
                    </div>

                    {/* Top Destinations - Horizontal Bar */}
                    <div className="col-span-12 lg:col-span-4">
                        <HorizontalBarChart
                            data={TOP_DESTINATIONS}
                            title="Top Destinations"
                            height={300}
                            unit=" MB"
                        />
                    </div>

                    {/* User Distribution - Sunburst */}
                    <div className="col-span-12 lg:col-span-4">
                        <Suspense fallback={<WidgetSkeleton />}>
                            <SunburstChart
                                data={sunburstData}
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
                                data={barRaceData}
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
                                year={2025}
                                height={180}
                            />
                        </Suspense>
                    </div>

                    {/* System Metrics - Liquid Fill */}
                    <div className="col-span-12 lg:col-span-3">
                        <GlassCard className="p-6">
                            <div className="flex items-center gap-2 mb-6">
                                <Zap className="w-5 h-5 text-amber-400" />
                                <h3 className="text-lg font-bold text-white">System Metrics</h3>
                            </div>
                            <div className="flex flex-wrap justify-center gap-6">
                                <Suspense fallback={<div className="h-32 w-32 rounded-full bg-white/5 animate-pulse" />}>
                                    <LiquidFillChart value={72} title="CPU" size="sm" color="indigo" />
                                </Suspense>
                                <Suspense fallback={<div className="h-32 w-32 rounded-full bg-white/5 animate-pulse" />}>
                                    <LiquidFillChart value={58} title="Memory" size="sm" color="cyan" />
                                </Suspense>
                                <Suspense fallback={<div className="h-32 w-32 rounded-full bg-white/5 animate-pulse" />}>
                                    <LiquidFillChart value={45} title="Storage" size="sm" color="emerald" />
                                </Suspense>
                            </div>
                        </GlassCard>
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
                <div className="mt-10 pt-6 border-t border-white/5 text-center">
                    <p className="text-sm text-gray-500">
                        <span className="font-bold text-indigo-400">CNIAP</span>
                        {' '}– Campus Network Intelligence & Automation Platform
                    </p>
                    <p className="text-xs text-gray-600 mt-1">
                        Powered by Apache ECharts • Enterprise Dashboard
                    </p>
                </div>
            </div>

            {/* Widget Selector Modal */}
            <WidgetSelector
                isOpen={isWidgetSelectorOpen}
                onClose={() => setIsWidgetSelectorOpen(false)}
                onSelect={handleWidgetSelect}
            />
        </div>
    );
}
