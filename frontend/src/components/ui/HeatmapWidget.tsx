'use client';

/**
 * [ENTERPRISE] Heatmap Widget - Campus NMS
 * 
 * Traffic/activity heatmap visualization:
 * - Time-based (hours x days)
 * - Source-based (IPs x hours)
 * - Custom dimensions
 */

import { useMemo } from 'react';
import { GlassCard } from './GlassCard';
// Skeleton removed - not used in this component
import { InfoTooltip } from './tooltip';
import { Activity } from 'lucide-react';

interface HeatmapData {
    x: string | number;
    y: string | number;
    value: number;
}

interface HeatmapWidgetProps {
    data: HeatmapData[];
    xLabels?: string[];
    yLabels?: string[];
    title?: string;
    valueLabel?: string;
    colorScale?: 'blue' | 'green' | 'red' | 'purple';
    height?: number;
    className?: string;
}

const COLOR_SCALES = {
    blue: ['#0c4a6e', '#0369a1', '#0284c7', '#0ea5e9', '#38bdf8', '#7dd3fc'],
    green: ['#14532d', '#166534', '#15803d', '#22c55e', '#4ade80', '#86efac'],
    red: ['#450a0a', '#7f1d1d', '#b91c1c', '#ef4444', '#f87171', '#fca5a5'],
    purple: ['#3b0764', '#581c87', '#7c3aed', '#8b5cf6', '#a78bfa', '#c4b5fd'],
};

export function HeatmapWidget({
    data,
    xLabels,
    yLabels,
    title = 'Activity Heatmap',
    valueLabel = 'Value',
    colorScale = 'blue',
    height = 300,
    className = '',
}: HeatmapWidgetProps) {
    // Derive unique labels if not provided
    const { xKeys, yKeys, matrix, maxValue } = useMemo(() => {
        const xSet = new Set<string>();
        const ySet = new Set<string>();
        const map = new Map<string, number>();
        let max = 0;

        data.forEach(d => {
            const xKey = String(d.x);
            const yKey = String(d.y);
            xSet.add(xKey);
            ySet.add(yKey);
            map.set(`${xKey}-${yKey}`, d.value);
            if (d.value > max) max = d.value;
        });

        return {
            xKeys: xLabels || Array.from(xSet).sort(),
            yKeys: yLabels || Array.from(ySet).sort(),
            matrix: map,
            maxValue: max,
        };
    }, [data, xLabels, yLabels]);

    const getColor = (value: number): string => {
        if (maxValue === 0) return COLOR_SCALES[colorScale][0];
        const ratio = value / maxValue;
        const index = Math.min(Math.floor(ratio * COLOR_SCALES[colorScale].length), COLOR_SCALES[colorScale].length - 1);
        return COLOR_SCALES[colorScale][index];
    };

    const cellWidth = Math.max(30, Math.floor((100 - 10) / xKeys.length)); // 10% for Y labels
    const cellHeight = Math.max(20, Math.floor((height - 40) / yKeys.length)); // 40px for X labels

    return (
        <GlassCard className={`p-4 ${className}`}>
            {/* Header */}
            <div className="flex items-center gap-2 mb-4">
                <Activity className="w-5 h-5 text-indigo-400" />
                <span className="text-sm font-semibold text-white">{title}</span>
            </div>

            {/* Heatmap Grid */}
            <div className="overflow-auto" style={{ maxHeight: height }}>
                <div className="inline-block min-w-full">
                    {/* X-axis Labels */}
                    <div className="flex ml-12" style={{ marginBottom: 4 }}>
                        {xKeys.map(x => (
                            <div
                                key={x}
                                className="text-[9px] text-gray-500 text-center truncate"
                                style={{ width: cellWidth, flexShrink: 0 }}
                            >
                                {x}
                            </div>
                        ))}
                    </div>

                    {/* Rows */}
                    {yKeys.map(y => (
                        <div key={y} className="flex items-center" style={{ height: cellHeight }}>
                            {/* Y-axis Label */}
                            <div className="w-12 text-[9px] text-gray-500 text-right pr-2 truncate flex-shrink-0">
                                {y}
                            </div>
                            {/* Cells */}
                            {xKeys.map(x => {
                                const value = matrix.get(`${x}-${y}`) || 0;
                                return (
                                    <InfoTooltip
                                        key={`${x}-${y}`}
                                        title={`${x} - ${y}`}
                                        content={`${valueLabel}: ${value}`}
                                    >
                                        <div
                                            className="border border-black/20 rounded-sm cursor-pointer transition-transform hover:scale-110 hover:z-10"
                                            style={{
                                                width: cellWidth - 2,
                                                height: cellHeight - 2,
                                                backgroundColor: getColor(value),
                                                flexShrink: 0,
                                            }}
                                        />
                                    </InfoTooltip>
                                );
                            })}
                        </div>
                    ))}
                </div>
            </div>

            {/* Legend */}
            <div className="flex items-center justify-center gap-2 mt-4 pt-3 border-t border-white/5">
                <span className="text-[10px] text-gray-500">Low</span>
                <div className="flex gap-0.5">
                    {COLOR_SCALES[colorScale].map((color, i) => (
                        <div
                            key={i}
                            className="w-4 h-2 rounded-sm"
                            style={{ backgroundColor: color }}
                        />
                    ))}
                </div>
                <span className="text-[10px] text-gray-500">High</span>
            </div>
        </GlassCard>
    );
}

// Demo data generator
export function generateDemoHeatmapData(): HeatmapData[] {
    const hours = ['00', '03', '06', '09', '12', '15', '18', '21'];
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const data: HeatmapData[] = [];

    days.forEach(day => {
        hours.forEach(hour => {
            // Higher traffic during work hours on weekdays
            const isWeekday = !['Sat', 'Sun'].includes(day);
            const isWorkHour = ['09', '12', '15'].includes(hour);
            const base = isWeekday && isWorkHour ? 70 : 20;
            data.push({
                x: hour,
                y: day,
                value: Math.floor(base + Math.random() * 30),
            });
        });
    });

    return data;
}

export default HeatmapWidget;
