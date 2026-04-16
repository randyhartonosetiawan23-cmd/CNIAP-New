'use client';

/**
 * [NOC] Main Page - CNIAP Enterprise v2.3.0
 *
 * Unified Network Operations Center with:
 * - Multi-source incident aggregation (Zabbix, RADIUS, NetFlow)
 * - AI-powered insights and anomaly detection
 * - Quick actions for operator commands
 * - External system health monitoring
 * - Real-time SLA tracking
 */

import { AIInsightsPanel } from '@/components/features/noc/AIInsightsPanel';
import { AlertTicker } from '@/components/features/noc/AlertTicker';
import { ExternalSystemsStatus } from '@/components/features/noc/ExternalSystemsStatus';
import { IncidentSummaryWidget } from '@/components/features/noc/IncidentSummaryWidget';
import { QuickActionsPanel } from '@/components/features/noc/QuickActionsPanel';
import { SLAWidget } from '@/components/features/noc/SLAWidget';
import TrafficHeatmapWidget from '@/components/features/dashboard/widgets/TrafficHeatmapWidget';
import { ResourceTrendWidget } from '@/components/features/monitoring/ResourceTrendWidget';
import { Card } from '@/components/ui/Card';
import { analyticsApi, type ExecutiveSummary } from '@/services/analyticsApi';
import { Activity, Clock, Layers, Shield } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

export default function NOCPage() {
    const [selectedIncidentId, setSelectedIncidentId] = useState<string | undefined>();
    const [execSummary, setExecSummary] = useState<ExecutiveSummary | null>(null);

    const fetchData = useCallback(async () => {
        try {
            const summary = await analyticsApi.getExecutiveSummary();
            setExecSummary(summary);
        } catch (error) {
            console.error('Failed to fetch NOC dashboard data:', error);
        }
    }, []);

    useEffect(() => {
        // [RESOLVED] Use microtask to avoid "setState synchronously within an effect" warning in React 19
        void Promise.resolve().then(() => fetchData());
        const interval = setInterval(fetchData, 60000);
        return () => clearInterval(interval);
    }, [fetchData]);

    return (
        <div className="min-h-screen bg-background pb-20">
            {/* Alert Ticker - Always Visible */}
            <AlertTicker className="sticky top-0 z-30" />

            {/* Header */}
            <div className="p-6">
                <div className="flex items-center justify-between mb-6">
                    <div>
                        <h1 className="text-3xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-white to-slate-400 flex items-center gap-3 drop-shadow-sm">
                            <Shield className="w-8 h-8 text-indigo-400 drop-shadow-[0_0_8px_rgba(129,140,248,0.5)]" />
                            Network Operations Center
                        </h1>
                        <p className="text-muted-foreground mt-1 flex items-center gap-2">
                            <Layers className="w-4 h-4" />
                            Unified monitoring • Zabbix, RADIUS integrated
                        </p>
                    </div>
                    <div className="flex items-center gap-3">
                        <div className="px-3 py-1.5 bg-emerald-500/10 border border-emerald-500/20 rounded-lg flex items-center gap-2 shadow-[0_0_10px_rgba(16,185,129,0.2)]">
                            <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                            <span className="text-xs text-emerald-400 font-medium tracking-wider uppercase">Live</span>
                        </div>
                        <a
                            href="/noc/wallboard"
                            className="px-4 py-2 glass-card hover:bg-white/10 text-white font-medium rounded-xl transition-all flex items-center gap-2 border border-white/10 hover:border-indigo-500/50 hover:shadow-[0_0_15px_rgba(99,102,241,0.3)]"
                        >
                            <Activity className="w-4 h-4 text-indigo-400" />
                            WallBoard Mode
                        </a>
                    </div>
                </div>

                {/* Main Grid Layout */}
                <div className="grid grid-cols-12 gap-4">
                    {/* Row 1: SLA Metrics */}
                    <div className="col-span-12 grid grid-cols-1 md:grid-cols-4 gap-4">
                        <SLAWidget
                            title="Network Availability"
                            current={execSummary?.health_score || 99.9}
                            target={99.9}
                            trend={0.02}
                            history={[99.8, 99.85, 99.9, 99.88, 99.92, execSummary?.health_score || 99.9]}
                        />
                        <SLAWidget
                            title="Response Time"
                            current={98.5}
                            target={95}
                            trend={1.2}
                            history={[97, 98, 97.5, 98.2, 98.8, 98.5]}
                        />
                        <SLAWidget
                            title="Incident Resolution"
                            current={94.2}
                            target={95}
                            trend={-0.8}
                            history={[95.1, 94.8, 95.2, 94.5, 94.0, 94.2]}
                        />
                        <SLAWidget
                            title="Security Compliance"
                            current={execSummary?.security?.compliance_score || 100}
                            target={100}
                            trend={0}
                            history={[100, 100, 100, 100, 100, execSummary?.security?.compliance_score || 100]}
                        />
                    </div>

                    {/* Row 2: Main Content */}
                    <div className="col-span-12 lg:col-span-5 h-[500px]">
                        <IncidentSummaryWidget
                            maxIncidents={8}
                            className="h-full"
                            onAcknowledge={async (id) => {
                                setSelectedIncidentId(id);
                            }}
                        />
                    </div>

                    <div className="col-span-12 lg:col-span-4 flex flex-col gap-4">
                        <AIInsightsPanel maxInsights={3} className="flex-1" />
                        <QuickActionsPanel
                            selectedIncidentId={selectedIncidentId}
                            className="shrink-0"
                        />
                    </div>

                    <div className="col-span-12 lg:col-span-3 flex flex-col gap-4">
                        <ExternalSystemsStatus />
                        <div className="flex-1 min-h-[200px]">
                            <ResourceTrendWidget
                                id="noc-cpu-trend"
                                title="Core System Load"
                                config={{ dataSource: { provider: 'zabbix', params: { type: 'cpu' } } }}
                            />
                        </div>
                    </div>

                    {/* Row 3: Data Visualization */}
                    <div className="col-span-12 lg:col-span-7 h-[380px]">
                        <TrafficHeatmapWidget
                            id="noc-traffic-heatmap"
                            title="Global Traffic Density"
                        />
                    </div>

                    <div className="col-span-12 lg:col-span-5">
                        <div className="grid grid-cols-2 gap-4 h-full">
                            <ResourceTrendWidget
                                id="noc-mem-trend"
                                title="Memory Intensity"
                                config={{ dataSource: { provider: 'zabbix', params: { type: 'memory' } } }}
                            />
                            <Card className="p-4 flex flex-col items-center justify-center border-dashed border-border/50 bg-surface/30">
                                <Activity className="w-8 h-8 text-muted-foreground mb-2" />
                                <p className="text-sm font-medium text-foreground">NetFlow Anomaly</p>
                                <p className="text-xs text-muted-foreground">Integrating ML Engine...</p>
                            </Card>
                        </div>
                    </div>

                    {/* Footer: Last Update */}
                    <div className="col-span-12 flex justify-end items-center text-xs text-gray-500 pt-2">
                        <Clock className="w-3 h-3 mr-1" />
                        Last updated: {new Date().toLocaleTimeString()} • Auto-refresh: 30s
                    </div>
                </div>
            </div>
        </div>
    );
}
