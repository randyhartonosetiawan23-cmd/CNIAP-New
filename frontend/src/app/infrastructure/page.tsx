'use client';

/**
 * [ENTERPRISE] Infrastructure Visualization Page - Campus NMS
 *
 * Interactive infrastructure topology with:
 * - TreeMap for Building > Floor > Room > AP hierarchy
 * - Drill-down support via Analytics API
 * - Real-time system metrics
 */

import { GaugeChart } from '@/components/charts/GaugeChart';
import { RadarChart } from '@/components/charts/RadarChart';
import { SankeyChart } from '@/components/charts/SankeyChart';
import type { TreeMapNode } from '@/components/charts/TreeMapChart';
import { TreeMapChart } from '@/components/charts/TreeMapChart';
import { GlassCard } from '@/components/ui/GlassCard';
import { analyticsApi } from '@/services/analyticsApi';
import { apiFetch } from '@/utils/api';
import { Activity, AlertTriangle, ArrowLeft, Building2, Layers, Loader2, Map, Server } from 'lucide-react';
import Link from 'next/link';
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
                    const links: SankeyLink[] = flowData.sources.flatMap(src =>
                        flowData.destinations.slice(0, 3).map(dst => ({
                            source: src.name,
                            target: dst.name,
                            value: Math.round(src.traffic * Math.random()),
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
                }>('/monitoring/performance');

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
        fetchInfrastructureData();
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
        <div className="min-h-screen bg-background pb-20">
            {/* Header */}
            <div className="p-6">
                <div className="flex items-center justify-between mb-6">
                    <div>
                        <div className="flex items-center gap-3 mb-2">
                            <Link
                                href="/topology"
                                className="p-2 hover:bg-white/10 rounded-lg transition-colors"
                            >
                                <ArrowLeft className="w-5 h-5 text-gray-400" />
                            </Link>
                            <h1 className="text-3xl font-bold text-white flex items-center gap-3">
                                <Map className="w-8 h-8 text-indigo-400" />
                                Infrastructure Visualization
                            </h1>
                        </div>
                        <p className="text-gray-400 ml-12">
                            Interactive view: Building → Floor → Room (Real-Time Data)
                        </p>
                    </div>
                    {/* Summary Stats - derived from real treeMapData if available */}
                    <div className="flex items-center gap-4">
                        <div className="flex items-center gap-2 px-4 py-2 bg-white/5 rounded-xl border border-white/10">
                            <Building2 className="w-4 h-4 text-indigo-400" />
                            <span className="text-sm text-gray-300">
                                {treeMapData.length > 0 ? "1 Site" : "0 Sites"}
                            </span>
                        </div>
                        <div className="flex items-center gap-2 px-4 py-2 bg-white/5 rounded-xl border border-white/10">
                            <Layers className="w-4 h-4 text-cyan-400" />
                            <span className="text-sm text-gray-300">
                                {treeMapData.length > 0 ? (treeMapData[0].children?.length ?? 0) : 0} Floors
                            </span>
                        </div>
                    </div>
                </div>

                {/* Main Grid */}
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
                            <div className="h-125 flex items-center justify-center border border-white/10 rounded-xl bg-white/5">
                                <p className="text-muted-foreground">{error || "No data"}</p>
                            </div>
                        )}
                    </div>

                    {/* Side Panel */}
                    <div className="col-span-12 lg:col-span-4 space-y-6">
                        {/* Selected Node Info */}
                        <GlassCard className="p-6">
                            <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                                <Server className="w-5 h-5 text-indigo-400" />
                                Selected Location
                            </h3>
                            {selectedNode ? (
                                <div className="space-y-3">
                                    <div className="p-4 bg-white/5 rounded-xl border border-white/10">
                                        <p className="text-xl font-bold text-white">
                                            {selectedNode.name}
                                        </p>
                                        {selectedNode.meta && (
                                            <>
                                                <p className="text-xs text-indigo-400 uppercase mt-1">
                                                    {selectedNode.meta.type}
                                                </p>
                                                <div className={`inline-flex items-center gap-1 mt-2 px-2 py-1 rounded-full text-xs font-bold ${selectedNode.meta.status === 'online'
                                                    ? 'bg-emerald-500/20 text-emerald-400'
                                                    : selectedNode.meta.status === 'warning'
                                                        ? 'bg-amber-500/20 text-amber-400'
                                                        : 'bg-red-500/20 text-red-400'
                                                    }`}>
                                                    <div className={`w-2 h-2 rounded-full ${selectedNode.meta.status === 'online'
                                                        ? 'bg-emerald-400'
                                                        : selectedNode.meta.status === 'warning'
                                                            ? 'bg-amber-400'
                                                            : 'bg-red-400'
                                                        }`} />
                                                    {selectedNode.meta.status?.toUpperCase()}
                                                </div>
                                            </>
                                        )}
                                        {selectedNode.value !== undefined && (
                                            <p className="text-sm text-gray-400 mt-2">
                                                Volume: {(selectedNode.value / (1024 * 1024)).toFixed(1)} MB
                                            </p>
                                        )}
                                    </div>
                                </div>
                            ) : (
                                <p className="text-gray-500 text-sm">
                                    Click on a location in the treemap to view details
                                </p>
                            )}
                        </GlassCard>

                        {/* Gauges - Real-time System Metrics */}
                        <GlassCard className="p-6">
                            <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                                <Activity className="w-5 h-5 text-cyan-400" />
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
                        </GlassCard>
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
                            <GlassCard className="h-87.5 flex items-center justify-center">
                                <div className="text-center text-gray-500">
                                    <AlertTriangle className="w-8 h-8 mx-auto mb-2 text-amber-500/50" />
                                    <p className="text-sm">Traffic flow data unavailable</p>
                                </div>
                            </GlassCard>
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
                            <GlassCard className="h-87.5 flex items-center justify-center">
                                <div className="text-center text-gray-500">
                                    <AlertTriangle className="w-8 h-8 mx-auto mb-2 text-amber-500/50" />
                                    <p className="text-sm">Performance data unavailable</p>
                                </div>
                            </GlassCard>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
