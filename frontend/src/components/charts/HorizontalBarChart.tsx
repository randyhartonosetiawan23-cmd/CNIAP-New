"use client";

import { GlassCard } from "@/components/ui/GlassCard";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";

export interface HorizontalBarChartProps {
    data: Array<{ name: string; value: number; color?: string }>;
    title?: string;
    height?: number;
    unit?: string;
}

const COLORS = ["#6366f1", "#22d3ee", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#14b8a6"];

export function HorizontalBarChart({
    data,
    title,
    height = 300,
    unit = "",
}: HorizontalBarChartProps) {
    const sortedData = [...data].sort((a, b) => b.value - a.value).slice(0, 10);

    return (
        <GlassCard className="p-6">
            {title && (
                <h3 className="text-lg font-semibold text-white mb-4">{title}</h3>
            )}
            <div style={{ height }}>
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                        data={sortedData}
                        layout="vertical"
                        margin={{ top: 5, right: 30, left: 80, bottom: 5 }}
                    >
                        <XAxis
                            type="number"
                            stroke="#6b7280"
                            tick={{ fill: "#9ca3af", fontSize: 12 }}
                            tickFormatter={(value) => `${value.toLocaleString()}${unit}`}
                        />
                        <YAxis
                            type="category"
                            dataKey="name"
                            stroke="#6b7280"
                            tick={{ fill: "#d1d5db", fontSize: 12 }}
                            width={75}
                        />
                        <Tooltip
                            contentStyle={{
                                backgroundColor: "rgba(0, 0, 0, 0.8)",
                                border: "1px solid rgba(255, 255, 255, 0.1)",
                                borderRadius: "8px",
                            }}
                            formatter={(value) => [`${(value as number).toLocaleString()}${unit}`, "Traffic"]}
                        />
                        <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                            {sortedData.map((_, index) => (
                                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                        </Bar>
                    </BarChart>
                </ResponsiveContainer>
            </div>
        </GlassCard>
    );
}
