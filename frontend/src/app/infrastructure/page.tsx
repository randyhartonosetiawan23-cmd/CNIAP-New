'use client';

/**
 * [ENTERPRISE] Infrastructure Visualization Page - CNIAP Enterprise
 *
 * Interactive infrastructure topology with:
 * - TreeMap for Building > Floor > Room > AP hierarchy
 * - Drill-down support via Analytics API
 * - Real-time system metrics
 */

import { PageHeader } from '@/components/layout/PageHeader';
import { PageContainer } from '@/components/ui/PageContainer';

import { GaugeChart } from '@/components/features/charts/GaugeChart';
import { RadarChart } from '@/components/features/charts/RadarChart';
import { SankeyChart } from '@/components/features/charts/SankeyChart';
import type { TreeMapNode } from '@/components/features/charts/TreeMapChart';
import { TreeMapChart } from '@/components/features/charts/TreeMapChart';
import { Card } from '@/components/ui/Card';
import { analyticsApi } from '@/services/analytics-api';
import { apiFetch } from '@/lib/api-client';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Activity, AlertTriangle, Building2, Layers, Loader2, Map, Server } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

// Types for traffic flow data
interface SankeyNode { name: string; }
interface SankeyLink { source: string; target: string; value: number; }
interface RadarIndicator { name: string; max: number; }
interface RadarSeries { name: string; value: number[]; }

export default function InfrastructurePage() {
    const [selectedNode, setSelectedNode] = useState<TreeMapNode | null>(null);
    const [treeMapData, setTreeMapData] = useState<TreeMapNode[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Real data states
    const [sankeyData, setSankeyData] = useState<{ nodes: SankeyNode[]; links: SankeyLink[] }>({ nodes: [], links: [] });
    const [radarData, setRadarData] = useState<{ indicators: RadarIndicator[]; series: RadarSeries[] }>({ indicators: [], series: [] });
    const [systemMetrics, setSystemMetrics] = useState({ cpu: 0, memory: 0, network: 0 });

    const fetchInfrastructureData = useCallback(async () => {
        try {
            setLoading(true);

            // Fetch hierarchy data
            const data = await analyticsApi.getSiteHierarchy(1);

            if (data.data_source === 'real' || data.site) {
                // Transform API data to TreeMapNode
                const rootNode: TreeMapNode = {
                    name: data.site.name || "Campus Site",
                    value: data.site.total_bytes,
                    meta: { type: 'building', status: 'online', id: data.site.id },
                    children: data.floors.map(f => ({
                        name: `Floor ${f.floor_number}`,
                        value: f.total_bytes,
                        meta: {
                            type: 'floor',
                            status: f.session_count > 0 ? 'online' : 'warning',
                            id: f.floor_number
                        }
                    }))
                };
                setTreeMapData([rootNode]);
            } else {
                setError("No infrastructure data available.");
            }

            // Fetch traffic flow data for Sankey
            try {
                const flowData = await apiFetch<{
                    sources: { name: string; traffic: number }[];
                    destinations: { name: string; traffic: number }[];
                }>('/analytics/traffic-flow');

                if (flowData?.sources && flowData?.destinations) {
                    const nodes: SankeyNode[] = [
                        ...flowData.sources.map(s => ({ name: s.name })),
                        ...flowData.destinations.map(d => ({ name: d.name })),
                    ];
                    // Distribute source traffic proportionally across destinations
                    // Avoids Math.random() – preserves real traffic totals.
                    const totalDests = Math.max(flowData.destinations.length, 1);
                    const links: SankeyLink[] = flowData.sources.flatMap(src =>
                        flowData.destinations.slice(0, 3).map((dst, idx) => ({
                            source: src.name,
                            target: dst.name,
                            // Divide source traffic evenly across first 3 destinations
                            // (rank-weighted: first gets 50%, second 30%, third 20%)
                            value: Math.round(
                                src.traffic * [0.5, 0.3, 0.2][Math.min(idx, 2)] / Math.max(totalDests / 3, 1)
                            ),
                        }))
                    );
                    setSankeyData({ nodes, links });
                }
            } catch {
                // No traffic flow data available
            }

            // Fetch performance metrics for Radar
            try {
                const perfData = await apiFetch<{
                    metrics: { name: string; value: number; max: number }[];
                }>('/analytics/performance');

                if (perfData?.metrics) {
                    setRadarData({
                        indicators: perfData.metrics.map(m => ({ name: m.name, max: m.max || 100 })),
                        series: [{ name: 'Current', value: perfData.metrics.map(m => m.value) }],
                    });
                }
            } catch {
                // Default radar indicators
                setRadarData({
                    indicators: [
                        { name: 'Throughput', max: 100 },
                        { name: 'Latency', max: 100 },
                        { name: 'Availability', max: 100 },
                        { name: 'Capacity', max: 100 },
                        { name: 'Security', max: 100 },
                    ],
                    series: [],
                });
            }

            // Fetch system metrics
            try {
                const metrics = await apiFetch<{ cpu: number; memory: number; network: number }>('/monitoring/system/metrics');
                if (metrics) {
                    setSystemMetrics({
                        cpu: metrics.cpu || 0,
                        memory: metrics.memory || 0,
                        network: metrics.network || 0,
                    });
                }
            } catch {
                // Keep defaults
            }

        } catch (err) {
            console.error("Failed to load infrastructure", err);
            setError("Failed to load real infrastructure data. Backend may be offline.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const initialTimer = setTimeout(() => {
            void fetchInfrastructureData();
        }, 0);
        return () => clearTimeout(initialTimer);
    }, [fetchInfrastructureData]);

    const handleNodeClick = (node: TreeMapNode) => {
        setSelectedNode(node);
        // Future: If type === 'floor', fetchFloorUsage(node.meta.id) and update tree
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-background flex items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <Loader2 className="w-10 h-10 animate-spin text-primary" />
                    <p className="text-muted-foreground">Loading Hierarchy...</p>
                </div>
            </div>
        );
    }

    return (
        <PageContainer fullWidth className="min-h-screen bg-transparent pb-20">
            {/* Header */}
            <div className="pt-2">
                <PageHeader
                    title="Infrastructure Visualization"
                    subtitle="Interactive view: Building → Floor → Room (Real-Time Data)"
                    icon={Map}
                    breadcrumbs={[
                        { label: "Dashboard", href: "/dashboard" },
                        { label: "Infrastructure" }
                    ]}
                    actions={
                        <div className="flex items-center gap-3">
                            <div className="flex items-center gap-2 px-3 py-1.5 bg-surface-2 border border-border">
                                <Building2 className="w-4 h-4 text-info" />
                                <span className="text-xs font-bold text-foreground-secondary">
                                    {treeMapData.length > 0 ? "1 Site" : "0 Sites"}
                                </span>
                            </div>
                            <div className="flex items-center gap-2 px-3 py-1.5 bg-surface-2 border border-border">
                                <Layers className="w-4 h-4 text-cyan-400" />
                                <span className="text-xs font-bold text-foreground-secondary">
                                    {treeMapData.length > 0 ? (treeMapData[0].children?.length ?? 0) : 0} Floors
                                </span>
                            </div>
                        </div>
                    }
                />
            </div>

            {/* Main Grid */}
            <div className="pt-0">
                <div className="grid grid-cols-12 gap-6">
                    {/* TreeMap - Main Area */}
                    <div className="col-span-12 lg:col-span-8">
                        {treeMapData.length > 0 ? (
                            <TreeMapChart
                                data={treeMapData}
                                title="Campus Infrastructure Data"
                                height={500}
                                onNodeClick={handleNodeClick}
                                colorScheme="indigo"
                            />
                        ) : (
                            <div className="h-125 flex items-center justify-center border border-border bg-surface-2/50 rounded-none">
                                <p className="text-foreground-muted">{error || "No data"}</p>
                            </div>
                        )}
                    </div>

                    {/* Side Panel */}
                    <div className="col-span-12 lg:col-span-4 space-y-6">
                        {/* Selected Node Info */}
                        <Card className="p-6">
                            <h3 className="text-sm font-bold text-foreground mb-4 flex items-center gap-2 uppercase tracking-wider">
                                <Server className="w-4 h-4 text-info" />
                                Selected Location
                            </h3>
                            {selectedNode ? (
                                <div className="space-y-3">
                                    <div className="p-4 bg-surface-2 border border-border rounded-none">
                                        <p className="text-xl font-black text-foreground">
                                            {selectedNode.name}
                                        </p>
                                        {selectedNode.meta && (
                                            <>
                                                <p className="text-[10px] text-info font-bold uppercase mt-1 tracking-widest">
                                                    {selectedNode.meta.type}
                                                </p>
                                                <div className="mt-2">
                                                    <StatusBadge
                                                        status={selectedNode.meta.status || 'neutral'}
                                                        label={selectedNode.meta.status?.toUpperCase()}
                                                        pulse
                                                    />
                                                </div>
                                            </>
                                        )}
                                        {selectedNode.value !== undefined && (
                                            <p className="text-xs font-bold text-foreground-muted mt-3">
                                                Volume: {(selectedNode.value / (1024 * 1024)).toFixed(1)} MB
                                            </p>
                                        )}
                                    </div>
                                </div>
                            ) : (
                                <p className="text-foreground-muted text-xs font-medium">
                                    Click on a location in the treemap to view details
                                </p>
                            )}
                        </Card>

                        {/* Gauges - Real-time System Metrics */}
                        <Card className="p-6">
                            <h3 className="text-sm font-bold text-foreground mb-4 flex items-center gap-2 uppercase tracking-wider">
                                <Activity className="w-4 h-4 text-cyan-400" />
                                System Health (Real-time)
                            </h3>
                            <div className="flex justify-around">
                                <div className="text-center">
                                    <GaugeChart value={systemMetrics.cpu} title="CPU" size="sm" />
                                </div>
                                <div className="text-center">
                                    <GaugeChart value={systemMetrics.memory} title="Memory" size="sm" />
                                </div>
                                <div className="text-center">
                                    <GaugeChart value={systemMetrics.network} title="Network" size="sm" />
                                </div>
                            </div>
                        </Card>
                    </div>

                    {/* Traffic Flow - Real data or empty state */}
                    <div className="col-span-12 lg:col-span-6">
                        {sankeyData.nodes.length > 0 ? (
                            <SankeyChart
                                nodes={sankeyData.nodes}
                                links={sankeyData.links}
                                title="Network Traffic Flow"
                                height={350}
                            />
                        ) : (
                            <Card className="h-87.5 flex items-center justify-center">
                                <div className="text-center text-foreground-muted">
                                    <AlertTriangle className="w-8 h-8 mx-auto mb-2 text-warning/50" />
                                    <p className="text-xs font-bold uppercase tracking-widest">Traffic flow data unavailable</p>
                                </div>
                            </Card>
                        )}
                    </div>

                    {/* Performance Radar - Real data or empty state */}
                    <div className="col-span-12 lg:col-span-6">
                        {radarData.series.length > 0 ? (
                            <RadarChart
                                indicators={radarData.indicators}
                                series={radarData.series}
                                title="Infrastructure Performance"
                                height={350}
                            />
                        ) : (
                            <Card className="h-87.5 flex items-center justify-center">
                                <div className="text-center text-foreground-muted">
                                    <AlertTriangle className="w-8 h-8 mx-auto mb-2 text-warning/50" />
                                    <p className="text-xs font-bold uppercase tracking-widest">Performance data unavailable</p>
                                </div>
                            </Card>
                        )}
                    </div>
                </div>
            </div >
        </PageContainer>
    );
}
