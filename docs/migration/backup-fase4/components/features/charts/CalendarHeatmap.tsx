'use client';

/**
 * [ENTERPRISE] Calendar Heatmap - CNIAP Enterprise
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
import { Card } from '@/components/ui/Card';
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
    colorRange = ['var(--color-surface-2)', 'var(--color-primary)'],
    className = '',
}: CalendarHeatmapProps) {
    const maxValue = useMemo(() => {
        return Math.max(...data.map(d => d.value), 1);
    }, [data]);

    const option = useMemo(() => ({
        backgroundColor: 'transparent',
        tooltip: {
            trigger: 'item',
            backgroundColor: 'var(--color-card)',
            borderColor: 'var(--color-border)',
            borderWidth: 1,
            textStyle: { color: 'var(--color-foreground)' },
            formatter: (params: unknown) => {
                const p = params as { value: [string, number] };
                return `<b>${p.value[0]}</b><br/>Activity: ${p.value[1]}`;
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
                color: 'var(--color-foreground-muted)',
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
                borderColor: 'var(--color-border)',
            },
            yearLabel: {
                show: true,
                color: 'var(--color-foreground)',
                fontSize: 14,
                fontWeight: 600,
            },
            monthLabel: {
                color: 'var(--color-foreground-muted)',
                fontSize: 10,
            },
            dayLabel: {
                color: 'var(--color-foreground-muted)',
                fontSize: 10,
                firstDay: 1, // Monday first
            },
            splitLine: {
                show: true,
                lineStyle: {
                    color: 'var(--color-border)',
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
        <Card className={`p-4 ${className}`}>
            <div className="flex items-center gap-2 mb-2">
                <Calendar className="w-5 h-5 text-primary" />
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

export default CalendarHeatmap;
