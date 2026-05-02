"use client";

import React, { useMemo, useState } from "react";
import { ArrowDownCircle, ArrowUpCircle } from "lucide-react";
import { LineChart } from "@/components/charts/EnhancedCharts";
import type { LineChartData } from "@/components/charts/EnhancedCharts";
import { useNetworkUsageTrends } from "@/hooks/useRadiusData";
import { WidgetStates } from "@/components/widgets/states/WidgetStates";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/Card";

export interface TrafficTrendChartProps {
    nasIp?: string;
    username?: string;
    groupName?: string;
    title?: string;
    height?: number;
    granularity?: "hour" | "day" | "week" | "month";
    onGranularityChange?: (value: "hour" | "day" | "week" | "month") => void;
    showAxes?: boolean;
    showGrid?: boolean;
    interactive?: boolean;
    compact?: boolean;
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

export function TrafficTrendChart({ 
    nasIp, 
    groupName,
    title = "Traffic Trend", 
    height = 350,
    granularity: controlledGranularity,
    onGranularityChange,
    showGrid = true,
    interactive = true,
    compact = false,
}: TrafficTrendChartProps) {
    const [internalInterval, setInternalInterval] = useState<"hour" | "day" | "week" | "month">(controlledGranularity ?? "day");
    const interval = controlledGranularity ?? internalInterval;
    const handleGranularityChange = (value: "hour" | "day" | "week" | "month") => {
        onGranularityChange?.(value);
        if (controlledGranularity === undefined) {
            setInternalInterval(value);
        }
    };

    const { data, isLoading } = useNetworkUsageTrends({
        granularity: interval,
        nas_ip: nasIp,
        groupname: groupName,
    });

    const palette = COLOR_SCHEMES.blue;

    const { chartData, xAxisData, totalDown, totalUp } = useMemo(() => {
        if (!data || data.length === 0) {
            return { chartData: [], xAxisData: [], totalDown: 0, totalUp: 0 };
        }

        let td = 0;
        let tu = 0;
        const downloadData = data.map(d => { td += d.download; return d.download; });
        const uploadData = data.map(d => { tu += d.upload; return d.upload; });
        
        const timestamps = data.map(d => {
            const date = new Date(d.time);
            if (interval === "hour") return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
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

    if (compact) {
        return (
            <div className="h-full w-full opacity-60 hover:opacity-100 transition-opacity">
                {isLoading ? (
                    <div className="h-full w-full flex items-center justify-center">
                        <div className="w-1 h-1 rounded-full bg-primary/20 animate-ping" />
                    </div>
                ) : (
                    <div className="h-full w-full">
                        <LineChart
                            data={chartData}
                            xAxis={xAxisData}
                            height={height}
                            showLegend={false}
                            showGrid={false}
                        />
                    </div>
                )}
            </div>
        );
    }

    return (
        <div className="flex flex-col h-full bg-zinc-950 overflow-hidden relative group">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 relative z-10">
                <div>
                    <h3 className="text-[11px] font-black uppercase tracking-[0.3em] text-zinc-100 leading-none">{title}</h3>
                    <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest mt-1.5">Network traffic analysis and bandwidth trends</p>
                </div>
                <div className="flex bg-zinc-900 p-1 rounded-none border border-zinc-800 w-fit">
                    {(["hour", "day", "week", "month"] as const).map(i => (
                        <button
                            key={i}
                            onClick={() => handleGranularityChange(i)}
                            className={cn(
                                "px-3 py-1 text-[10px] font-black uppercase tracking-widest transition-all relative",
                                interval === i ? "text-zinc-950 bg-zinc-100" : "text-zinc-500 hover:text-zinc-200"
                            )}
                        >
                            <span className="relative z-10">{i}</span>
                        </button>
                    ))}
                </div>
            </div>
            
            <div className="flex-1 flex flex-col relative z-10">
                {isLoading && !data ? (
                    <div className="flex-1 flex items-center justify-center min-h-[300px]">
                        <div className="flex flex-col items-center gap-4">
                            <div className="w-8 h-8 border-2 border-zinc-800 border-t-zinc-200 animate-spin" />
                            <span className="text-[10px] font-black uppercase tracking-widest text-zinc-500">Synchronizing Telemetry</span>
                        </div>
                    </div>
                ) : data && data.length > 0 ? (
                    <div className="space-y-6">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="relative p-4 rounded-none bg-zinc-900 border border-zinc-800 group/item transition-colors hover:border-zinc-700">
                                <div className="flex flex-col">
                                    <p className="text-[9px] font-black uppercase tracking-widest text-zinc-500 mb-2">Inbound Traffic</p>
                                    <div className="flex items-baseline gap-2">
                                        <p className="text-2xl font-black tracking-tighter text-zinc-100 tabular-nums">
                                            {formatBytes(totalDown).split(' ')[0]}
                                        </p>
                                        <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">{formatBytes(totalDown).split(' ')[1]}</p>
                                    </div>
                                </div>
                                <ArrowDownCircle className="w-5 h-5 absolute right-4 top-4 text-zinc-700" />
                            </div>
                            <div className="relative p-4 rounded-none bg-zinc-900 border border-zinc-800 group/item transition-colors hover:border-zinc-700">
                                <div className="flex flex-col">
                                    <p className="text-[9px] font-black uppercase tracking-widest text-zinc-500 mb-2">Outbound Traffic</p>
                                    <div className="flex items-baseline gap-2">
                                        <p className="text-2xl font-black tracking-tighter text-zinc-100 tabular-nums">
                                            {formatBytes(totalUp).split(' ')[0]}
                                        </p>
                                        <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">{formatBytes(totalUp).split(' ')[1]}</p>
                                    </div>
                                </div>
                                <ArrowUpCircle className="w-5 h-5 absolute right-4 top-4 text-zinc-700" />
                            </div>
                        </div>

                        <div className="h-[300px] w-full">
                            <LineChart
                                data={chartData}
                                xAxis={xAxisData}
                                title=""
                                subtitle=""
                                height={height}
                                showLegend={interactive}
                                showGrid={showGrid}
                                valueFormatter={(val: number) => formatBytes(val)}
                            />
                        </div>
                    </div>
                ) : (
                    <div className="flex-1 flex items-center justify-center min-h-[300px]">
                        <WidgetStates.Empty 
                            title="No Traffic Found" 
                            message="We couldn't find any network activity for this selected period." 
                        />
                    </div>
                )}
            </div>
        </div>
    );
}

export default TrafficTrendChart;
