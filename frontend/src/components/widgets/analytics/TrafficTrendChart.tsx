"use client";

import React, { useMemo, useState } from "react";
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
    // Ensure index doesn't go below 0 for very small positive values
    const i = Math.max(0, Math.floor(Math.log(Math.abs(bytes)) / Math.log(k)));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + (sizes[i] || 'B');
}

export function TrafficTrendChart({ 
    nasIp, 
    groupName,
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
        if (intervalSelection !== "custom" || !customRange?.from || !customRange?.to) return intervalSelection;
        
        try {
            const days = differenceInDays(customRange.to, customRange.from);
            if (days <= 1) return "hour";
            if (days <= 60) return "day";
            if (days <= 365) return "week";
            return "month";
        } catch {
            return "day";
        }
    }, [intervalSelection, customRange?.from, customRange?.to]);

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
                end: effectiveInterval === "hour" ? (customRange?.to ? end : endOfDay(start)) : end 
            };
            
            if (effectiveInterval === "hour") fullTimeline = eachHourOfInterval(intervalObj);
            else if (effectiveInterval === "day") fullTimeline = eachDayOfInterval(intervalObj);
            else if (effectiveInterval === "week") fullTimeline = eachWeekOfInterval(intervalObj);
            else if (effectiveInterval === "month") fullTimeline = eachMonthOfInterval(intervalObj);
            else if (effectiveInterval === "year") fullTimeline = eachYearOfInterval(intervalObj);
            else fullTimeline = eachDayOfInterval(intervalObj);
        } catch {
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

        const downloadData = filledData.map(d => d.download);
        const uploadData = filledData.map(d => d.upload);
        
        const td = downloadData.reduce((acc, val) => acc + val, 0);
        const tu = uploadData.reduce((acc, val) => acc + val, 0);
        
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
    }, [data, effectiveInterval, palette, customRange]);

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
            <div className="flex flex-col lg:flex-row items-start justify-between gap-6 mb-10 pb-6 border-b border-zinc-800/50">
                <div className="flex gap-4">
                    <div className="w-1.5 h-12 bg-primary shrink-0" />
                    <div className="space-y-1">
                        <h3 className="text-[16px] font-black uppercase tracking-[0.3em] text-zinc-100 leading-tight">
                            Network Analytics Engine
                        </h3>
                        <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-[0.2em] max-w-sm leading-relaxed">
                            Autonomous Infrastructure Monitoring & Telemetry
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-start lg:justify-end">
                    {/* TYPE SWITCHER */}
                    <div className="flex items-center bg-zinc-900 border border-zinc-800 h-8 p-0.5">
                        <button
                            onClick={() => setChartType('line')}
                            className={cn(
                                "px-3 h-full text-[9px] font-black uppercase tracking-widest transition-all",
                                chartType === 'line' ? "bg-zinc-800 text-primary" : "text-zinc-600 hover:text-zinc-400"
                            )}
                        >
                            Line
                        </button>
                        <button
                            onClick={() => setChartType('bar')}
                            className={cn(
                                "px-3 h-full text-[9px] font-black uppercase tracking-widest transition-all",
                                chartType === 'bar' ? "bg-zinc-800 text-primary/80" : "text-zinc-600 hover:text-zinc-400"
                            )}
                        >
                            Bar
                        </button>
                    </div>

                    {/* INTERVAL SELECTOR */}
                    <div className="flex items-center bg-zinc-900 h-8 p-0.5 border border-zinc-800">
                        {(["hour", "day", "week", "month", "year"] as const).map(i => (
                            <button
                                key={i}
                                onClick={() => handleGranularityChange(i)}
                                className={cn(
                                    "px-2.5 h-full flex items-center justify-center text-[9px] font-black uppercase tracking-[0.1em] transition-all",
                                    intervalSelection === i ? "text-zinc-950 bg-zinc-100" : "text-zinc-500 hover:text-zinc-200"
                                )}
                            >
                                {i}
                            </button>
                        ))}
                    </div>
                    
                    {/* ACTIONS */}
                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => handleGranularityChange("custom")}
                            className={cn(
                                "flex items-center gap-2 px-3 h-8 text-[9px] font-black uppercase tracking-widest border transition-all",
                                intervalSelection === "custom" 
                                    ? "bg-zinc-100 text-zinc-950 border-zinc-100" 
                                    : "bg-zinc-900 text-zinc-500 border-zinc-800 hover:border-zinc-700 hover:text-zinc-200"
                            )}
                        >
                            <CalendarIcon className="w-3 h-3" />
                            <span>Range</span>
                        </button>

                        <button
                            onClick={() => refetch()}
                            className="flex items-center justify-center w-8 h-8 bg-zinc-900 text-zinc-600 border border-zinc-800 hover:text-zinc-200 hover:border-zinc-700 transition-all group"
                            title="Refresh Stream"
                        >
                            <RefreshCcw className={cn("w-3 h-3", isLoading && "animate-spin text-primary")} />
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
                                <div className="w-1.5 h-1.5 bg-primary" />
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
                        <div className="space-y-4">
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                {/* SECTION: RX TELEMETRY */}
                                <div className="p-5 bg-zinc-900 border border-zinc-800 border-t-2 border-t-primary/40 flex flex-col justify-between min-h-[130px] relative overflow-hidden">
                                    <div className="space-y-4">
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-2.5">
                                                <div className="w-1 h-3 bg-primary" />
                                                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-500">RX Traffic</p>
                                            </div>
                                            <ArrowDown className="w-3.5 h-3.5 text-primary animate-pulse" />
                                        </div>
                                        <div className="flex items-baseline gap-2">
                                            <p className="text-[32px] font-black tracking-tight text-zinc-100 font-mono leading-none">
                                                {formatBytes(totalDown).split(' ')[0]}
                                            </p>
                                            <p className="text-[12px] font-bold text-zinc-500 uppercase tracking-widest">
                                                {formatBytes(totalDown).split(' ')[1]}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-2 gap-4 pt-4 border-t border-zinc-800/60">
                                        <div className="flex flex-col">
                                            <span className="text-[8px] font-black uppercase tracking-widest text-zinc-600 mb-0.5">Peak RX</span>
                                            <span className="text-[11px] font-bold font-mono text-primary">{formatBytes(peakDown)}/s</span>
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="text-[8px] font-black uppercase tracking-widest text-zinc-600 mb-0.5">Avg RX</span>
                                            <span className="text-[11px] font-bold font-mono text-zinc-400">{formatBytes(avgDown)}/s</span>
                                        </div>
                                    </div>
                                </div>

                                {/* SECTION: TX TELEMETRY */}
                                <div className="p-5 bg-zinc-900 border border-zinc-800 border-t-2 border-t-primary/20 flex flex-col justify-between min-h-[130px] relative overflow-hidden">
                                    <div className="space-y-4">
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-2.5">
                                                <div className="w-1 h-3 bg-primary/60" />
                                                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-500">TX Traffic</p>
                                            </div>
                                            <ArrowUp className="w-3.5 h-3.5 text-primary/60" />
                                        </div>
                                        <div className="flex items-baseline gap-2">
                                            <p className="text-[32px] font-black tracking-tight text-zinc-100 font-mono leading-none">
                                                {formatBytes(totalUp).split(' ')[0]}
                                            </p>
                                            <p className="text-[12px] font-bold text-zinc-500 uppercase tracking-widest">
                                                {formatBytes(totalUp).split(' ')[1]}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-2 gap-4 pt-4 border-t border-zinc-800/60">
                                        <div className="flex flex-col">
                                            <span className="text-[8px] font-black uppercase tracking-widest text-zinc-600 mb-0.5">Peak TX</span>
                                            <span className="text-[11px] font-bold font-mono text-primary/80">{formatBytes(peakUp)}/s</span>
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="text-[8px] font-black uppercase tracking-widest text-zinc-600 mb-0.5">Avg TX</span>
                                            <span className="text-[11px] font-bold font-mono text-zinc-400">{formatBytes(avgUp)}/s</span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* SECTION: NODE CONTEXT */}
                            <div className="p-5 bg-zinc-900 border border-zinc-800 border-l-2 border-l-zinc-700">
                                <div className="flex items-center gap-2.5 mb-6">
                                    <div className="w-1 h-3 bg-zinc-700" />
                                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-500">Node Monitoring Details</p>
                                </div>
                                <div className="grid grid-cols-2 lg:grid-cols-[1fr_1fr_1.2fr_1fr] gap-y-6 lg:gap-0">
                                    <div className="flex flex-col border-r border-zinc-800/50 pr-4">
                                        <span className="text-[8px] font-black uppercase tracking-widest text-zinc-600 mb-1 whitespace-nowrap">Data Points</span>
                                        <span className="text-[12px] font-bold font-mono text-zinc-300">{xAxisData.length} pts</span>
                                    </div>
                                    <div className="flex flex-col lg:border-r border-zinc-800/50 lg:px-6">
                                        <span className="text-[8px] font-black uppercase tracking-widest text-zinc-600 mb-1 whitespace-nowrap">Sampling</span>
                                        <span className="text-[12px] font-bold font-mono text-zinc-300">{effectiveInterval === 'hour' ? '60m' : '24h'}</span>
                                    </div>
                                    <div className="flex flex-col border-r border-zinc-800/50 lg:px-6">
                                        <span className="text-[8px] font-black uppercase tracking-widest text-zinc-600 mb-1 whitespace-nowrap">NAS IP</span>
                                        <span className="text-[12px] font-bold font-mono text-zinc-400">{nasIp || '127.0.0.1'}</span>
                                    </div>
                                    <div className="flex flex-col lg:pl-6">
                                        <span className="text-[8px] font-black uppercase tracking-widest text-zinc-600 mb-1 whitespace-nowrap">Link Status</span>
                                        <div className="flex items-center gap-2">
                                            <div className="w-1.5 h-1.5 bg-success animate-pulse" />
                                            <span className="text-[11px] font-bold font-mono text-success uppercase tracking-widest">Connected</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="w-full mt-4 bg-zinc-900/20 border border-zinc-800/40 relative">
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
