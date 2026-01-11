"use client";

import type { UsageTrend } from "@/types";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { EmptyState } from "@/components/ui/EmptyState";

const formatBytes = (bytes: number) => {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB", "TB", "PB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
};

interface TrafficTrendChartProps {
    data: UsageTrend[];
    loading?: boolean;
    height?: number;
}

export function TrafficTrendChart({ data, loading, height = 300 }: TrafficTrendChartProps) {
    if (loading) {
        return (
            <div className={`w-full bg-white/5 animate-pulse rounded-xl`} style={{ height }} />
        );
    }

    if (!data || data.length === 0) {
        return (
            <div style={{ height }}>
                <EmptyState
                    type="no-traffic"
                    title="No Traffic Trend"
                    description="No traffic data recorded for the selected period."
                    hint="Check if NAS accounting is enabled or try a different time range."
                    className="h-full"
                />
            </div>
        );
    }

    return (
        <div style={{ height }} className="w-full mt-4">
            <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data}>
                    <defs>
                        <linearGradient id="colorBytes" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#6366F1" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="#6366F1" stopOpacity={0} />
                        </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                    <XAxis
                        dataKey="time_bucket"
                        stroke="#52525B"
                        fontSize={12}
                        tickLine={false}
                        axisLine={false}
                    />
                    <YAxis
                        stroke="#52525B"
                        fontSize={12}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(val) => formatBytes(val)}
                    />
                    <Tooltip
                        contentStyle={{
                            backgroundColor: "rgba(10, 10, 16, 0.8)",
                            borderColor: "rgba(255,255,255,0.1)",
                            borderRadius: "8px",
                            backdropFilter: "blur(8px)",
                            boxShadow: "0 4px 20px rgba(0,0,0,0.5)",
                            padding: "8px 12px"
                        }}
                        itemStyle={{ color: "#fff", fontSize: "12px", fontWeight: 500 }}
                        formatter={(val) => [formatBytes(typeof val === 'number' ? val : 0), "Total Traffic"] as [string, string]}
                        labelStyle={{ color: "#a1a1aa", fontSize: "11px", marginBottom: "4px" }}
                        cursor={{ stroke: '#6366F1', strokeWidth: 1, strokeDasharray: '4 4' }}
                    />
                    <Area
                        type="monotone"
                        dataKey="total_bytes"
                        stroke="#6366F1"
                        strokeWidth={3}
                        fillOpacity={1}
                        fill="url(#colorBytes)"
                        activeDot={{ r: 6, strokeWidth: 0 }}
                    />
                </AreaChart>
            </ResponsiveContainer>
        </div>
    );
}
