'use client';

/**
 * [ENTERPRISE] Timeline Chart - CNIAP Enterprise
 *
 * Event timeline visualization for:
 * - Incident history
 * - Maintenance schedule
 * - Alert timeline
 *
 * Powered by Apache ECharts
 */

import { useMemo } from 'react';
import ReactECharts from 'echarts-for-react';
import { Card } from '@/components/ui/Card';
import { Clock } from 'lucide-react';

interface TimelineEvent {
    time: string; // ISO date string
    title: string;
    type: 'info' | 'warning' | 'error' | 'success';
    description?: string;
}

interface TimelineChartProps {
    events: TimelineEvent[];
    title?: string;
    height?: number;
    className?: string;
}

const TYPE_COLORS = {
    info: 'var(--color-info)',
    warning: 'var(--color-warning)',
    error: 'var(--color-destructive)',
    success: 'var(--color-success)',
};

export function TimelineChart({
    events,
    title = 'Event Timeline',
    height = 300,
    className = '',
}: TimelineChartProps) {
    const sortedEvents = useMemo(() => {
        return [...events].sort((a, b) =>
            new Date(a.time).getTime() - new Date(b.time).getTime()
        );
    }, [events]);

    const option = useMemo(() => ({
        backgroundColor: 'transparent',
        tooltip: {
            trigger: 'item',
            backgroundColor: 'var(--color-card)',
            borderColor: 'var(--color-border)',
            borderWidth: 1,
            textStyle: { color: 'var(--color-foreground)' },
            formatter: (params: unknown) => {
                const p = params as { dataIndex: number };
                const event = sortedEvents[p.dataIndex];
                return `
                    <div style="min-width: 150px">
                        <div style="font-weight: bold; color: var(--color-foreground)">${event.title}</div>
                        <div style="color: var(--color-foreground-muted); font-size: 11px">${new Date(event.time).toLocaleString()}</div>
                        ${event.description ? `<div style="margin-top: 4px">${event.description}</div>` : ''}
                    </div>
                `;
            },
        },
        grid: {
            left: 100,
            right: 40,
            top: 20,
            bottom: 40,
        },
        xAxis: {
            type: 'time',
            axisLine: {
                lineStyle: { color: 'var(--color-border)' },
            },
            axisLabel: {
                color: 'var(--color-foreground-muted)',
                fontSize: 10,
            },
            splitLine: {
                lineStyle: { color: 'var(--color-border)' },
            },
        },
        yAxis: {
            type: 'category',
            data: ['Events'],
            axisLine: { show: false },
            axisTick: { show: false },
            axisLabel: {
                color: 'var(--color-foreground)',
                fontSize: 11,
            },
        },
        series: [
            {
                type: 'scatter',
                symbolSize: 16,
                data: sortedEvents.map((event) => ({
                    value: [event.time, 0],
                    itemStyle: {
                        color: TYPE_COLORS[event.type],
                        shadowColor: TYPE_COLORS[event.type],
                        shadowBlur: 10,
                    },
                    name: event.title,
                })),
            },
            {
                type: 'line',
                data: sortedEvents.map(event => [event.time, 0]),
                showSymbol: false,
                lineStyle: {
                    color: 'var(--color-primary)',
                    width: 2,
                },
            },
        ],
    }), [sortedEvents]);

    return (
        <Card className={`p-4 ${className}`}>
            <div className="flex items-center gap-2 mb-4">
                <Clock className="w-5 h-5 text-primary" />
                <h3 className="text-lg font-bold text-white">{title}</h3>
            </div>
            <ReactECharts
                option={option}
                style={{ height, width: '100%' }}
                opts={{ renderer: 'canvas' }}
            />
            {/* Legend */}
            <div className="flex items-center justify-center gap-4 mt-3 pt-3 border-t border-[rgba(255,255,255,0.05)]">
                {Object.entries(TYPE_COLORS).map(([type, color]) => (
                    <div key={type} className="flex items-center gap-1.5">
                        <div
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: color }}
                        />
                        <span className="text-xs text-foreground-muted capitalize">{type}</span>
                    </div>
                ))}
            </div>
        </Card>
    );
}

export default TimelineChart;
