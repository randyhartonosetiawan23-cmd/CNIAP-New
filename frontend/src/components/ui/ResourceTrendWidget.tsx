"use client";

import { cn } from "@/lib/utils";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

interface DataPoint {
    time: string;
    value: number;
}

interface ResourceTrendWidgetProps {
    data: DataPoint[];
    type: "cpu" | "memory" | "disk";
    title?: string;
    className?: string;
}

export function ResourceTrendWidget({ data, type, title, className }: ResourceTrendWidgetProps) {
    const config = {
        cpu: {
            color: "var(--color-primary)",
            gradientFrom: "var(--color-primary)",
            gradientTo: "var(--color-primary-glow)",
            label: "CPU Usage",
            unit: "%"
        },
        memory: {
            color: "var(--color-success)",
            gradientFrom: "var(--color-success)",
            gradientTo: "rgba(16, 185, 129, 0.2)",
            label: "Memory Usage",
            unit: "%"
        },
        disk: {
            color: "var(--color-accent)",
            gradientFrom: "var(--color-accent)",
            gradientTo: "rgba(6, 182, 212, 0.2)",
            label: "Disk I/O",
            unit: "MB/s"
        }
    };

    const { color, gradientFrom, gradientTo, label, unit } = config[type];

    return (
        <div className={cn("relative w-full h-full", className)}>
            <div className="flex items-center justify-between mb-4">
                <div>
                    <h3 className="text-sm font-semibold" style={{ color: "var(--color-foreground)" }}>{title || label}</h3>
                    <p className="text-xs" style={{ color: "var(--color-foreground-muted)" }}>Real-time Utilization</p>
                </div>
                <div className="flex items-center gap-2">
                    <span className="text-2xl font-bold" style={{ color }}>
                        {data[data.length - 1]?.value ?? 0}{unit}
                    </span>
                </div>
            </div>

            <div className="h-[200px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data}>
                        <defs>
                            <linearGradient id={`gradient-${type}`} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor={gradientFrom} stopOpacity={0.3} />
                                <stop offset="95%" stopColor={gradientTo} stopOpacity={0} />
                            </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
                        <XAxis
                            dataKey="time"
                            stroke="var(--color-foreground-muted)"
                            fontSize={10}
                            tickLine={false}
                            axisLine={false}
                        />
                        <YAxis
                            stroke="var(--color-foreground-muted)"
                            fontSize={10}
                            tickLine={false}
                            axisLine={false}
                            unit={unit}
                        />
                        <Tooltip
                            contentStyle={{
                                backgroundColor: "var(--color-card)",
                                border: "1px solid var(--color-border)",
                                borderRadius: "8px",
                                color: "var(--color-foreground)",
                                backdropFilter: "blur(8px)"
                            }}
                            itemStyle={{ color: color }}
                        />
                        <Area
                            type="monotone"
                            dataKey="value"
                            stroke={color}
                            strokeWidth={2}
                            fill={`url(#gradient-${type})`}
                            isAnimationActive={true}
                            animationDuration={1500}
                            animationEasing="ease-out"
                        />
                    </AreaChart>
                </ResponsiveContainer>
            </div>
        </div>
    );
}
