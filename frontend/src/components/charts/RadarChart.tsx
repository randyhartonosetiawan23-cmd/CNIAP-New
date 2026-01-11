'use client';

/**
 * [ENTERPRISE] Radar Chart - Campus NMS
 *
 * Multi-dimensional comparison:
 * - Device health metrics
 * - Performance indicators
 * - Security posture
 *
 * Powered by Apache ECharts
 */

import { useMemo } from 'react';
import ReactECharts from 'echarts-for-react';
import type { EChartsOption } from 'echarts';
import { GlassCard } from '@/components/ui/GlassCard';

interface RadarIndicator {
    name: string;
    max: number;
}

interface RadarSeries {
    name: string;
    value: number[];
    color?: string;
}

interface RadarChartProps {
    indicators: RadarIndicator[];
    series: RadarSeries[];
    title?: string;
    height?: number;
    className?: string;
}

export function RadarChart({
    indicators,
    series,
    title = 'Performance Radar',
    height = 300,
    className = '',
}: RadarChartProps) {
    const option: EChartsOption = useMemo(() => ({
        backgroundColor: 'transparent',
        tooltip: {
            trigger: 'item',
            backgroundColor: 'rgba(10, 10, 20, 0.95)',
            borderColor: 'rgba(99, 102, 241, 0.3)',
            borderWidth: 1,
            textStyle: { color: '#fff' },
        },
        legend: {
            bottom: 0,
            textStyle: { color: 'rgba(255,255,255,0.6)', fontSize: 11 },
            itemWidth: 12,
            itemHeight: 12,
        },
        radar: {
            indicator: indicators,
            shape: 'polygon',
            splitNumber: 4,
            axisName: {
                color: 'rgba(255,255,255,0.7)',
                fontSize: 11,
            },
            splitLine: {
                lineStyle: {
                    color: 'rgba(255,255,255,0.1)',
                },
            },
            splitArea: {
                show: true,
                areaStyle: {
                    color: ['rgba(99, 102, 241, 0.02)', 'rgba(99, 102, 241, 0.05)'],
                },
            },
            axisLine: {
                lineStyle: {
                    color: 'rgba(255,255,255,0.1)',
                },
            },
        },
        series: [
            {
                type: 'radar',
                data: series.map((s, i) => ({
                    name: s.name,
                    value: s.value,
                    symbol: 'circle',
                    symbolSize: 6,
                    lineStyle: {
                        width: 2,
                        color: s.color || ['#6366f1', '#10b981', '#f59e0b'][i % 3],
                    },
                    areaStyle: {
                        color: s.color || ['rgba(99,102,241,0.3)', 'rgba(16,185,129,0.3)', 'rgba(245,158,11,0.3)'][i % 3],
                    },
                    itemStyle: {
                        color: s.color || ['#6366f1', '#10b981', '#f59e0b'][i % 3],
                    },
                })),
            },
        ],
    }), [indicators, series]);

    return (
        <GlassCard className={`p-4 ${className}`}>
            <h3 className="text-lg font-bold text-white mb-4">{title}</h3>
            <ReactECharts
                option={option}
                style={{ height, width: '100%' }}
                opts={{ renderer: 'canvas' }}
            />
        </GlassCard>
    );
}

// Demo data
export function generateDemoRadarData(): { indicators: RadarIndicator[]; series: RadarSeries[] } {
    return {
        indicators: [
            { name: 'Availability', max: 100 },
            { name: 'Performance', max: 100 },
            { name: 'Security', max: 100 },
            { name: 'Capacity', max: 100 },
            { name: 'Reliability', max: 100 },
        ],
        series: [
            { name: 'Current', value: [95, 82, 90, 75, 88] },
            { name: 'Target', value: [99, 90, 95, 85, 95] },
        ],
    };
}

export default RadarChart;
