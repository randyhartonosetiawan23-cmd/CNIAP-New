"use client";
/**
 * [ENTERPRISE] Sankey Chart - CNIAP Enterprise
 *
 * Flow visualization for:
 * - Traffic paths
 * - Service dependencies
 * - Data movement by zone
 */
import { useMemo } from 'react';
import ReactECharts from 'echarts-for-react';
import type { EChartsOption } from 'echarts';
import { Card } from '@/components/ui/Card';
import { Activity } from 'lucide-react';

export interface SankeyNode {
    name: string;
    value?: number;
    itemStyle?: {
        color?: string;
    };
}

export interface SankeyLink {
    source: string;
    target: string;
    value: number;
}

interface SankeyChartProps {
    nodes: SankeyNode[];
    links: SankeyLink[];
    title?: string;
    height?: number;
    className?: string;
}

const NODE_COLORS = [
    '#6366f1', '#8b5cf6', '#06b6d4', '#10b981',
    '#f59e0b', '#ef4444', '#ec4899', '#14b8a6',
];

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
            backgroundColor: 'var(--color-card)',
            borderColor: 'var(--color-border)',
            borderWidth: 1,
            textStyle: {
                color: 'var(--color-foreground)',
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
                    color: 'var(--color-foreground)',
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
                        color: NODE_COLORS[i % NODE_COLORS.length],
                    },
                })),
                links: links,
            },
        ],
    }), [nodes, links]);

    return (
        <Card className={`p-4 ${className}`}>
            <div className="flex items-center gap-2 mb-4">
                <Activity className="w-5 h-5 text-primary" />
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

export default SankeyChart;

