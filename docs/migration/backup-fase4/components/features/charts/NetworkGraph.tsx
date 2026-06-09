'use client';

/**
 * [ENTERPRISE] Network Graph - CNIAP Enterprise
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
import { Card } from '@/components/ui/Card';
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
            backgroundColor: 'var(--color-card)',
            borderColor: 'var(--color-border)',
            borderWidth: 1,
            textStyle: { color: 'var(--color-foreground)' },
        },
        legend: {
            data: categories.map(c => c.name),
            bottom: 10,
            textStyle: {
                color: 'var(--color-foreground-muted)',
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
                        color: 'var(--color-foreground)',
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
                        color: 'var(--color-primary)',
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
                        color: 'var(--color-primary)',
                    },
                },
                edgeSymbol: ['none', 'arrow'],
                edgeSymbolSize: 8,
            },
        ],
    }), [nodes, links, categories, layout]);

    return (
        <Card className={`p-4 ${className}`}>
            <div className="flex items-center gap-2 mb-4">
                <Network className="w-5 h-5 text-primary" />
                <h3 className="text-lg font-bold text-white">{title}</h3>
            </div>
            <ReactECharts
                option={option}
                style={{ height, width: '100%' }}
                opts={{ renderer: 'canvas' }}
            />
        </Card>
    );
}

export default NetworkGraph;
