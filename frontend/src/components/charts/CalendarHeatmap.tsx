'use client';

/**
 * [ENTERPRISE] Calendar Heatmap - Campus NMS
 *
 * Time-based activity visualization for:
 * - Login patterns
 * - Traffic intensity over time
 * - Incident frequency
 *
 * Powered by Apache ECharts
 */

import { useMemo } from 'react';
import ReactECharts from 'echarts-for-react';
import { GlassCard } from '@/components/ui/GlassCard';
import { Calendar } from 'lucide-react';

interface CalendarDataPoint {
    date: string; // YYYY-MM-DD
    value: number;
}

interface CalendarHeatmapProps {
    data: CalendarDataPoint[];
    title?: string;
    year?: number;
    height?: number;
    colorRange?: [string, string];
    className?: string;
}

export function CalendarHeatmap({
    data,
    title = 'Activity Heatmap',
    year = new Date().getFullYear(),
    height = 200,
    colorRange = ['#1e1b4b', '#6366f1'],
    className = '',
}: CalendarHeatmapProps) {
    const maxValue = useMemo(() => {
        return Math.max(...data.map(d => d.value), 1);
    }, [data]);

    const option = useMemo(() => ({
        backgroundColor: 'transparent',
        tooltip: {
            trigger: 'item',
            backgroundColor: 'rgba(10, 10, 20, 0.95)',
            borderColor: 'rgba(99, 102, 241, 0.3)',
            borderWidth: 1,
            textStyle: { color: '#fff' },
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            formatter: (params: any) => {
                return `<b>${params.value[0]}</b><br/>Activity: ${params.value[1]}`;
            },
        },
        visualMap: {
            show: true,
            min: 0,
            max: maxValue,
            orient: 'horizontal',
            left: 'center',
            bottom: 0,
            inRange: {
                color: colorRange,
            },
            textStyle: {
                color: 'rgba(255,255,255,0.6)',
                fontSize: 10,
            },
        },
        calendar: {
            top: 40,
            left: 40,
            right: 40,
            cellSize: ['auto', 13],
            range: year.toString(),
            itemStyle: {
                borderWidth: 0.5,
                borderColor: 'rgba(255,255,255,0.1)',
            },
            yearLabel: {
                show: true,
                color: '#fff',
                fontSize: 14,
                fontWeight: 600,
            },
            monthLabel: {
                color: 'rgba(255,255,255,0.6)',
                fontSize: 10,
            },
            dayLabel: {
                color: 'rgba(255,255,255,0.4)',
                fontSize: 10,
                firstDay: 1, // Monday first
            },
            splitLine: {
                show: true,
                lineStyle: {
                    color: 'rgba(255,255,255,0.1)',
                    width: 1,
                },
            },
        },
        series: [
            {
                type: 'heatmap',
                coordinateSystem: 'calendar',
                data: data.map(d => [d.date, d.value]),
            },
        ],
    }), [data, year, maxValue, colorRange]);

    return (
        <GlassCard className={`p-4 ${className}`}>
            <div className="flex items-center gap-2 mb-2">
                <Calendar className="w-5 h-5 text-indigo-400" />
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

// Demo data generator
export function generateDemoCalendarData(year: number = new Date().getFullYear()): CalendarDataPoint[] {
    const data: CalendarDataPoint[] = [];
    const startDate = new Date(year, 0, 1);
    const endDate = new Date(year, 11, 31);

    for (let d = startDate; d <= endDate; d.setDate(d.getDate() + 1)) {
        const dayOfWeek = d.getDay();
        // Simulate higher activity on weekdays
        const baseValue = dayOfWeek === 0 || dayOfWeek === 6 ? 20 : 60;
        const value = Math.floor(baseValue + Math.random() * 40);

        data.push({
            date: d.toISOString().split('T')[0],
            value,
        });
    }

    return data;
}

export default CalendarHeatmap;
