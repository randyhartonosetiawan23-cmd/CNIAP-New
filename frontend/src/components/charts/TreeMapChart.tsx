'use client';

/**
 * [ENTERPRISE] TreeMap Chart - Campus NMS
 *
 * Hierarchical visualization for:
 * - Building > Floor > Room > AP topology
 * - Department > Team > User structure
 * - Network > Subnet > Device hierarchy
 *
 * Powered by Apache ECharts
 */

import { useMemo, useCallback } from 'react';
import ReactECharts from 'echarts-for-react';
import type { TreemapSeriesOption } from 'echarts';
import { GlassCard } from '@/components/ui/GlassCard';
import { Maximize2, Download, RefreshCw } from 'lucide-react';

export interface TreeMapNode {
    name: string;
    value?: number;
    children?: TreeMapNode[];
    itemStyle?: {
        color?: string;
        borderColor?: string;
    };
    // Custom metadata
    meta?: {
        type?: 'building' | 'floor' | 'room' | 'ap' | 'device' | 'subnet';
        status?: 'online' | 'offline' | 'warning';
        ip?: string;
        mac?: string;
        [key: string]: unknown;
    };
}

interface TreeMapChartProps {
    data: TreeMapNode[];
    title?: string;
    height?: number;
    onNodeClick?: (node: TreeMapNode) => void;
    colorScheme?: 'indigo' | 'emerald' | 'amber' | 'cyan';
    showBreadcrumb?: boolean;
    className?: string;
}

const COLOR_SCHEMES = {
    indigo: ['#312e81', '#3730a3', '#4338ca', '#4f46e5', '#6366f1', '#818cf8', '#a5b4fc'],
    emerald: ['#064e3b', '#065f46', '#047857', '#059669', '#10b981', '#34d399', '#6ee7b7'],
    amber: ['#78350f', '#92400e', '#b45309', '#d97706', '#f59e0b', '#fbbf24', '#fcd34d'],
    cyan: ['#164e63', '#155e75', '#0e7490', '#0891b2', '#06b6d4', '#22d3ee', '#67e8f9'],
};

const STATUS_COLORS = {
    online: '#10b981',
    offline: '#ef4444',
    warning: '#f59e0b',
};

export function TreeMapChart({
    data,
    title = 'Infrastructure Topology',
    height = 400,
    onNodeClick,
    colorScheme = 'indigo',
    showBreadcrumb = true,
    className = '',
}: TreeMapChartProps) {
    const colors = COLOR_SCHEMES[colorScheme];

    const processData = useCallback((nodes: TreeMapNode[], depth = 0): TreemapSeriesOption['data'] => {
        const recursiveMap = (currentNodes: TreeMapNode[], currentDepth: number): TreemapSeriesOption['data'] => {
            return currentNodes.map((node) => ({
                name: node.name,
                value: node.value || (node.children ? undefined : 1),
                children: node.children ? recursiveMap(node.children, currentDepth + 1) : undefined,
                itemStyle: {
                    color: node.meta?.status
                        ? STATUS_COLORS[node.meta.status]
                        : node.itemStyle?.color || colors[currentDepth % colors.length],
                    borderColor: 'rgba(255,255,255,0.1)',
                    borderWidth: 1,
                },
                meta: node.meta,
            }));
        };
        return recursiveMap(nodes, depth);
    }, [colors]);

    const option = useMemo(() => ({
        backgroundColor: 'transparent',
        tooltip: {
            trigger: 'item',
            backgroundColor: 'rgba(10, 10, 20, 0.95)',
            borderColor: 'rgba(99, 102, 241, 0.3)',
            borderWidth: 1,
            textStyle: {
                color: '#fff',
                fontSize: 12,
            },
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            formatter: (params: any) => {
                const meta = params.data?.meta;
                let html = `<div class="font-bold">${params.name}</div>`;
                if (params.value) {
                    html += `<div class="text-gray-400">Value: ${params.value}</div>`;
                }
                if (meta?.type) {
                    html += `<div class="text-xs text-indigo-400 uppercase">${meta.type}</div>`;
                }
                if (meta?.status) {
                    const statusColor = STATUS_COLORS[meta.status as keyof typeof STATUS_COLORS];
                    html += `<div style="color: ${statusColor}">${meta.status.toUpperCase()}</div>`;
                }
                if (meta?.ip) {
                    html += `<div class="text-gray-500">IP: ${meta.ip}</div>`;
                }
                return html;
            },
        },
        series: [
            {
                type: 'treemap',
                name: title,
                roam: 'move',
                width: '100%',
                height: '100%',
                nodeClick: 'zoomToNode',
                breadcrumb: showBreadcrumb ? {
                    show: true,
                    top: 5,
                    left: 5,
                    itemStyle: {
                        color: 'rgba(99, 102, 241, 0.2)',
                        borderColor: 'rgba(99, 102, 241, 0.3)',
                        textStyle: {
                            color: '#fff',
                        },
                    },
                    emphasis: {
                        itemStyle: {
                            color: 'rgba(99, 102, 241, 0.4)',
                        },
                    },
                } : { show: false },
                label: {
                    show: true,
                    formatter: '{b}',
                    color: '#fff',
                    fontSize: 11,
                    fontWeight: 500,
                    textShadowColor: 'rgba(0,0,0,0.5)',
                    textShadowBlur: 2,
                },
                upperLabel: {
                    show: true,
                    height: 24,
                    color: '#fff',
                    backgroundColor: 'rgba(0,0,0,0.3)',
                    fontSize: 12,
                    fontWeight: 600,
                },
                itemStyle: {
                    borderColor: 'rgba(255,255,255,0.1)',
                    borderWidth: 1,
                    gapWidth: 2,
                },
                levels: [
                    {
                        itemStyle: {
                            borderColor: 'rgba(99, 102, 241, 0.5)',
                            borderWidth: 2,
                            gapWidth: 3,
                        },
                        upperLabel: {
                            show: true,
                        },
                    },
                    {
                        colorSaturation: [0.35, 0.5],
                        itemStyle: {
                            borderWidth: 1,
                            gapWidth: 2,
                            borderColorSaturation: 0.6,
                        },
                    },
                    {
                        colorSaturation: [0.35, 0.5],
                        itemStyle: {
                            borderWidth: 1,
                            gapWidth: 1,
                            borderColorSaturation: 0.7,
                        },
                    },
                ],
                data: processData(data),
            },
        ],
    }), [data, title, showBreadcrumb, processData]);

    const handleChartClick = useCallback((params: { data: TreeMapNode }) => {
        if (onNodeClick && params.data) {
            onNodeClick(params.data);
        }
    }, [onNodeClick]);

    return (
        <GlassCard className={`p-4 ${className}`}>
            {/* Header */}
            <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-white">{title}</h3>
                <div className="flex items-center gap-2">
                    <button className="p-2 hover:bg-white/10 rounded-lg transition-colors">
                        <RefreshCw className="w-4 h-4 text-gray-400" />
                    </button>
                    <button className="p-2 hover:bg-white/10 rounded-lg transition-colors">
                        <Download className="w-4 h-4 text-gray-400" />
                    </button>
                    <button className="p-2 hover:bg-white/10 rounded-lg transition-colors">
                        <Maximize2 className="w-4 h-4 text-gray-400" />
                    </button>
                </div>
            </div>

            {/* Chart */}
            <ReactECharts
                option={option}
                style={{ height, width: '100%' }}
                onEvents={{
                    click: handleChartClick,
                }}
                opts={{ renderer: 'canvas' }}
            />

            {/* Legend */}
            <div className="flex items-center justify-center gap-4 mt-4 pt-3 border-t border-white/5">
                <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full bg-emerald-500" />
                    <span className="text-xs text-gray-400">Online</span>
                </div>
                <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full bg-amber-500" />
                    <span className="text-xs text-gray-400">Warning</span>
                </div>
                <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full bg-red-500" />
                    <span className="text-xs text-gray-400">Offline</span>
                </div>
            </div>
        </GlassCard>
    );
}

// Demo data generator
export function generateDemoTopologyData(): TreeMapNode[] {
    return [
        {
            name: 'Gedung A - Rektorat',
            children: [
                {
                    name: 'Lantai 1',
                    children: [
                        { name: 'Lobby', value: 45, meta: { type: 'room', status: 'online' } },
                        { name: 'Aula Utama', value: 120, meta: { type: 'room', status: 'online' } },
                        { name: 'Ruang Tunggu', value: 30, meta: { type: 'room', status: 'warning' } },
                    ],
                },
                {
                    name: 'Lantai 2',
                    children: [
                        { name: 'Ruang Rektor', value: 25, meta: { type: 'room', status: 'online' } },
                        { name: 'Ruang Rapat', value: 40, meta: { type: 'room', status: 'online' } },
                        { name: 'Sekretariat', value: 35, meta: { type: 'room', status: 'online' } },
                    ],
                },
            ],
        },
        {
            name: 'Gedung B - Fakultas TI',
            children: [
                {
                    name: 'Lantai 1',
                    children: [
                        { name: 'Lab Jaringan', value: 60, meta: { type: 'room', status: 'online' } },
                        { name: 'Lab Programming', value: 55, meta: { type: 'room', status: 'online' } },
                    ],
                },
                {
                    name: 'Lantai 2',
                    children: [
                        { name: 'Ruang Dosen', value: 30, meta: { type: 'room', status: 'online' } },
                        { name: 'Kelas 2A', value: 40, meta: { type: 'room', status: 'offline' } },
                        { name: 'Kelas 2B', value: 40, meta: { type: 'room', status: 'online' } },
                    ],
                },
                {
                    name: 'Lantai 3',
                    children: [
                        { name: 'Server Room', value: 20, meta: { type: 'room', status: 'online' } },
                        { name: 'NOC', value: 15, meta: { type: 'room', status: 'online' } },
                    ],
                },
            ],
        },
        {
            name: 'Gedung C - Perpustakaan',
            children: [
                { name: 'Ruang Baca', value: 80, meta: { type: 'room', status: 'online' } },
                { name: 'Ruang Multimedia', value: 45, meta: { type: 'room', status: 'warning' } },
                { name: 'Arsip', value: 25, meta: { type: 'room', status: 'online' } },
            ],
        },
    ];
}

export default TreeMapChart;
