'use client';

/**
 * [ENTERPRISE] Gauge Chart - CNIAP Enterprise
 *
 * Real-time metrics visualization:
 * - CPU/Memory usage
 * - Network utilization
 * - SLA compliance
 *
 * Powered by Apache ECharts
 */

import { useMemo, useCallback } from 'react';
import ReactECharts from 'echarts-for-react';
import type { EChartsOption } from 'echarts';

interface GaugeChartProps {
    value: number;
    title?: string;
    min?: number;
    max?: number;
    unit?: string;
    thresholds?: {
        warning: number;
        critical: number;
    };
    size?: 'sm' | 'md' | 'lg';
    className?: string;
}

export function GaugeChart({
    value,
    title = '',
    min = 0,
    max = 100,
    unit = '%',
    thresholds = { warning: 70, critical: 90 },
    size = 'md',
    className = '',
}: GaugeChartProps) {
    const sizes = {
        sm: 120,
        md: 180,
        lg: 240,
    };

    const height = sizes[size];

    const getColor = useCallback((val: number): string => {
        if (val >= thresholds.critical) return '#ef4444';
        if (val >= thresholds.warning) return '#f59e0b';
        return '#10b981';
    }, [thresholds]);

    const option: EChartsOption = useMemo(() => ({
        backgroundColor: 'transparent',
        series: [
            {
                type: 'gauge',
                startAngle: 200,
                endAngle: -20,
                min,
                max,
                splitNumber: 5,
                radius: '85%',
                center: ['50%', '55%'],
                axisLine: {
                    lineStyle: {
                        width: 12,
                        color: [
                            [thresholds.warning / max, '#10b981'],
                            [thresholds.critical / max, '#f59e0b'],
                            [1, '#ef4444'],
                        ],
                    },
                },
                pointer: {
                    icon: 'triangle',
                    length: '60%',
                    width: 8,
                    offsetCenter: [0, '-10%'],
                    itemStyle: {
                        color: getColor(value),
                        shadowColor: getColor(value),
                        shadowBlur: 10,
                    },
                },
                axisTick: {
                    length: 6,
                    lineStyle: {
                        color: 'rgba(255,255,255,0.3)',
                    },
                },
                splitLine: {
                    length: 12,
                    lineStyle: {
                        width: 2,
                        color: 'rgba(255,255,255,0.4)',
                    },
                },
                axisLabel: {
                    color: 'rgba(255,255,255,0.6)',
                    fontSize: size === 'sm' ? 8 : 10,
                    distance: 15,
                },
                title: {
                    show: !!title,
                    offsetCenter: [0, '70%'],
                    fontSize: size === 'sm' ? 10 : 12,
                    color: 'rgba(255,255,255,0.6)',
                    fontWeight: 500,
                },
                detail: {
                    valueAnimation: true,
                    fontSize: size === 'sm' ? 18 : size === 'md' ? 24 : 32,
                    fontWeight: 700,
                    offsetCenter: [0, '30%'],
                    color: getColor(value),
                    formatter: `{value}${unit}`,
                },
                data: [{ value, name: title }],
            },
        ],
    }), [value, title, min, max, unit, thresholds, size, getColor]);

    return (
        <div className={`relative ${className}`}>
            <ReactECharts
                option={option}
                style={{ height, width: height }}
                opts={{ renderer: 'canvas' }}
            />
        </div>
    );
}

export default GaugeChart;
