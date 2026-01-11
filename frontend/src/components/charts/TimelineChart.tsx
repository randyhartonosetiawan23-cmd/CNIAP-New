'use client';

/**
 * [ENTERPRISE] Timeline Chart - Campus NMS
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
import { GlassCard } from '@/components/ui/GlassCard';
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
    info: '#6366f1',
    warning: '#f59e0b',
    error: '#ef4444',
    success: '#10b981',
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
            backgroundColor: 'rgba(10, 10, 20, 0.95)',
            borderColor: 'rgba(99, 102, 241, 0.3)',
            borderWidth: 1,
            textStyle: { color: '#fff' },
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            formatter: (params: any) => {
                const event = sortedEvents[params.dataIndex];
                return `
                    <div style="min-width: 150px">
                        <div style="font-weight: bold">${event.title}</div>
                        <div style="color: #94a3b8; font-size: 11px">${new Date(event.time).toLocaleString()}</div>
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
                lineStyle: { color: 'rgba(255,255,255,0.1)' },
            },
            axisLabel: {
                color: 'rgba(255,255,255,0.6)',
                fontSize: 10,
            },
            splitLine: {
                lineStyle: { color: 'rgba(255,255,255,0.05)' },
            },
        },
        yAxis: {
            type: 'category',
            data: ['Events'],
            axisLine: { show: false },
            axisTick: { show: false },
            axisLabel: {
                color: '#fff',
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
                    color: 'rgba(99, 102, 241, 0.3)',
                    width: 2,
                },
            },
        ],
    }), [sortedEvents]);

    return (
        <GlassCard className={`p-4 ${className}`}>
            <div className="flex items-center gap-2 mb-4">
                <Clock className="w-5 h-5 text-indigo-400" />
                <h3 className="text-lg font-bold text-white">{title}</h3>
            </div>
            <ReactECharts
                option={option}
                style={{ height, width: '100%' }}
                opts={{ renderer: 'canvas' }}
            />
            {/* Legend */}
            <div className="flex items-center justify-center gap-4 mt-3 pt-3 border-t border-white/5">
                {Object.entries(TYPE_COLORS).map(([type, color]) => (
                    <div key={type} className="flex items-center gap-1.5">
                        <div
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: color }}
                        />
                        <span className="text-xs text-gray-400 capitalize">{type}</span>
                    </div>
                ))}
            </div>
        </GlassCard>
    );
}

// Demo data
export function generateDemoTimelineEvents(): TimelineEvent[] {
    const now = new Date();
    return [
        {
            time: new Date(now.getTime() - 3600000 * 5).toISOString(),
            title: 'Router Reboot',
            type: 'warning',
            description: 'Scheduled maintenance',
        },
        {
            time: new Date(now.getTime() - 3600000 * 4).toISOString(),
            title: 'Service Restored',
            type: 'success',
            description: 'All systems operational',
        },
        {
            time: new Date(now.getTime() - 3600000 * 3).toISOString(),
            title: 'High Traffic Alert',
            type: 'info',
            description: 'Peak hours detected',
        },
        {
            time: new Date(now.getTime() - 3600000 * 2).toISOString(),
            title: 'AP Offline',
            type: 'error',
            description: 'Building C - Floor 2',
        },
        {
            time: new Date(now.getTime() - 3600000).toISOString(),
            title: 'AP Recovered',
            type: 'success',
            description: 'Automatic failover',
        },
        {
            time: now.toISOString(),
            title: 'Backup Started',
            type: 'info',
        },
    ];
}

export default TimelineChart;
