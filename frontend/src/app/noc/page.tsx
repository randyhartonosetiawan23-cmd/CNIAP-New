/* eslint-disable no-console */
'use client';

/**
 * [NOC] Main Page - Campus NMS vNext
 * 
 * Unified Network Operations Center with:
 * - Multi-source incident aggregation (Zabbix, RADIUS, NetFlow)
 * - AI-powered insights and anomaly detection
 * - Quick actions for operator commands
 * - External system health monitoring
 * - Real-time SLA tracking
 */

import { useState } from 'react';
import { AlertTicker } from '@/components/noc/AlertTicker';
import { AIInsightsPanel } from '@/components/noc/AIInsightsPanel';
import { SLAWidget } from '@/components/noc/SLAWidget';
import { IncidentSummaryWidget } from '@/components/noc/IncidentSummaryWidget';
import { QuickActionsPanel } from '@/components/noc/QuickActionsPanel';
import { ExternalSystemsStatus } from '@/components/noc/ExternalSystemsStatus';
import { HeatmapWidget, generateDemoHeatmapData } from '@/components/ui/HeatmapWidget';
import { AnomalyTrendChart } from '@/components/ui/AnomalyTrendChart';
import { ZabbixGraphWidget } from '@/components/ui/ZabbixGraphWidget';
import { Activity, Shield, Layers, Clock } from 'lucide-react';

export default function NOCPage() {
    const [selectedIncidentId, setSelectedIncidentId] = useState<string | undefined>();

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
                        <p className="text-slate-400 mt-1 flex items-center gap-2">
                            <Layers className="w-4 h-4" />
                            Unified monitoring • Zabbix, Grafana, RADIUS integrated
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
                            current={99.87}
                            target={99.9}
                            trend={0.12}
                            history={[99.8, 99.85, 99.9, 99.88, 99.92, 99.87]}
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
                            title="Service Desk"
                            current={97.8}
                            target={95}
                            trend={0.5}
                            history={[96.5, 97.0, 97.2, 97.5, 97.6, 97.8]}
                        />
                    </div>

                    {/* Row 2: Main Content */}
                    {/* Left Column: Unified Incidents (Primary Focus) */}
                    <div className="col-span-12 lg:col-span-5 h-[500px]">
                        <IncidentSummaryWidget
                            maxIncidents={8}
                            className="h-full"
                            onAcknowledge={async (id) => {
                                console.log('Acknowledge:', id);
                                setSelectedIncidentId(id);
                            }}
                        />
                    </div>

                    {/* Middle Column: AI Insights + Quick Actions */}
                    <div className="col-span-12 lg:col-span-4 flex flex-col gap-4">
                        <AIInsightsPanel maxInsights={3} className="flex-1" />
                        <QuickActionsPanel
                            selectedIncidentId={selectedIncidentId}
                            className="flex-shrink-0"
                        />
                    </div>

                    {/* Right Column: System Status + Charts */}
                    <div className="col-span-12 lg:col-span-3 flex flex-col gap-4">
                        <ExternalSystemsStatus />
                        <AnomalyTrendChart days={7} height={200} className="flex-1" />
                    </div>

                    {/* Row 3: Data Visualization */}
                    <div className="col-span-12 lg:col-span-6">
                        <HeatmapWidget
                            title="Traffic Heatmap (Weekly)"
                            data={generateDemoHeatmapData()}
                            xLabels={['00', '03', '06', '09', '12', '15', '18', '21']}
                            yLabels={['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']}
                            valueLabel="Traffic %"
                            colorScale="blue"
                            height={280}
                        />
                    </div>

                    {/* Row 3: Performance Graphs from Zabbix */}
                    <div className="col-span-12 lg:col-span-6">
                        <div className="grid grid-cols-2 gap-4">
                            <ZabbixGraphWidget
                                title="CPU Usage"
                                itemKey="system.cpu.util"
                                color="#818cf8"
                                height={120}
                            />
                            <ZabbixGraphWidget
                                title="Memory"
                                itemKey="vm.memory.util"
                                color="#34d399"
                                height={120}
                            />
                            <ZabbixGraphWidget
                                title="Disk I/O"
                                itemKey="vfs.dev.read"
                                color="#fbbf24"
                                height={120}
                            />
                            <ZabbixGraphWidget
                                title="Network"
                                itemKey="net.if.in"
                                color="#f472b6"
                                height={120}
                            />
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

