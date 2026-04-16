"use client";

import { Card } from "@/components/ui/Card";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { ChartContainer } from "@/components/ui/ChartContainer";

export interface HorizontalBarChartProps {
    data: Array<{ name: string; value: number; color?: string }>;
    title?: string;
    height?: number;
    unit?: string;
}

const COLORS = ["#6366f1", "#22d3ee", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#14b8a6"];

const HorizontalTooltip = ({ active, payload, label, unit }: any /* eslint-disable-line @typescript-eslint/no-explicit-any */) => {
    if (!active || !payload || payload.length === 0) return null;
    const entry = payload[0];

    return (
        <div className="rounded-lg border border-border/40 bg-background/90 px-3 py-2 text-xs shadow-xl backdrop-blur">
            <div className="mb-1 text-[10px] font-semibold text-foreground">{label}</div>
            <div className="flex items-center justify-between gap-3 text-[11px]">
                <span className="flex items-center gap-2 text-foreground-muted">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
                    Traffic
                </span>
                <span className="font-semibold text-foreground">
                    {Number(entry.value).toLocaleString()}{unit}
                </span>
            </div>
        </div>
    );
};

export function HorizontalBarChart({
    data,
    title,
    height = 300,
    unit = "",
}: HorizontalBarChartProps) {
    const sortedData = [...data].sort((a, b) => b.value - a.value).slice(0, 10);

    return (
        <Card className="p-6">
            {title && (
                <h3 className="text-lg font-semibold text-white mb-4">{title}</h3>
            )}
            <ChartContainer height={height}>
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
                            content={<HorizontalTooltip unit={unit} />}
                        />
                        <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                            {sortedData.map((_, index) => (
                                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                        </Bar>
                    </BarChart>
                </ResponsiveContainer>
            </ChartContainer>
        </Card>
    );
}
