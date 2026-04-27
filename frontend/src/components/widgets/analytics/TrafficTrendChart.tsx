"use client";

import React, { useMemo, useState } from "react";
import { ArrowDownCircle, ArrowUpCircle } from "lucide-react";
import { LineChart } from "@/components/charts/EnhancedCharts";
import type { LineChartData } from "@/components/charts/EnhancedCharts";
import { useWidgetData } from "@/hooks/useWidgetData";
import { apiFetch } from "@/lib/api-client";
import { WidgetStates } from "@/components/widgets/states/WidgetStates";

interface TrafficTrendPoint {
    time: string;
    upload_bytes: number;
    download_bytes: number;
    session_count: number;
}

export interface TrafficTrendChartProps {
    nasIp?: string;
    username?: string;
    title?: string;
    height?: number;
}

const COLOR_SCHEMES = {
    blue: { primary: '#22d3ee', secondary: '#3b82f6', bgPrimary: 'rgba(34,211,238,0.12)', bgSecondary: 'rgba(59,130,246,0.12)' },
};

function formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

export function TrafficTrendChart({ nasIp, username, title = "Traffic Trend", height = 320 }: TrafficTrendChartProps) {
    const [interval, setInterval] = useState<"1h" | "1d" | "1w" | "1mo">("1d");

    const startEnd = useMemo(() => {
        const end = new Date();
        const start = new Date();
        if (interval === "1h") start.setDate(start.getDate() - 1); // last 24 hours
        if (interval === "1d") start.setDate(start.getDate() - 30); // last 30 days
        if (interval === "1w") start.setMonth(start.getMonth() - 3); // last 3 months
        if (interval === "1mo") start.setFullYear(start.getFullYear() - 1); // last year
        return { start: start.toISOString(), end: end.toISOString() };
    }, [interval]);

    const queryParams = new URLSearchParams({
        start_time: startEnd.start,
        end_time: startEnd.end,
        interval,
    });
    if (nasIp) queryParams.append("nas_ip", nasIp);
    if (username) queryParams.append("username", username);

    const { data, isLoading } = useWidgetData<TrafficTrendPoint[]>({
        fetchFn: () => apiFetch<TrafficTrendPoint[]>(`/analytics/traffic/trend?${queryParams.toString()}`),
        refreshInterval: 60,
        queryKey: ["traffic-trend", nasIp || "all", username || "all", interval],
    });

    const palette = COLOR_SCHEMES.blue;

    const { chartData, xAxisData, totalDown, totalUp } = useMemo(() => {
        if (!data || data.length === 0) {
            return { chartData: [], xAxisData: [], totalDown: 0, totalUp: 0 };
        }

        let td = 0;
        let tu = 0;
        const downloadData = data.map(d => { td += d.download_bytes; return d.download_bytes; });
        const uploadData = data.map(d => { tu += d.upload_bytes; return d.upload_bytes; });
        
        const timestamps = data.map(d => {
            const date = new Date(d.time);
            if (interval === "1h") return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            return date.toLocaleDateString();
        });

        return {
            chartData: [
                {
                    name: '↓ Download',
                    data: downloadData,
                    smooth: true,
                    areaStyle: true,
                    color: palette.primary,
                },
                {
                    name: '↑ Upload',
                    data: uploadData,
                    smooth: true,
                    areaStyle: true,
                    color: palette.secondary,
                },
            ] as LineChartData[],
            xAxisData: timestamps,
            totalDown: td,
            totalUp: tu,
        };
    }, [data, interval, palette]);

    return (
        <div className="rounded-xl border bg-card text-card-foreground shadow-sm flex flex-col h-full">
            <div className="p-6 flex flex-row items-center justify-between pb-2">
                <h3 className="tracking-tight text-sm font-medium">{title}</h3>
                <div className="flex gap-2">
                    {(["1h", "1d", "1w", "1mo"] as const).map(i => (
                        <button
                            key={i}
                            onClick={() => setInterval(i)}
                            className={`px-3 py-1 text-xs rounded-md ${interval === i ? 'bg-primary text-primary-foreground' : 'bg-muted hover:bg-muted/80'}`}
                        >
                            {i.toUpperCase()}
                        </button>
                    ))}
                </div>
            </div>
            
            <div className="p-6 pt-0 flex-1 flex flex-col">
                {isLoading && !data ? (
                    <div className="flex-1 flex items-center justify-center min-h-[300px]"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>
                ) : data && data.length > 0 ? (
                    <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-3 mt-2">
                            <div className="flex items-center gap-3 p-3 rounded-lg" style={{ backgroundColor: palette.bgPrimary, border: `1px solid ${palette.bgPrimary}` }}>
                                <ArrowDownCircle className="w-8 h-8" style={{ color: palette.primary }} />
                                <div>
                                    <p className="text-xs text-muted-foreground uppercase tracking-wider">Total Download</p>
                                    <p className="text-xl font-bold" style={{ color: palette.primary }}>
                                        {formatBytes(totalDown)}
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center gap-3 p-3 rounded-lg" style={{ backgroundColor: palette.bgSecondary, border: `1px solid ${palette.bgSecondary}` }}>
                                <ArrowUpCircle className="w-8 h-8" style={{ color: palette.secondary }} />
                                <div>
                                    <p className="text-xs text-muted-foreground uppercase tracking-wider">Total Upload</p>
                                    <p className="text-xl font-bold" style={{ color: palette.secondary }}>
                                        {formatBytes(totalUp)}
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="mt-4">
                            <LineChart
                                data={chartData}
                                xAxis={xAxisData}
                                title=""
                                subtitle=""
                                height={height}
                                showLegend={true}
                                showGrid={true}
                                valueFormatter={(val: number) => formatBytes(val)}
                            />
                        </div>
                    </div>
                ) : (
                    <div className="h-64">
                        <WidgetStates.Empty title="No traffic data" message="No accounting data found for this period." />
                    </div>
                )}
            </div>
        </div>
    );
}

export default TrafficTrendChart;
