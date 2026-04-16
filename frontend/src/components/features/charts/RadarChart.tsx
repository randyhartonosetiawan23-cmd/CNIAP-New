'use client';

/**
 * [ENTERPRISE] Radar Chart - CNIAP Enterprise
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
import { Card } from '@/components/ui/Card';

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
            backgroundColor: 'var(--color-card)',
            borderColor: 'var(--color-border)',
            borderWidth: 1,
            textStyle: { color: 'var(--color-foreground)' },
        },
        legend: {
            bottom: 0,
            textStyle: { color: 'var(--color-foreground-muted)', fontSize: 11 },
            itemWidth: 12,
            itemHeight: 12,
        },
        radar: {
            indicator: indicators,
            shape: 'polygon',
            splitNumber: 4,
            axisName: {
                color: 'var(--color-foreground)',
                fontSize: 11,
            },
            splitLine: {
                lineStyle: {
                    color: 'var(--color-border)',
                },
            },
            splitArea: {
                show: true,
                areaStyle: {
                    color: ['rgba(59, 130, 246, 0.02)', 'rgba(59, 130, 246, 0.05)'],
                },
            },
            axisLine: {
                lineStyle: {
                    color: 'var(--color-border)',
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
        <Card className={`p-4 ${className}`}>
            <h3 className="text-lg font-bold text-white mb-4">{title}</h3>
            <ReactECharts
                option={option}
                style={{ height, width: '100%' }}
                opts={{ renderer: 'canvas' }}
            />
        </Card>
    );
}
