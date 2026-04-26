"use client";

import React, { useMemo, useState } from 'react';
import ReactECharts from 'echarts-for-react';
import { useTheme } from 'next-themes';
import { BaseWidget } from "@/components/widgets/base/BaseWidget";
import type { BaseWidgetProps } from "@/types/widget-base";
import { useTrafficHeatmap } from '@/hooks/useTrafficData';
import { Calendar, Clock } from 'lucide-react';
import { WidgetStates } from '@/components/widgets/states/WidgetStates';

const hours24 = Array.from({ length: 24 }, (_, i) => `${i}:00`);
const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

interface RangeSelectorProps {
    timeRange: number;
    onRangeChange: (range: number) => void;
}

const RangeSelector = ({ timeRange, onRangeChange }: RangeSelectorProps) => (
    <div className="flex bg-zinc-900/50 backdrop-blur-sm rounded-md p-0.5 border border-[rgba(255,255,255,0.05)]">
        <button
            onClick={() => onRangeChange(24)}
            className={`flex items-center gap-1.5 px-2 py-1 rounded text-[10px] font-medium transition-all ${timeRange === 24
                ? "bg-[rgba(255,255,255,0.1)] text-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.2)]"
                : "text-zinc-500 hover:text-zinc-300"
                }`}
        >
            <Clock className="w-3 h-3" />
            24H
        </button>
        <button
            onClick={() => onRangeChange(168)}
            className={`flex items-center gap-1.5 px-2 py-1 rounded text-[10px] font-medium transition-all ${timeRange === 168
                ? "bg-[rgba(255,255,255,0.1)] text-fuchsia-400 shadow-[0_0_10px_rgba(232,121,249,0.2)]"
                : "text-zinc-500 hover:text-zinc-300"
                }`}
        >
            <Calendar className="w-3 h-3" />
            7D
        </button>
    </div>
);

export default function TrafficHeatmapWidget(props: BaseWidgetProps) {
    const { theme } = useTheme();
    const isDark = theme === 'dark' || theme === 'midnight';
    const [timeRange, setTimeRange] = useState<number>(168); // 168h = 7d, 24h = 1d

    // Fetch Real Data
    const { data: trendData, isLoading } = useTrafficHeatmap(timeRange);

    // Transform Data
    const formattedData = useMemo(() => {
        if (!trendData || !Array.isArray(trendData)) return [];

        const map = new Map<string, number>();

        trendData.forEach(point => {
            const date = new Date(point.timestamp || new Date());
            let dayIdx = date.getDay() - 1;
            if (dayIdx === -1) dayIdx = 6;

            const hourIdx = date.getHours();
            const key = `${dayIdx}-${hourIdx}`;

            const current = map.get(key) || 0;
            const bytes = typeof point.bytes_in === 'number' ? point.bytes_in + point.bytes_out : 0;
            map.set(key, Math.max(current, bytes));
        });

        // Normalize
        let maxVal = 0;
        map.forEach(val => { if (val > maxVal) maxVal = val; });

        const result = [];
        for (let d = 0; d < 7; d++) {
            for (let h = 0; h < 24; h++) {
                const val = map.get(`${d}-${h}`) || 0;
                const score = maxVal > 0 ? Math.floor((val / maxVal) * 100) : 0;
                result.push([h, d, score]);
            }
        }
        return result;

    }, [trendData]);

    const option = useMemo(() => ({
        tooltip: {
            position: 'top',
            formatter: (params: unknown) => {
                const p = params as { value: [number, number, number]; color: string };
                return `
                    <div style="font-family: monospace; padding: 4px;">
                        <div style="font-weight: bold; color: var(--color-foreground); margin-bottom: 4px;">
                            ${days[p.value[1]]} ${hours24[p.value[0]]}
                        </div>
                        <div style="display: flex; align-items: center; gap: 8px;">
                             <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background-color:${p.color}"></span>
                             <span style="color: var(--color-foreground-muted)">Intensity:</span>
                             <span style="color: var(--color-foreground); font-weight: bold;">${p.value[2]}%</span>
                        </div>
                    </div>
                `;
            },
            backgroundColor: 'var(--color-card)',
            borderColor: 'var(--color-border)',
            borderWidth: 1,
            borderRadius: 8,
            padding: 8,
            textStyle: { color: 'var(--color-foreground)' },
            extraCssText: 'backdrop-filter: blur(8px); box-shadow: 0 4px 20px rgba(0,0,0,0.5);'
        },
        grid: {
            height: '75%',
            top: '5%',
            bottom: '15%',
            left: '8%',
            right: '2%'
        },
        xAxis: {
            type: 'category',
            data: hours24,
            splitArea: {
                show: true,
                areaStyle: {
                    color: 'rgba(255,255,255,0.01)'
                }
            },
            axisLine: { show: false },
            axisTick: { show: false },
            axisLabel: {
                color: 'var(--color-foreground-muted)',
                fontSize: 9,
                interval: 2,
                fontFamily: 'monospace'
            }
        },
        yAxis: {
            type: 'category',
            data: days,
            splitArea: { show: false },
            axisLine: { show: false },
            axisTick: { show: false },
            axisLabel: {
                color: 'var(--color-foreground-muted)',
                fontSize: 9,
                fontFamily: 'monospace'
            }
        },
        visualMap: {
            min: 0,
            max: 100,
            calculable: true,
            orient: 'horizontal',
            left: 'center',
            bottom: '0%',
            itemWidth: 10,
            itemHeight: 100,
            textStyle: { color: 'var(--color-foreground-muted)', fontSize: 9 },
            // CYBERPUNK PALETTE: Deep Blue -> Cyan -> Violet -> Hot Pink
            inRange: {
                color: ['#0f172a', '#0891b2', '#7c3aed', '#ec4899']
            }
        },
        series: [{
            name: 'Traffic Density',
            type: 'heatmap',
            data: formattedData,
            label: { show: false },
            itemStyle: {
                borderColor: '#000',
                borderWidth: 1,
                borderRadius: 2
            },
            emphasis: {
                itemStyle: {
                    shadowBlur: 10,
                    shadowColor: 'rgba(255, 255, 255, 0.2)',
                    borderColor: '#fff',
                    borderWidth: 1
                }
            }
        }]
    }), [formattedData]);

    // Enhanced state with error and empty handling
    const widgetState = useMemo(() => {
        if (isLoading) return { status: 'loading' as const };
        if (!trendData || trendData.length === 0) return { status: 'empty' as const };
        return { status: 'idle' as const, lastUpdated: new Date() };
    }, [isLoading, trendData]);

    return (
        <BaseWidget
            {...props}
            title={props.config?.title || "Traffic Density Heatmap"}
            config={{
                ...props.config,
                description: `${timeRange === 24 ? 'Last 24 Hours' : 'Last 7 Days'} • Network Flow Patterns`
            } as any /* eslint-disable-line @typescript-eslint/no-explicit-any */}
            action={<RangeSelector timeRange={timeRange} onRangeChange={setTimeRange} />}
            contentClassName="p-0 bg-transparent"
            state={widgetState}
        >
            <div className="flex-1 w-full h-[300px] relative">
                {isLoading ? (
                    <WidgetStates.Loading
                        variant="spinner"
                        message="Analyzing flow patterns"
                        subMessage={`Processing ${timeRange}h of traffic data...`}
                    />
                ) : !trendData || trendData.length === 0 ? (
                    <WidgetStates.NoTraffic />
                ) : formattedData.length === 0 ? (
                    <WidgetStates.Empty
                        title="Unable to generate heatmap"
                        message="Data is incomplete or incompatible for this range."
                        help="Try a shorter range or verify collection format."
                    />
                ) : (
                    <ReactECharts
                        option={option}
                        style={{ height: '100%', width: '100%' }}
                        theme={isDark ? 'dark' : undefined}
                        opts={{ renderer: 'canvas' }}
                        notMerge={true}
                        lazyUpdate={true}
                    />
                )}
            </div>
        </BaseWidget >
    );
}
