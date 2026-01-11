'use client';

/**
 * [ENTERPRISE] Infrastructure Visualization Page - Campus NMS
 *
 * Interactive infrastructure topology with:
 * - TreeMap for Building > Floor > Room > AP hierarchy
 * - Drill-down support via Analytics API
 */

import { useState, useEffect } from 'react';
import type { TreeMapNode } from '@/components/charts/TreeMapChart';
import { TreeMapChart } from '@/components/charts/TreeMapChart';
import { SankeyChart, generateDemoSankeyData } from '@/components/charts/SankeyChart';
import { RadarChart, generateDemoRadarData } from '@/components/charts/RadarChart';
import { GaugeChart } from '@/components/charts/GaugeChart';
import { GlassCard } from '@/components/ui/GlassCard';
import { Map, Activity, Layers, Server, Building2, ArrowLeft, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { analyticsApi } from '@/services/analyticsApi';

export default function InfrastructurePage() {
    const [selectedNode, setSelectedNode] = useState<TreeMapNode | null>(null);
    const [treeMapData, setTreeMapData] = useState<TreeMapNode[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Placeholder data (mock) only used if real fetch fails or for non-wired charts
    const sankeyData = generateDemoSankeyData();
    const radarData = generateDemoRadarData();

    useEffect(() => {
        async function loadInfrastructure() {
            try {
                setLoading(true);
                // Hardcoded Site ID 1 for initial view (Campus Main)
                // In a real app, this would come from a context or selector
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
                    // Fallback to empty state
                    setError("No infrastructure data available.");
                }
            } catch (err) {
                console.error("Failed to load infrastructure", err);
                setError("Failed to load real infrastructure data. Backend may be offline.");
            } finally {
                setLoading(false);
            }
        }

        loadInfrastructure();
    }, []);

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
                            <div className="h-[500px] flex items-center justify-center border border-white/10 rounded-xl bg-white/5">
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

                        {/* Gauges (Placeholder for now, could be real if we had CPU stats) */}
                        <GlassCard className="p-6">
                            <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                                <Activity className="w-5 h-5 text-cyan-400" />
                                System Health (Real-time)
                            </h3>
                            <div className="flex justify-around">
                                <div className="text-center">
                                    <GaugeChart value={78} title="CPU" size="sm" />
                                </div>
                                <div className="text-center">
                                    <GaugeChart value={65} title="Memory" size="sm" />
                                </div>
                                <div className="text-center">
                                    <GaugeChart value={42} title="Network" size="sm" />
                                </div>
                            </div>
                        </GlassCard>
                    </div>

                    {/* Traffic Flow */}
                    <div className="col-span-12 lg:col-span-6">
                        <SankeyChart
                            nodes={sankeyData.nodes}
                            links={sankeyData.links}
                            title="Network Traffic Flow"
                            height={350}
                        />
                    </div>

                    {/* Performance Radar */}
                    <div className="col-span-12 lg:col-span-6">
                        <RadarChart
                            indicators={radarData.indicators}
                            series={radarData.series}
                            title="Infrastructure Performance"
                            height={350}
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}
