'use client';

/**
 * [ENTERPRISE] Bar Race Chart - Campus NMS
 *
 * Animated ranking visualization for:
 * - Top bandwidth users
 * - Most active devices
 * - Traffic by application
 *
 * Powered by Apache ECharts
 */

import { useState, useEffect, useMemo, useRef } from 'react';
import ReactECharts from 'echarts-for-react';
import { GlassCard } from '@/components/ui/GlassCard';
import { BarChart3, Play, Pause } from 'lucide-react';

interface BarRaceItem {
    name: string;
    value: number;
    color?: string;
}

interface BarRaceChartProps {
    data: BarRaceItem[];
    title?: string;
    height?: number;
    maxBars?: number;
    unit?: string;
    autoPlay?: boolean;
    className?: string;
}

const DEFAULT_COLORS = [
    '#6366f1', '#8b5cf6', '#06b6d4', '#10b981', '#f59e0b',
    '#ef4444', '#ec4899', '#14b8a6', '#f97316', '#84cc16',
];

export function BarRaceChart({
    data,
    title = 'Top Rankings',
    height = 400,
    maxBars = 10,
    unit = '',
    autoPlay = false,
    className = '',
}: BarRaceChartProps) {
    const chartRef = useRef<ReactECharts>(null);
    const [isPlaying, setIsPlaying] = useState(autoPlay);

    // Sort and limit data
    const sortedData = useMemo(() => {
        return [...data]
            .sort((a, b) => b.value - a.value)
            .slice(0, maxBars)
            .map((item, index) => ({
                ...item,
                color: item.color || DEFAULT_COLORS[index % DEFAULT_COLORS.length],
            }));
    }, [data, maxBars]);

    const option = useMemo(() => ({
        backgroundColor: 'transparent',
        grid: {
            left: 150,
            right: 80,
            top: 10,
            bottom: 10,
        },
        xAxis: {
            type: 'value',
            max: 'dataMax',
            axisLine: { show: false },
            axisTick: { show: false },
            axisLabel: {
                color: 'rgba(255,255,255,0.6)',
                fontSize: 10,
            },
            splitLine: {
                lineStyle: {
                    color: 'rgba(255,255,255,0.05)',
                },
            },
        },
        yAxis: {
            type: 'category',
            data: sortedData.map(d => d.name).reverse(),
            inverse: false,
            animationDuration: 300,
            animationDurationUpdate: 300,
            axisLine: { show: false },
            axisTick: { show: false },
            axisLabel: {
                color: '#fff',
                fontSize: 11,
                fontWeight: 500,
            },
        },
        series: [
            {
                type: 'bar',
                realtimeSort: true,
                data: sortedData.map(d => ({
                    value: d.value,
                    itemStyle: {
                        color: {
                            type: 'linear',
                            x: 0,
                            y: 0,
                            x2: 1,
                            y2: 0,
                            colorStops: [
                                { offset: 0, color: d.color + '80' },
                                { offset: 1, color: d.color },
                            ],
                        },
                        borderRadius: [0, 4, 4, 0],
                    },
                })).reverse(),
                label: {
                    show: true,
                    position: 'right',
                    color: 'rgba(255,255,255,0.8)',
                    fontSize: 11,
                    formatter: (params: { value: number }) => {
                        return `${params.value.toLocaleString()}${unit}`;
                    },
                },
                barWidth: 20,
            },
        ],
        animationDuration: 0,
        animationDurationUpdate: 500,
        animationEasing: 'linear' as const,
        animationEasingUpdate: 'linear' as const,
    }), [sortedData, unit]);

    // Auto-play animation (simulate data updates)
    useEffect(() => {
        if (!isPlaying) return;

        const interval = setInterval(() => {
            // Trigger re-render with slightly modified data
            const chart = chartRef.current?.getEchartsInstance();
            if (chart) {
                chart.setOption(option);
            }
        }, 2000);

        return () => clearInterval(interval);
    }, [isPlaying, option]);

    return (
        <GlassCard className={`p-4 ${className}`}>
            <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                    <BarChart3 className="w-5 h-5 text-indigo-400" />
                    <h3 className="text-lg font-bold text-white">{title}</h3>
                </div>
                <button
                    onClick={() => setIsPlaying(!isPlaying)}
                    className="p-2 hover:bg-white/10 rounded-lg transition-colors"
                >
                    {isPlaying ? (
                        <Pause className="w-4 h-4 text-gray-400" />
                    ) : (
                        <Play className="w-4 h-4 text-gray-400" />
                    )}
                </button>
            </div>
            <ReactECharts
                ref={chartRef}
                option={option}
                style={{ height, width: '100%' }}
                opts={{ renderer: 'canvas' }}
            />
        </GlassCard>
    );
}

// Demo data
export function generateDemoBarRaceData(): BarRaceItem[] {
    return [
        { name: 'streaming-01', value: 4520 },
        { name: 'workstation-lab', value: 3850 },
        { name: 'server-backup', value: 3200 },
        { name: 'student-dorm-a', value: 2890 },
        { name: 'library-main', value: 2450 },
        { name: 'admin-block', value: 2100 },
        { name: 'cafeteria-wifi', value: 1800 },
        { name: 'lecture-hall-1', value: 1650 },
        { name: 'faculty-office', value: 1420 },
        { name: 'guest-network', value: 980 },
    ];
}

export default BarRaceChart;
