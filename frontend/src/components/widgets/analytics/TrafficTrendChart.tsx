"use client";

import React, { useMemo, useState } from "react";
import { ArrowDownCircle, ArrowUpCircle } from "lucide-react";
import * as echarts from 'echarts';
import { LineChart } from "@/components/charts/EnhancedCharts";
import type { LineChartData } from "@/components/charts/EnhancedCharts";
import { useNetworkUsageTrends } from "@/hooks/useRadiusData";
import { WidgetStates } from "@/components/widgets/states/WidgetStates";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import { DateRangePicker, type DateRange } from "@/components/ui/DateRangePicker";
import { 
    format, 
    differenceInDays, 
    subDays, 
    eachHourOfInterval, 
    eachDayOfInterval,
    eachWeekOfInterval,
    eachMonthOfInterval,
    eachYearOfInterval,
    isSameHour,
    isSameDay,
    isSameMonth,
    isSameYear,
    startOfDay,
    endOfDay,
    startOfWeek
} from "date-fns";
import { 
    Calendar as CalendarIcon, 
    RefreshCcw, 
    ArrowDown, 
    ArrowUp 
} from "lucide-react";

export interface TrafficTrendChartProps {
    nasIp?: string;
    username?: string;
    groupName?: string;
    title?: string;
    height?: number;
    granularity?: "hour" | "day" | "week" | "month" | "year" | "custom";
    onGranularityChange?: (value: "hour" | "day" | "week" | "month" | "year" | "custom") => void;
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
    const [internalInterval, setInternalInterval] = useState<"hour" | "day" | "week" | "month" | "year" | "custom">(controlledGranularity ?? "day");
    const [chartType, setChartType] = useState<"line" | "bar">("line");
    const [customRange, setCustomRange] = useState<DateRange | undefined>();
    
    const intervalSelection = controlledGranularity ?? internalInterval;
    
    // Auto-determine granularity for custom range
    const effectiveInterval = useMemo(() => {
        if (intervalSelection !== "custom" || !customRange) return intervalSelection;
        const days = differenceInDays(customRange.to, customRange.from);
        if (days <= 1) return "hour";
        if (days <= 60) return "day";
        if (days <= 365) return "week";
        return "month";
    }, [intervalSelection, customRange]);

    const [isExpanded, setIsExpanded] = useState(false);
    
    const handleGranularityChange = (value: "hour" | "day" | "week" | "month" | "year" | "custom") => {
        onGranularityChange?.(value);
        if (controlledGranularity === undefined) {
            setInternalInterval(value);
        }
    };

    const { data, isLoading, refetch, isError, error } = useNetworkUsageTrends({
        granularity: effectiveInterval === "custom" ? "day" : effectiveInterval,
        nas_ip: nasIp,
        groupname: groupName,
        start_date: customRange?.from?.toISOString(),
        end_date: customRange?.to?.toISOString(),
    });

    const palette = COLOR_SCHEMES.blue;

    const { chartData, xAxisData, totalDown, totalUp, peakDown, peakUp, avgDown, avgUp } = useMemo(() => {
        // Generate continuous timeline to fill gaps with 0
        const start = customRange?.from || (effectiveInterval === "hour" ? startOfDay(new Date()) : subDays(new Date(), 30));
        const end = customRange?.to || (effectiveInterval === "hour" ? endOfDay(new Date()) : new Date());
        
        let fullTimeline: Date[] = [];
        try {
            const intervalObj = { 
                start: effectiveInterval === "hour" ? startOfDay(start) : start, 
                end: effectiveInterval === "hour" ? endOfDay(start) : end 
            };
            
            if (effectiveInterval === "hour") fullTimeline = eachHourOfInterval(intervalObj);
            else if (effectiveInterval === "day") fullTimeline = eachDayOfInterval(intervalObj);
            else if (effectiveInterval === "week") fullTimeline = eachWeekOfInterval(intervalObj);
            else if (effectiveInterval === "month") fullTimeline = eachMonthOfInterval(intervalObj);
            else if (effectiveInterval === "year") fullTimeline = eachYearOfInterval(intervalObj);
            else fullTimeline = eachDayOfInterval(intervalObj);
        } catch (e) {
            fullTimeline = [];
        }

        // Optimized lookup using a Map
        const dataMap = new Map();
        (data || []).forEach(d => {
            const dTime = new Date(d.time);
            let key = "";
            if (effectiveInterval === "hour") key = dTime.toISOString().substring(0, 13); // YYYY-MM-DDTHH
            else if (effectiveInterval === "year") key = dTime.getFullYear().toString();
            else if (effectiveInterval === "month") key = `${dTime.getFullYear()}-${dTime.getMonth()}`;
            else if (effectiveInterval === "week") {
                const sw = startOfWeek(dTime);
                key = `${sw.getFullYear()}-${sw.getMonth()}-${sw.getDate()}`;
            } else key = dTime.toISOString().substring(0, 10); // YYYY-MM-DD
            
            dataMap.set(key, d);
        });

        const filledData = fullTimeline.map(time => {
            let key = "";
            if (effectiveInterval === "hour") key = time.toISOString().substring(0, 13);
            else if (effectiveInterval === "year") key = time.getFullYear().toString();
            else if (effectiveInterval === "month") key = `${time.getFullYear()}-${time.getMonth()}`;
            else if (effectiveInterval === "week") {
                const sw = startOfWeek(time);
                key = `${sw.getFullYear()}-${sw.getMonth()}-${sw.getDate()}`;
            } else key = time.toISOString().substring(0, 10);
            
            const match = dataMap.get(key);
            return match || { time: time.toISOString(), download: 0, upload: 0 };
        });

        let td = 0;
        let tu = 0;
        const downloadData = filledData.map(d => { td += d.download; return d.download; });
        const uploadData = filledData.map(d => { tu += d.upload; return d.upload; });
        
        const timestamps = filledData.map(d => {
            const date = new Date(d.time);
            if (effectiveInterval === "hour") return format(date, "HH:mm");
            if (effectiveInterval === "year") return format(date, "yyyy");
            if (effectiveInterval === "month") return format(date, "MMM yy");
            return format(date, "MMM dd");
        });

        const peakDown = Math.max(...downloadData, 0);
        const peakUp = Math.max(...uploadData, 0);
        const avgDown = downloadData.length ? td / downloadData.length : 0;
        const avgUp = uploadData.length ? tu / uploadData.length : 0;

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
            peakDown,
            peakUp,
            avgDown,
            avgUp,
        };
    }, [data, effectiveInterval, palette, chartType]);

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
        <div className="flex flex-col h-full bg-zinc-950 relative group">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
                <div className="space-y-1">
                    <h3 className="text-[14px] font-black uppercase tracking-[0.4em] text-zinc-100 flex items-center gap-3">
                        <div className="w-1.5 h-4 bg-cyan-500" />
                        Node Performance Trends
                    </h3>
                    <p className="text-[10px] font-bold text-zinc-600 uppercase tracking-widest pl-4.5">High-fidelity telemetry analysis</p>
                </div>
                        <div className="flex flex-wrap items-center gap-3">
                            <div className="flex items-center bg-zinc-900 border border-zinc-800 p-0.5">
                                <button
                                    onClick={() => setChartType('line')}
                                    className={cn(
                                        "px-3 py-1 text-[10px] font-black uppercase tracking-widest transition-all",
                                        chartType === 'line' ? "bg-zinc-800 text-cyan-500" : "text-zinc-600 hover:text-zinc-400"
                                    )}
                                >
                                    Line
                                </button>
                                <button
                                    onClick={() => setChartType('bar')}
                                    className={cn(
                                        "px-3 py-1 text-[10px] font-black uppercase tracking-widest transition-all",
                                        chartType === 'bar' ? "bg-zinc-800 text-blue-500" : "text-zinc-600 hover:text-zinc-400"
                                    )}
                                >
                                    Bar
                                </button>
                            </div>
                            <div className="flex items-center gap-2 px-2.5 h-[30px] rounded-none border border-zinc-800 bg-zinc-900/50">
                        <motion.div 
                            animate={{ opacity: [1, 0.4, 1] }}
                            transition={{ repeat: Infinity, duration: 2 }}
                            className={cn("w-1.5 h-1.5 rounded-none", isLoading ? "bg-zinc-600" : "bg-emerald-500")} 
                        />
                        <span className="text-[8px] font-black uppercase tracking-[0.2em] text-zinc-400">
                            {isLoading ? "Syncing" : "Live Stream"}
                        </span>
                    </div>

                    <div className="flex flex-wrap bg-zinc-900 p-0.5 rounded-none border border-zinc-800 w-full sm:w-fit">
                        {(["hour", "day", "week", "month", "year"] as const).map(i => (
                            <button
                                key={i}
                                onClick={() => handleGranularityChange(i)}
                                className={cn(
                                    "flex-1 px-2.5 h-[26px] flex items-center justify-center text-[9px] font-black uppercase tracking-[0.15em] transition-all relative",
                                    intervalSelection === i ? "text-zinc-950 bg-zinc-100" : "text-zinc-500 hover:text-zinc-200"
                                )}
                            >
                                <span className="relative z-10">{i}</span>
                            </button>
                        ))}
                    </div>
                    
                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => handleGranularityChange("custom")}
                            className={cn(
                                "flex items-center gap-2 px-3 h-[30px] text-[10px] font-black uppercase tracking-widest border transition-all",
                                intervalSelection === "custom" 
                                    ? "bg-zinc-100 text-zinc-950 border-zinc-100" 
                                    : "bg-zinc-900 text-zinc-500 border-zinc-800 hover:border-zinc-700 hover:text-zinc-200"
                            )}
                        >
                            <CalendarIcon className="w-3 h-3" />
                            <span>Custom</span>
                        </button>

                        <button
                            onClick={() => refetch()}
                            className="flex items-center justify-center w-[30px] h-[30px] bg-zinc-900 text-zinc-600 border border-zinc-800 hover:text-zinc-200 hover:border-zinc-700 transition-all"
                            title="Refresh Stream"
                        >
                            <RefreshCcw className={cn("w-3.5 h-3.5", isLoading && "animate-spin text-cyan-500")} />
                        </button>
                    </div>
                </div>
            </div>

            <AnimatePresence>
                {intervalSelection === "custom" && (
                    <motion.div 
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        onAnimationComplete={() => setIsExpanded(true)}
                        onAnimationStart={() => setIsExpanded(false)}
                        className={cn("mb-6", isExpanded ? "overflow-visible" : "overflow-hidden")}
                    >
                        <div className="p-4 bg-zinc-900/50 border border-zinc-800 flex flex-col sm:flex-row items-center justify-between gap-4">
                            <div className="flex items-center gap-3">
                                <div className="w-1.5 h-1.5 bg-cyan-500" />
                                <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400">Select custom observation period</span>
                            </div>
                            <DateRangePicker 
                                value={customRange} 
                                onChange={(range) => setCustomRange(range)}
                                className="w-full sm:w-auto"
                            />
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
            
            <div className="flex-1 flex flex-col relative z-10">
                {isError ? (
                    <div className="flex-1 flex flex-col items-center justify-center min-h-[400px] bg-zinc-900/20 border border-zinc-800/50">
                        <div className="w-12 h-12 rounded-none border border-red-900/50 bg-red-950/20 flex items-center justify-center mb-6">
                            <span className="text-red-500 font-black">!</span>
                        </div>
                        <h4 className="text-[11px] font-black uppercase tracking-[0.3em] text-red-500 mb-2">Telemetry Acquisition Failure</h4>
                        <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest max-w-xs text-center mb-8">
                            {error instanceof Error ? error.message : "The connection to the analytics stream was interrupted."}
                        </p>
                        <button 
                            onClick={() => refetch()}
                            className="px-6 py-2 bg-zinc-100 text-zinc-950 text-[10px] font-black uppercase tracking-widest hover:bg-white transition-colors"
                        >
                            Re-establish Stream
                        </button>
                    </div>
                ) : isLoading && !data ? (
                    <div className="space-y-6 animate-pulse">
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                            <div className="lg:col-span-1 h-32 bg-zinc-900 border border-zinc-800" />
                            <div className="lg:col-span-2 grid grid-cols-4 gap-3">
                                {[1,2,3,4,5,6,7,8].map(i => <div key={i} className="h-16 bg-zinc-900/40 border border-zinc-800/60" />)}
                            </div>
                        </div>
                        <div className="h-80 bg-zinc-900/20 border border-zinc-800/40" />
                    </div>
                ) : xAxisData.length > 0 ? (
                    <div className="space-y-6">
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                            <div className="lg:col-span-1 grid grid-cols-1 gap-4">
                                <div className="p-5 bg-zinc-900 border border-zinc-800 transition-all hover:bg-zinc-900/80 hover:border-zinc-700">
                                    <div className="flex flex-col gap-5">
                                        <div className="flex items-center gap-2.5">
                                            <div className="w-1.5 h-1.5 bg-cyan-600" />
                                            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-500">Inbound Traffic</p>
                                        </div>
                                        <div className="flex items-end justify-between">
                                            <div className="flex items-baseline gap-2">
                                                <p className="text-[29px] font-black tracking-tighter text-zinc-100 font-mono">
                                                    {formatBytes(totalDown).split(' ')[0]}
                                                </p>
                                                <p className="text-[11px] font-bold text-zinc-600 uppercase tracking-widest">
                                                    {formatBytes(totalDown).split(' ')[1]}
                                                </p>
                                            </div>
                                            <ArrowDown className="w-4 h-4 text-zinc-700 mb-1" />
                                        </div>
                                    </div>
                                </div>

                                <div className="p-5 bg-zinc-900 border border-zinc-800 transition-all hover:bg-zinc-900/80 hover:border-zinc-700">
                                    <div className="flex flex-col gap-5">
                                        <div className="flex items-center gap-2.5">
                                            <div className="w-1.5 h-1.5 bg-blue-600" />
                                            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-500">Outbound Traffic</p>
                                        </div>
                                        <div className="flex items-end justify-between">
                                            <div className="flex items-baseline gap-2">
                                                <p className="text-[29px] font-black tracking-tighter text-zinc-100 font-mono">
                                                    {formatBytes(totalUp).split(' ')[0]}
                                                </p>
                                                <p className="text-[11px] font-bold text-zinc-600 uppercase tracking-widest">
                                                    {formatBytes(totalUp).split(' ')[1]}
                                                </p>
                                            </div>
                                            <ArrowUp className="w-4 h-4 text-zinc-700 mb-1" />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-3">
                                {[
                                    { label: 'Peak In', val: formatBytes(peakDown) + '/s', color: 'text-cyan-500' },
                                    { label: 'Peak Out', val: formatBytes(peakUp) + '/s', color: 'text-blue-500' },
                                    { label: 'Avg In', val: formatBytes(avgDown) + '/s', color: 'text-zinc-300' },
                                    { label: 'Avg Out', val: formatBytes(avgUp) + '/s', color: 'text-zinc-300' },
                                    { label: 'Samples', val: xAxisData.length, color: 'text-zinc-400' },
                                    { label: 'Resolution', val: effectiveInterval === 'hour' ? '60m' : '24h', color: 'text-zinc-400' },
                                    { label: 'NAS IP', val: nasIp || 'GLOBAL', color: 'text-zinc-400' },
                                    { label: 'Stream', val: 'Active', color: 'text-green-800' },
                                ].map((item, i) => (
                                    <div key={i} className="p-4 bg-zinc-900 border border-zinc-800/80 flex flex-col gap-2">
                                        <span className="text-[8px] font-black uppercase tracking-[0.2em] text-zinc-500">{item.label}</span>
                                        <span className={cn("text-[11px] font-bold font-mono tracking-tight", item.color)}>{item.val}</span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div style={{ height: `${height}px` }} className="w-full mt-6 bg-zinc-900/20 border border-zinc-800/40">
                            <LineChart
                                data={chartData}
                                xAxis={xAxisData}
                                type={chartType}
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
