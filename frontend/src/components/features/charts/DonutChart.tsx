"use client";

import { Card } from "@/components/ui/Card";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from "recharts";
import { ChartContainer } from "@/components/ui/ChartContainer";

export interface DonutChartProps {
    data: Array<{ name: string; value: number; color?: string }>;
    title?: string;
    height?: number;
    innerRadius?: number;
    outerRadius?: number;
    showLegend?: boolean;
}

const DEFAULT_COLORS = [
    "#6366f1", // Indigo
    "#22d3ee", // Cyan
    "#10b981", // Emerald
    "#f59e0b", // Amber
    "#ef4444", // Red
    "#8b5cf6", // Violet
    "#ec4899", // Pink
    "#14b8a6", // Teal
];

interface DonutTooltipProps {
    active?: boolean;
    payload?: Array<{
        name: string;
        value: number;
        color: string;
    }>;
    total: number;
}

const DonutTooltip = ({ active, payload, total }: DonutTooltipProps) => {
    if (!active || !payload || payload.length === 0) return null;
    
    const entry = payload[0];
    const percentage = total ? ((Number(entry.value) / total) * 100).toFixed(1) : '0.0';

    return (
        <div className="rounded-lg border border-border/40 bg-background/90 px-3 py-2 text-xs shadow-xl backdrop-blur">
            <div className="flex items-center gap-2 text-[11px] text-foreground-muted">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
                <span className="font-semibold text-foreground">{entry.name}</span>
            </div>
            <div className="mt-1 text-[11px] text-foreground">
                {entry.value?.toLocaleString()} <span className="text-foreground-muted">({percentage}%)</span>
            </div>
        </div>
    );
};

export function DonutChart({
    data,
    title,
    height = 300,
    innerRadius = 60,
    outerRadius = 100,
    showLegend = true,
}: DonutChartProps) {
    const dataWithColors = data.map((item, idx) => ({
        ...item,
        color: item.color || DEFAULT_COLORS[idx % DEFAULT_COLORS.length],
    }));

    const total = data.reduce((acc, item) => acc + item.value, 0);

    return (
        <Card className="p-6">
            {title && (
                <h3 className="text-lg font-semibold text-white mb-4">{title}</h3>
            )}
            <ChartContainer height={height}>
                <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                        <Pie
                            data={dataWithColors}
                            cx="50%"
                            cy="50%"
                            innerRadius={innerRadius}
                            outerRadius={outerRadius}
                            paddingAngle={2}
                            dataKey="value"
                            stroke="transparent"
                        >
                            {dataWithColors.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={entry.color} />
                            ))}
                        </Pie>
                        <Tooltip
                            content={<DonutTooltip total={total} />}
                        />
                        {showLegend && (
                            <Legend
                                verticalAlign="bottom"
                                height={36}
                                iconType="circle"
                                iconSize={8}
                                formatter={(value, entry) => (
                                    <span className="text-sm font-medium" style={{ color: entry?.color }}>
                                        {value}
                                    </span>
                                )}
                            />
                        )}
                    </PieChart>
                </ResponsiveContainer>
            </ChartContainer>
            {/* Center Label */}
            <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 text-center pointer-events-none" style={{ marginTop: title ? '20px' : '0' }}>
                <div className="text-2xl font-bold text-white">{total.toLocaleString()}</div>
                <div className="text-xs text-muted-foreground">Total</div>
            </div>
        </Card>
    );
}
