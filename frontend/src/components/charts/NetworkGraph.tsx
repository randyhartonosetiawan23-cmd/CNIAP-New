'use client';

/**
 * [ENTERPRISE] Network Graph - Campus NMS
 *
 * Network topology graph visualization for:
 * - Device connections
 * - Traffic flow
 * - Dependency mapping
 *
 * Powered by Apache ECharts
 */

import { useMemo } from 'react';
import ReactECharts from 'echarts-for-react';
import { GlassCard } from '@/components/ui/GlassCard';
import { Network } from 'lucide-react';

interface GraphNode {
    id: string;
    name: string;
    category?: number;
    value?: number;
    symbolSize?: number;
}

interface GraphLink {
    source: string;
    target: string;
    value?: number;
}

interface GraphCategory {
    name: string;
    itemStyle?: {
        color?: string;
    };
}

interface NetworkGraphProps {
    nodes: GraphNode[];
    links: GraphLink[];
    categories?: GraphCategory[];
    title?: string;
    height?: number;
    layout?: 'force' | 'circular';
    className?: string;
}

const DEFAULT_CATEGORIES: GraphCategory[] = [
    { name: 'Router', itemStyle: { color: '#6366f1' } },
    { name: 'Switch', itemStyle: { color: '#06b6d4' } },
    { name: 'AP', itemStyle: { color: '#10b981' } },
    { name: 'Server', itemStyle: { color: '#f59e0b' } },
    { name: 'Client', itemStyle: { color: '#94a3b8' } },
];

export function NetworkGraph({
    nodes,
    links,
    categories = DEFAULT_CATEGORIES,
    title = 'Network Topology',
    height = 450,
    layout = 'force',
    className = '',
}: NetworkGraphProps) {
    const option = useMemo(() => ({
        backgroundColor: 'transparent',
        tooltip: {
            trigger: 'item',
            backgroundColor: 'rgba(10, 10, 20, 0.95)',
            borderColor: 'rgba(99, 102, 241, 0.3)',
            borderWidth: 1,
            textStyle: { color: '#fff' },
        },
        legend: {
            data: categories.map(c => c.name),
            bottom: 10,
            textStyle: {
                color: 'rgba(255,255,255,0.6)',
                fontSize: 11,
            },
            itemWidth: 12,
            itemHeight: 12,
        },
        series: [
            {
                type: 'graph',
                layout,
                roam: true,
                draggable: true,
                categories,
                data: nodes.map(node => ({
                    ...node,
                    symbolSize: node.symbolSize || 30,
                    label: {
                        show: true,
                        position: 'bottom',
                        color: '#fff',
                        fontSize: 10,
                    },
                    itemStyle: {
                        shadowBlur: 10,
                        shadowColor: 'rgba(0,0,0,0.3)',
                    },
                })),
                links: links.map(link => ({
                    ...link,
                    lineStyle: {
                        width: link.value ? Math.min(link.value / 10, 5) : 1,
                        curveness: 0.1,
                        color: 'rgba(99, 102, 241, 0.4)',
                    },
                })),
                force: layout === 'force' ? {
                    repulsion: 200,
                    gravity: 0.1,
                    edgeLength: [80, 150],
                } : undefined,
                circular: layout === 'circular' ? {
                    rotateLabel: true,
                } : undefined,
                emphasis: {
                    focus: 'adjacency',
                    lineStyle: {
                        width: 4,
                        color: '#6366f1',
                    },
                },
                edgeSymbol: ['none', 'arrow'],
                edgeSymbolSize: 8,
            },
        ],
    }), [nodes, links, categories, layout]);

    return (
        <GlassCard className={`p-4 ${className}`}>
            <div className="flex items-center gap-2 mb-4">
                <Network className="w-5 h-5 text-indigo-400" />
                <h3 className="text-lg font-bold text-white">{title}</h3>
            </div>
            <ReactECharts
                option={option}
                style={{ height, width: '100%' }}
                opts={{ renderer: 'canvas' }}
            />
        </GlassCard>
    );
}

// Demo data
export function generateDemoNetworkData(): { nodes: GraphNode[]; links: GraphLink[] } {
    return {
        nodes: [
            { id: 'core', name: 'Core Router', category: 0, symbolSize: 50 },
            { id: 'sw1', name: 'Switch A', category: 1, symbolSize: 40 },
            { id: 'sw2', name: 'Switch B', category: 1, symbolSize: 40 },
            { id: 'sw3', name: 'Switch C', category: 1, symbolSize: 40 },
            { id: 'ap1', name: 'AP-Lobby', category: 2, symbolSize: 30 },
            { id: 'ap2', name: 'AP-Lab', category: 2, symbolSize: 30 },
            { id: 'ap3', name: 'AP-Library', category: 2, symbolSize: 30 },
            { id: 'ap4', name: 'AP-Cafeteria', category: 2, symbolSize: 30 },
            { id: 'srv1', name: 'File Server', category: 3, symbolSize: 35 },
            { id: 'srv2', name: 'Web Server', category: 3, symbolSize: 35 },
        ],
        links: [
            { source: 'core', target: 'sw1', value: 100 },
            { source: 'core', target: 'sw2', value: 80 },
            { source: 'core', target: 'sw3', value: 60 },
            { source: 'sw1', target: 'ap1', value: 30 },
            { source: 'sw1', target: 'ap2', value: 40 },
            { source: 'sw2', target: 'ap3', value: 25 },
            { source: 'sw2', target: 'ap4', value: 20 },
            { source: 'sw3', target: 'srv1', value: 50 },
            { source: 'sw3', target: 'srv2', value: 45 },
            { source: 'srv1', target: 'srv2', value: 15 },
        ],
    };
}

export default NetworkGraph;
