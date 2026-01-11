"use client";

import { GlassCard } from "@/components/ui/GlassCard";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from "recharts";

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
        <GlassCard className="p-6">
            {title && (
                <h3 className="text-lg font-semibold text-white mb-4">{title}</h3>
            )}
            <div style={{ height }}>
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
                            contentStyle={{
                                backgroundColor: "rgba(0, 0, 0, 0.8)",
                                border: "1px solid rgba(255, 255, 255, 0.1)",
                                borderRadius: "8px",
                            }}
                            formatter={(value, name) => [
                                `${(value as number).toLocaleString()} (${(((value as number) / total) * 100).toFixed(1)}%)`,
                                name as string,
                            ]}
                        />
                        {showLegend && (
                            <Legend
                                verticalAlign="bottom"
                                height={36}
                                formatter={(value) => (
                                    <span className="text-gray-300 text-sm">{value}</span>
                                )}
                            />
                        )}
                    </PieChart>
                </ResponsiveContainer>
            </div>
            {/* Center Label */}
            <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 text-center pointer-events-none" style={{ marginTop: title ? '20px' : '0' }}>
                <div className="text-2xl font-bold text-white">{total.toLocaleString()}</div>
                <div className="text-xs text-muted-foreground">Total</div>
            </div>
        </GlassCard>
    );
}
