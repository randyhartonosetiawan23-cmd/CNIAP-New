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
        <Card className="flex flex-col h-full bg-surface-subtle/20 backdrop-blur-xl border-white/[0.03] overflow-hidden relative group">
            {/* Background Glow */}
            <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 blur-[100px] rounded-full pointer-events-none group-hover:bg-primary/10 transition-colors duration-700" />
            
            <div className="p-4 md:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
                <div>
                    <h3 className="text-sm font-black uppercase tracking-widest text-primary/80 mb-1">{title}</h3>
                    <p className="text-[10px] font-bold text-muted-foreground/60">Network traffic analysis and bandwidth trends</p>
                </div>
                <div className="flex bg-black/20 p-1 rounded-xl border border-white/5 w-fit">
                    {(["hour", "day", "week", "month"] as const).map(i => (
                        <button
                            key={i}
                            onClick={() => handleGranularityChange(i)}
                            className={cn(
                                "px-2.5 md:px-3 py-1 text-[10px] font-black uppercase tracking-tighter rounded-lg transition-all relative overflow-hidden",
                                interval === i ? "text-primary-foreground shadow-lg" : "text-muted-foreground hover:text-foreground"
                            )}
                        >
                            {interval === i && (
                                <motion.div 
                                    layoutId="chart-interval"
                                    className="absolute inset-0 bg-primary z-0"
                                    transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                                />
                            )}
                            <span className="relative z-10">{i}</span>
                        </button>
                    ))}
                </div>
            </div>
            
            <div className="px-4 md:px-6 pb-4 md:pb-6 pt-0 flex-1 flex flex-col relative z-10">
                {isLoading && !data ? (
                    <div className="flex-1 flex items-center justify-center min-h-[300px]">
                        <div className="relative">
                            <div className="w-12 h-12 rounded-full border-2 border-primary/20 border-t-primary animate-spin" />
                            <div className="absolute inset-0 flex items-center justify-center">
                                <div className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                            </div>
                        </div>
                    </div>
                ) : data && data.length > 0 ? (
                    <div className="space-y-4 md:space-y-6">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
                            <div className="relative p-3 md:p-4 rounded-xl bg-black/20 border border-white/5 overflow-hidden group/item">
                                <div className="absolute -right-2 -bottom-2 opacity-5 group-hover/item:opacity-10 transition-opacity">
                                    <ArrowDownCircle size={48} className="text-primary md:w-[64px] md:h-[64px]" />
                                </div>
                                <p className="text-[9px] md:text-[10px] font-black uppercase tracking-widest text-muted-foreground/60 mb-1">Inbound Traffic</p>
                                <div className="flex items-baseline gap-2">
                                    <p className="text-xl md:text-2xl font-black tracking-tight text-primary shadow-primary/20 [text-shadow:_0_0_20px_rgb(var(--primary-rgb)_/_0.2)]">
                                        {formatBytes(totalDown).split(' ')[0]}
                                    </p>
                                    <p className="text-[10px] md:text-xs font-bold text-primary/40 uppercase">{formatBytes(totalDown).split(' ')[1]}</p>
                                </div>
                            </div>
                            <div className="relative p-3 md:p-4 rounded-xl bg-black/20 border border-white/5 overflow-hidden group/item">
                                <div className="absolute -right-2 -bottom-2 opacity-5 group-hover/item:opacity-10 transition-opacity">
                                    <ArrowUpCircle size={48} className="text-secondary md:w-[64px] md:h-[64px]" />
                                </div>
                                <p className="text-[9px] md:text-[10px] font-black uppercase tracking-widest text-muted-foreground/60 mb-1">Outbound Traffic</p>
                                <div className="flex items-baseline gap-2">
                                    <p className="text-xl md:text-2xl font-black tracking-tight text-secondary shadow-secondary/20 [text-shadow:_0_0_20px_rgb(var(--secondary-rgb)_/_0.2)]">
                                        {formatBytes(totalUp).split(' ')[0]}
                                    </p>
                                    <p className="text-[10px] md:text-xs font-bold text-secondary/40 uppercase">{formatBytes(totalUp).split(' ')[1]}</p>
                                </div>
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
        </Card>
    );
}

export default TrafficTrendChart;
