'use client';

/**
 * [ENTERPRISE] Sankey Diagram - Campus NMS
 *
 * Flow visualization for:
 * - Network traffic flows
 * - User authentication paths
 * - Resource allocation
 *
 * Powered by Apache ECharts
 */

import { useMemo } from 'react';
import ReactECharts from 'echarts-for-react';
import type { EChartsOption } from 'echarts';
import { GlassCard } from '@/components/ui/GlassCard';
import { Activity } from 'lucide-react';

interface SankeyLink {
    source: string;
    target: string;
    value: number;
}

interface SankeyNode {
    name: string;
    itemStyle?: {
        color?: string;
    };
}

interface SankeyChartProps {
    nodes: SankeyNode[];
    links: SankeyLink[];
    title?: string;
    height?: number;
    className?: string;
}

export function SankeyChart({
    nodes,
    links,
    title = 'Traffic Flow',
    height = 400,
    className = '',
}: SankeyChartProps) {
    const option: EChartsOption = useMemo(() => ({
        backgroundColor: 'transparent',
        tooltip: {
            trigger: 'item',
            triggerOn: 'mousemove',
            backgroundColor: 'rgba(10, 10, 20, 0.95)',
            borderColor: 'rgba(99, 102, 241, 0.3)',
            borderWidth: 1,
            textStyle: {
                color: '#fff',
            },
        },
        series: [
            {
                type: 'sankey',
                layout: 'none',
                emphasis: {
                    focus: 'adjacency',
                },
                nodeAlign: 'left',
                orient: 'horizontal',
                nodeWidth: 20,
                nodeGap: 12,
                draggable: true,
                label: {
                    color: '#fff',
                    fontSize: 11,
                    fontWeight: 500,
                },
                lineStyle: {
                    color: 'gradient',
                    curveness: 0.5,
                    opacity: 0.6,
                },
                itemStyle: {
                    borderWidth: 0,
                },
                data: nodes.map((node, i) => ({
                    ...node,
                    itemStyle: node.itemStyle || {
                        color: [
                            '#6366f1', '#8b5cf6', '#06b6d4', '#10b981',
                            '#f59e0b', '#ef4444', '#ec4899', '#14b8a6',
                        ][i % 8],
                    },
                })),
                links: links,
            },
        ],
    }), [nodes, links]);

    return (
        <GlassCard className={`p-4 ${className}`}>
            <div className="flex items-center gap-2 mb-4">
                <Activity className="w-5 h-5 text-indigo-400" />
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
export function generateDemoSankeyData(): { nodes: SankeyNode[]; links: SankeyLink[] } {
    return {
        nodes: [
            { name: 'Internet' },
            { name: 'Firewall' },
            { name: 'Core Switch' },
            { name: 'Building A' },
            { name: 'Building B' },
            { name: 'Building C' },
            { name: 'Wireless' },
            { name: 'Wired' },
            { name: 'Users' },
        ],
        links: [
            { source: 'Internet', target: 'Firewall', value: 1000 },
            { source: 'Firewall', target: 'Core Switch', value: 950 },
            { source: 'Core Switch', target: 'Building A', value: 300 },
            { source: 'Core Switch', target: 'Building B', value: 350 },
            { source: 'Core Switch', target: 'Building C', value: 300 },
            { source: 'Building A', target: 'Wireless', value: 200 },
            { source: 'Building A', target: 'Wired', value: 100 },
            { source: 'Building B', target: 'Wireless', value: 250 },
            { source: 'Building B', target: 'Wired', value: 100 },
            { source: 'Building C', target: 'Wireless', value: 200 },
            { source: 'Building C', target: 'Wired', value: 100 },
            { source: 'Wireless', target: 'Users', value: 650 },
            { source: 'Wired', target: 'Users', value: 300 },
        ],
    };
}

export default SankeyChart;
