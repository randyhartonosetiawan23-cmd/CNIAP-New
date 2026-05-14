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
    subHours,
    subDays,
    subWeeks,
    subMonths,
    subYears,
    eachHourOfInterval,
    eachDayOfInterval,
    eachWeekOfInterval,
    eachMonthOfInterval,
    eachYearOfInterval,
    startOfDay,
    endOfDay,
    startOfWeek,
    endOfWeek,
    startOfMonth,
    endOfMonth,
    startOfYear,
    endOfYear
} from "date-fns";
import {
    IconCalendar,
    IconRefresh,
    IconArrowDown,
    IconArrowUp
} from "@tabler/icons-react";

export interface TrafficTrendChartProps {
    nasIp?: string;
    username?: string;
    groupName?: string;
    title?: string;
    height?: number;
    lookbackDays?: 7 | 30 | 90;
    granularity?: "hour" | "day" | "week" | "month" | "year" | "custom";
    onGranularityChange?: (value: "hour" | "day" | "week" | "month" | "year" | "custom") => void;
    customDateRange?: DateRange;
    showAxes?: boolean;
    showGrid?: boolean;
    interactive?: boolean;
    compact?: boolean;
    showControls?: boolean;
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
    username,
    groupName,
    height = 350,
    lookbackDays = 30,
    granularity: controlledGranularity,
    onGranularityChange,
    customDateRange,
    showGrid = true,
    interactive = true,
    compact = false,
    showControls = true,
}: TrafficTrendChartProps) {
    // Only use internal state if granularity is NOT controlled from parent
    const [internalInterval, setInternalInterval] = useState<"hour" | "day" | "week" | "month" | "year" | "custom">("day");
    const [chartType, setChartType] = useState<"line" | "bar">("line");
    const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
    const [lastSyncedAt, setLastSyncedAt] = useState<Date>(new Date());

    // If controlledGranularity is provided, use it exclusively; otherwise use internal state
    const intervalSelection = controlledGranularity !== undefined ? controlledGranularity : internalInterval;
    const [customRange, setCustomRange] = useState<DateRange | undefined>(customDateRange);
    const [isExpanded, setIsExpanded] = useState(false);

    const presetDateRange = useMemo(() => {
        const now = new Date();
        if (intervalSelection === "hour") {
            return { from: subHours(now, 23), to: now };
        }
        if (intervalSelection === "day") {
            return { from: startOfDay(subDays(now, Math.max(lookbackDays - 1, 0))), to: endOfDay(now) };
        }
        if (intervalSelection === "week") {
            return {
                from: startOfWeek(subWeeks(now, 11), { weekStartsOn: 1 }),
                to: endOfWeek(now, { weekStartsOn: 1 }),
            };
        }
        if (intervalSelection === "month") {
            return {
                from: startOfMonth(subMonths(now, 11)),
                to: endOfMonth(now),
            };
        }
        if (intervalSelection === "year") {
            return {
                from: startOfYear(subYears(now, 4)),
                to: endOfYear(now),
            };
        }
        return { from: startOfDay(subDays(now, Math.max(lookbackDays - 1, 0))), to: endOfDay(now) };
    }, [intervalSelection, lookbackDays]);

    // Calculate proper date boundaries based on granularity
    const dateRange = useMemo(() => {
        const externalRange = customDateRange?.from && customDateRange?.to
            ? { from: customDateRange.from, to: customDateRange.to }
            : undefined;
        const internalRange = customRange?.from && customRange?.to
            ? { from: customRange.from, to: customRange.to }
            : undefined;

        if (intervalSelection === "custom") {
            return internalRange ?? externalRange ?? presetDateRange;
        }

        return presetDateRange;
    }, [intervalSelection, customDateRange, customRange, presetDateRange]);

    const effectiveInterval = intervalSelection === "custom" ? "day" : intervalSelection;

    const handleGranularityChange = (value: "hour" | "day" | "week" | "month" | "year" | "custom") => {
        // Always call the parent callback if provided
        onGranularityChange?.(value);
        // Only update internal state if NOT controlled from parent
        if (controlledGranularity === undefined) {
            setInternalInterval(value);
        }
    };

    // Use effectiveInterval and proper date boundaries for data queries
    const { data, isLoading, refetch, isError, error } = useNetworkUsageTrends({
        granularity: effectiveInterval,
        nas_ip: nasIp,
        username: username,
        groupname: groupName,
        start_date: dateRange.from.toISOString(),
        end_date: dateRange.to.toISOString(),
    });

    const { data: yearlyMonthlyReportData } = useNetworkUsageTrends({
        granularity: "month",
        nas_ip: nasIp,
        groupname: groupName,
        start_date: startOfYear(new Date(selectedYear, 0, 1)).toISOString(),
        end_date: endOfYear(new Date(selectedYear, 0, 1)).toISOString(),
        limit: 24,
    });

    const palette = COLOR_SCHEMES.blue;

    // Memoize chart data generation with proper aggregation
    const { chartData, xAxisData, totalDown, totalUp, peakDown, peakUp, avgDown, avgUp } = useMemo(() => {
        const safeData = data || [];
        // Generate timeline based on granularity and aggregate data accordingly
        let fullTimeline: Date[] = [];
        let aggregatedData: Array<{ time: string; download: number; upload: number; date: Date }> = [];

        try {
            if (effectiveInterval === "hour") {
                // For hourly data, use hourly intervals
                const intervalObj = {
                    start: startOfDay(dateRange.from),
                    end: dateRange.to,
                };
                fullTimeline = eachHourOfInterval(intervalObj);
                
                const hourMap = new Map();
                safeData.forEach(d => {
                    const date = new Date(d.time);
                    const hourKey = date.toISOString().substring(0, 13); // YYYY-MM-DDTHH
                    if (!hourMap.has(hourKey)) {
                        hourMap.set(hourKey, { download: 0, upload: 0, date });
                    }
                    const existing = hourMap.get(hourKey);
                    existing.download += d.download || 0;
                    existing.upload += d.upload || 0;
                });

                aggregatedData = fullTimeline.map(time => {
                    const hourKey = time.toISOString().substring(0, 13);
                    const match = hourMap.get(hourKey);
                    return {
                        time: format(time, "HH:mm"),
                        download: match?.download || 0,
                        upload: match?.upload || 0,
                        date: time,
                    };
                });
            } else if (effectiveInterval === "day") {
                // For daily data
                fullTimeline = eachDayOfInterval({ start: dateRange.from, end: dateRange.to });
                
                const dayMap = new Map();
                safeData.forEach(d => {
                    const date = new Date(d.time);
                    const dayKey = format(date, "yyyy-MM-dd");
                    if (!dayMap.has(dayKey)) {
                        dayMap.set(dayKey, { download: 0, upload: 0, date });
                    }
                    const existing = dayMap.get(dayKey);
                    existing.download += d.download || 0;
                    existing.upload += d.upload || 0;
                });

                aggregatedData = fullTimeline.map(time => {
                    const dayKey = format(time, "yyyy-MM-dd");
                    const match = dayMap.get(dayKey);
                    return {
                        time: format(time, "MMM dd"),
                        download: match?.download || 0,
                        upload: match?.upload || 0,
                        date: time,
                    };
                });
            } else if (effectiveInterval === "week") {
                // For weekly data, aggregate days into weeks
                fullTimeline = eachWeekOfInterval(
                    { start: dateRange.from, end: dateRange.to },
                    { weekStartsOn: 1 } // Monday start
                );

                const weekMap = new Map();
                safeData.forEach(d => {
                    const date = new Date(d.time);
                    const weekStart = startOfWeek(date, { weekStartsOn: 1 });
                    const weekKey = format(weekStart, "yyyy-MM-dd");
                    if (!weekMap.has(weekKey)) {
                        weekMap.set(weekKey, { download: 0, upload: 0, date: weekStart });
                    }
                    const existing = weekMap.get(weekKey);
                    existing.download += d.download || 0;
                    existing.upload += d.upload || 0;
                });

                aggregatedData = fullTimeline.map(time => {
                    const weekKey = format(time, "yyyy-MM-dd");
                    const match = weekMap.get(weekKey);
                    const weekEnd = endOfWeek(time, { weekStartsOn: 1 });
                    return {
                        time: `${format(time, "MMM dd")} - ${format(weekEnd, "MMM dd")}`,
                        download: match?.download || 0,
                        upload: match?.upload || 0,
                        date: time,
                    };
                });
            } else if (effectiveInterval === "month") {
                // For monthly data, aggregate days into months
                fullTimeline = eachMonthOfInterval({ start: dateRange.from, end: dateRange.to });

                const monthMap = new Map();
                safeData.forEach(d => {
                    const date = new Date(d.time);
                    const monthStart = startOfMonth(date);
                    const monthKey = format(monthStart, "yyyy-MM");
                    if (!monthMap.has(monthKey)) {
                        monthMap.set(monthKey, { download: 0, upload: 0, date: monthStart });
                    }
                    const existing = monthMap.get(monthKey);
                    existing.download += d.download || 0;
                    existing.upload += d.upload || 0;
                });

                aggregatedData = fullTimeline.map(time => {
                    const monthKey = format(time, "yyyy-MM");
                    const match = monthMap.get(monthKey);
                    return {
                        time: format(time, "MMM yyyy"),
                        download: match?.download || 0,
                        upload: match?.upload || 0,
                        date: time,
                    };
                });
            } else if (effectiveInterval === "year") {
                // For yearly data, aggregate days into years
                fullTimeline = eachYearOfInterval({ start: dateRange.from, end: dateRange.to });

                const yearMap = new Map();
                safeData.forEach(d => {
                    const date = new Date(d.time);
                    const yearStart = startOfYear(date);
                    const yearKey = format(yearStart, "yyyy");
                    if (!yearMap.has(yearKey)) {
                        yearMap.set(yearKey, { download: 0, upload: 0, date: yearStart });
                    }
                    const existing = yearMap.get(yearKey);
                    existing.download += d.download || 0;
                    existing.upload += d.upload || 0;
                });

                aggregatedData = fullTimeline.map(time => {
                    const yearKey = format(time, "yyyy");
                    const match = yearMap.get(yearKey);
                    return {
                        time: format(time, "yyyy"),
                        download: match?.download || 0,
                        upload: match?.upload || 0,
                        date: time,
                    };
                });
            }

            if (aggregatedData.length === 0) {
                const fallbackTimeline = eachDayOfInterval({ start: dateRange.from, end: dateRange.to });
                aggregatedData = fallbackTimeline.map(time => ({
                    time: format(time, "MMM dd"),
                    download: 0,
                    upload: 0,
                    date: time,
                }));
            }
        } catch (e) {
            console.error("Error generating timeline:", e);
            aggregatedData = [];
        }

        const downloadData = aggregatedData.map(d => d.download);
        const uploadData = aggregatedData.map(d => d.upload);

        const td = downloadData.reduce((acc, val) => acc + val, 0);
        const tu = uploadData.reduce((acc, val) => acc + val, 0);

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
            xAxisData: aggregatedData.map(d => d.time),
            totalDown: td,
            totalUp: tu,
            peakDown,
            peakUp,
            avgDown,
            avgUp,
        };
    }, [data, effectiveInterval, palette, dateRange]);

    const report = useMemo(() => {
        const selectedTotalBytes = totalDown + totalUp;
        const selectedSessions = data?.reduce((sum, row) => sum + (row.sessions || 0), 0) || 0;
        const selectedRangeLabel = `${format(dateRange.from, "dd MMM yyyy")} - ${format(dateRange.to, "dd MMM yyyy")}`;

        const populatedMap = new Map<string, { totalBytes: number; upload: number; download: number }>();
        (yearlyMonthlyReportData || []).forEach((row) => {
            const bucketDate = new Date(row.time);
            const mKey = format(bucketDate, "MMM");
            populatedMap.set(mKey, {
                totalBytes: (row.download || 0) + (row.upload || 0),
                upload: row.upload || 0,
                download: row.download || 0,
            });
        });

        const allMonths = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        const monthRows = allMonths.map((mKey, idx) => {
            const existing = populatedMap.get(mKey);
            return {
                monthLabel: mKey,
                monthIndex: idx,
                totalBytes: existing?.totalBytes || 0,
                upload: existing?.upload || 0,
                download: existing?.download || 0,
            };
        });

        const ytdTotalBytes = monthRows.reduce((sum, m) => sum + m.totalBytes, 0);
        const ytdTotalDown = monthRows.reduce((sum, m) => sum + m.download, 0);
        const ytdTotalUp = monthRows.reduce((sum, m) => sum + m.upload, 0);
        const activeMonthsCount = monthRows.filter((m) => m.totalBytes > 0).length || 1;
        const avgMonthlyDown = ytdTotalDown / activeMonthsCount;
        const avgMonthlyUp = ytdTotalUp / activeMonthsCount;

        const currentMonthKey = format(new Date(), "MMM");
        const currentMonthBytes = monthRows.find((m) => m.monthLabel === currentMonthKey)?.totalBytes || 0;

        return {
            selectedTotalBytes,
            selectedSessions,
            selectedRangeLabel,
            ytdTotalBytes,
            ytdTotalDown,
            ytdTotalUp,
            avgMonthlyDown,
            avgMonthlyUp,
            currentMonthBytes,
            monthRows,
        };
    }, [dateRange.from, dateRange.to, totalDown, totalUp, data, yearlyMonthlyReportData]);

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
                            valueFormatter={formatBytes}
                        />
                    </div>
                )}
            </div>
        );
    }
    // When showControls is false, return chart-only without the control header
    if (!showControls) {
        return (
            <div className="flex-1 flex flex-col relative z-10">
                {isError ? (
                    <div className="flex-1 flex flex-col items-center justify-center min-h-[400px] bg-zinc-950/20 border border-zinc-800/50">
                        <div className="w-12 h-12 rounded-none border border-rose-500/50 bg-rose-500/10 flex items-center justify-center mb-6">
                            <span className="text-rose-500 font-black">!</span>
                        </div>
                        <h4 className="text-[11px] font-black uppercase tracking-[0.3em] text-rose-500 mb-2">Network acquisition failure</h4>
                        <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest max-w-xs text-center mb-8">
                            {error instanceof Error ? error.message : "The connection to the traffic stream was interrupted."}
                        </p>
                        <button
                            onClick={() => refetch()}
                            className="px-6 py-2 bg-zinc-100 text-zinc-950 text-[10px] font-black uppercase tracking-widest hover:bg-zinc-200 transition-colors"
                        >
                            Re-establish stream
                        </button>
                    </div>
                ) : isLoading && !data ? (
                    <div className="space-y-6 animate-pulse">
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                            <div className="lg:col-span-1 h-32 bg-surface-1 border border-border" />
                            <div className="lg:col-span-2 grid grid-cols-4 gap-3">
                                {[1, 2, 3, 4, 5, 6, 7, 8].map(i => <div key={i} className="h-16 bg-surface-1/40 border border-border/60" />)}
                            </div>
                        </div>
                        <div className="h-80 bg-surface-1/20 border border-border/40" />
                    </div>
                ) : xAxisData.length > 0 ? (
                    <div className="space-y-6">
                        <div className="space-y-4">
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                {/* SECTION: RX TELEMETRY */}
                                <div className="p-5 bg-surface-1 border border-border border-t-2 border-t-primary/40 flex flex-col justify-between min-h-[130px] relative overflow-hidden">
                                    <div className="space-y-4">
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-2.5">
                                                <div className="w-1 h-3 bg-primary" />
                                                <p className="text-[10px] font-bold text-zinc-400">Ingress throughput (Rx)</p>
                                            </div>
                                            <IconArrowDown className="w-3.5 h-3.5 text-primary animate-pulse" />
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
                                    <div className="grid grid-cols-2 gap-4 pt-4 border-t border-zinc-800">
                                        <div className="flex flex-col">
                                            <span className="text-[8px] font-bold text-zinc-500 mb-0.5">Peak ingress</span>
                                            <span className="text-[11px] font-bold font-mono text-primary">{formatBytes(peakDown)}/s</span>
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="text-[8px] font-bold text-zinc-500 mb-0.5">Avg ingress</span>
                                            <span className="text-[11px] font-bold font-mono text-zinc-400">{formatBytes(avgDown)}/s</span>
                                        </div>
                                    </div>
                                </div>

                                {/* SECTION: TX TELEMETRY */}
                                <div className="p-5 bg-surface-1 border border-border border-t-2 border-t-primary/20 flex flex-col justify-between min-h-[130px] relative overflow-hidden">
                                    <div className="space-y-4">
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-2.5">
                                                <div className="w-1 h-3 bg-primary/60" />
                                                <p className="text-[10px] font-bold text-zinc-400">Egress throughput (Tx)</p>
                                            </div>
                                            <IconArrowUp className="w-3.5 h-3.5 text-primary/60" />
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
                                    <div className="grid grid-cols-2 gap-4 pt-4 border-t border-zinc-800">
                                        <div className="flex flex-col">
                                            <span className="text-[8px] font-bold text-zinc-500 mb-0.5">Peak egress</span>
                                            <span className="text-[11px] font-bold font-mono text-primary/80">{formatBytes(peakUp)}/s</span>
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="text-[8px] font-bold text-zinc-500 mb-0.5">Avg egress</span>
                                            <span className="text-[11px] font-bold font-mono text-zinc-400">{formatBytes(avgUp)}/s</span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* SECTION: NODE CONTEXT */}
                            <div className="p-5 bg-zinc-900 border border-zinc-800 border-l-2 border-l-zinc-700">
                                <div className="flex items-center gap-2.5 mb-6">
                                    <div className="w-1 h-3 bg-zinc-700" />
                                    <p className="text-[10px] font-bold text-zinc-500">Operational context</p>
                                </div>
                                <div className="grid grid-cols-2 lg:grid-cols-[1fr_1fr_1.2fr_1fr] gap-y-6 lg:gap-0">
                                    <div className="flex flex-col border-r border-zinc-800 pr-4">
                                        <span className="text-[8px] font-black uppercase tracking-widest text-zinc-600 mb-1 whitespace-nowrap">Data points</span>
                                        <span className="text-[12px] font-bold font-mono text-zinc-300">{xAxisData.length} pts</span>
                                    </div>
                                    <div className="flex flex-col lg:border-r border-zinc-800 lg:px-6">
                                        <span className="text-[8px] font-black uppercase tracking-widest text-zinc-600 mb-1 whitespace-nowrap">Granularity</span>
                                        <span className="text-[12px] font-bold font-mono text-zinc-300 uppercase">{effectiveInterval}</span>
                                    </div>
                                    <div className="flex flex-col border-r border-zinc-800 lg:px-6">
                                        <span className="text-[8px] font-black uppercase tracking-widest text-zinc-600 mb-1 whitespace-nowrap">NAS IP</span>
                                        <span className="text-[12px] font-bold font-mono text-zinc-400">{nasIp || '127.0.0.1'}</span>
                                    </div>
                                    <div className="flex flex-col lg:pl-6">
                                        <span className="text-[8px] font-bold text-zinc-600 mb-1 whitespace-nowrap">Session state</span>
                                        <div className="flex items-center gap-2">
                                            <div className="w-1.5 h-1.5 bg-success animate-pulse" />
                                            <span className="text-[11px] font-bold font-mono text-success tracking-widest">Connected</span>
                                        </div>
                                        <span className="text-[7px] font-bold text-zinc-700 mt-1 uppercase">Last sync: {format(lastSyncedAt, 'HH:mm:ss')}</span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="w-full mt-4 bg-surface-1/20 border border-border/40 relative">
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

                        <div className="grid grid-cols-1 gap-4 border border-zinc-900 bg-zinc-950/20 p-4 lg:grid-cols-3">
                            <div className="space-y-1 border-b border-zinc-900 pb-3 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-4">
                                <p className="text-[10px] font-bold text-zinc-500">Interval aggregation</p>
                                <p className="text-xs font-semibold text-zinc-400">{report.selectedRangeLabel}</p>
                                <p className="text-lg font-black text-zinc-100">{formatBytes(report.selectedTotalBytes)}</p>
                                <p className="text-[10px] text-zinc-500">{report.selectedSessions} sessions</p>
                            </div>
                            <div className="space-y-1 border-b border-zinc-900 pb-3 lg:border-b-0 lg:border-r lg:pb-0 lg:px-4">
                                <p className="text-[10px] font-bold text-zinc-500">Year-to-date accumulation</p>
                                <p className="text-lg font-black text-zinc-100">{formatBytes(report.ytdTotalBytes)}</p>
                                <p className="text-[10px] text-zinc-500">Total traffic in current year</p>
                            </div>
                            <div className="space-y-1 lg:pl-4">
                                <p className="text-[10px] font-bold text-zinc-500">Month-to-date volume</p>
                                <p className="text-lg font-black text-zinc-100">{formatBytes(report.currentMonthBytes)}</p>
                                <p className="text-[10px] text-zinc-500">Traffic for this month</p>
                            </div>
                        </div>

                        <div className="border border-zinc-900 bg-zinc-950/20 p-4 space-y-3">
                            <div className="flex items-center justify-between border-b border-zinc-900 pb-2">
                                <div className="space-y-0.5">
                                    <p className="text-[11px] font-bold text-zinc-400">Temporal distribution breakdown ({selectedYear})</p>
                                    <p className="text-[9px] text-zinc-600">Monthly ingress (Rx) vs egress (Tx) volume distribution</p>
                                </div>
                                <div className="text-right">
                                    <p className="text-[9px] font-mono text-zinc-500">Avg Rx: <span className="text-cyan-400 font-bold">{formatBytes(report.avgMonthlyDown)}</span></p>
                                    <p className="text-[9px] font-mono text-zinc-500">Avg Tx: <span className="text-cyan-500/60 font-bold">{formatBytes(report.avgMonthlyUp)}</span></p>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
                                {report.monthRows.map((month) => (
                                    <div key={month.monthLabel} className="rounded-sm border border-zinc-900 bg-[#0B0B0C] p-2.5 space-y-2 hover:border-zinc-800 transition-colors">
                                        <div className="flex items-center justify-between border-b border-zinc-900/60 pb-1">
                                            <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">{month.monthLabel}</p>
                                            <p className="text-[9px] font-mono font-bold text-zinc-500">{formatBytes(month.totalBytes)}</p>
                                        </div>
                                        <div className="grid grid-cols-2 gap-1 text-[9px] font-mono">
                                            <div>
                                                <span className="text-[8px] text-zinc-600 block">Rx (Down)</span>
                                                <span className="text-cyan-400 font-medium">{formatBytes(month.download)}</span>
                                            </div>
                                            <div>
                                                <span className="text-[8px] text-zinc-600 block">Tx (Up)</span>
                                                <span className="text-cyan-500/60 font-medium">{formatBytes(month.upload)}</span>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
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
        );
    }

    return (
        <div className="flex flex-col h-full bg-zinc-950 relative group">
            <div className="flex flex-col lg:flex-row items-start justify-between gap-6 mb-10 pb-6 border-b border-zinc-800/50">
                <div className="flex gap-4">
                    <div className="w-1 h-12 bg-primary shrink-0" />
                    <div className="space-y-1">
                        <h3 className="text-[16px] font-bold tracking-tight text-zinc-100 leading-tight">
                            Radius traffic trends
                        </h3>
                        <p className="text-[10px] font-medium text-zinc-500 max-w-sm leading-relaxed">
                            Live network traffic monitoring
                        </p>
                    </div>
                </div>

                {showControls && (
                    <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-start lg:justify-end">
                        {/* TYPE SWITCHER */}
                        <div className="flex items-center bg-zinc-900 border border-zinc-800 h-8 p-0.5">
                            <button
                                onClick={() => setChartType('line')}
                                className={cn(
                                    "px-3 h-full text-[9px] font-black uppercase tracking-widest transition-all",
                                    chartType === 'line' ? "bg-zinc-800 text-primary" : "text-zinc-500 hover:text-zinc-300"
                                )}
                            >
                                Line
                            </button>
                            <button
                                onClick={() => setChartType('bar')}
                                className={cn(
                                    "px-3 h-full text-[9px] font-black uppercase tracking-widest transition-all",
                                    chartType === 'bar' ? "bg-zinc-800 text-primary/80" : "text-zinc-500 hover:text-zinc-300"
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
                                        intervalSelection === i ? "text-zinc-950 bg-zinc-100" : "text-zinc-500 hover:text-zinc-300"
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
                                        : "bg-zinc-900 text-zinc-500 border-zinc-800 hover:border-zinc-700 hover:text-zinc-300"
                                )}
                            >
                                <IconCalendar className="w-3 h-3" />
                                <span>Range</span>
                            </button>

                            <button
                                onClick={() => {
                                    if (chartData.length < 2) return;
                                    const csvRows = xAxisData.map((time, i) => `${time},${chartData[0].data[i] || 0},${chartData[1].data[i] || 0}`);
                                    const blob = new Blob([`Interval,Ingress (Bytes),Egress (Bytes)\n${csvRows.join('\n')}`], { type: 'text/csv' });
                                    const url = window.URL.createObjectURL(blob);
                                    const a = document.createElement('a');
                                    a.href = url;
                                    a.download = `traffic_${nasIp || 'node'}_${format(new Date(), 'yyyyMMdd_HHmm')}.csv`;
                                    a.click();
                                }}
                                className="flex items-center justify-center px-3 h-8 bg-zinc-900 text-zinc-500 border border-zinc-800 hover:text-zinc-200 hover:border-zinc-700 transition-all group"
                                title="Export CSV"
                            >
                                <IconArrowDown className="w-3 h-3 rotate-180" />
                                <span className="ml-2 text-[9px] font-black uppercase tracking-widest">Export</span>
                            </button>

                            <button
                                onClick={() => {
                                    refetch();
                                    setLastSyncedAt(new Date());
                                }}
                                className="flex items-center justify-center w-8 h-8 bg-zinc-900 text-zinc-500 border border-zinc-800 hover:text-zinc-200 hover:border-zinc-700 transition-all group"
                                title="Refresh Stream"
                            >
                                <IconRefresh className={cn("w-3 h-3", isLoading && "animate-spin text-primary")} />
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {showControls && (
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
                                <div className="flex flex-col gap-4 w-full">
                                    <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                                        <div className="flex items-center gap-3">
                                            <div className="w-1.5 h-1.5 bg-primary" />
                                            <span className="text-[10px] font-black tracking-widest text-zinc-500">Select observation period</span>
                                        </div>
                                        <DateRangePicker
                                            value={customRange}
                                            onChange={(range) => setCustomRange(range)}
                                            className="w-full sm:w-auto"
                                        />
                                    </div>
                                    
                                    <div className="flex flex-col lg:flex-row items-center justify-between gap-4 pt-4 border-t border-zinc-800">
                                        <div className="flex items-center gap-2 bg-zinc-900 border border-zinc-800 h-8 p-0.5 w-full lg:w-auto">
                                            <button 
                                                onClick={() => setSelectedYear(y => y - 1)}
                                                className="w-8 h-full flex items-center justify-center text-[10px] font-black hover:bg-zinc-800 transition-colors"
                                            >
                                                &lt;
                                            </button>
                                            <div className="px-4 text-[10px] font-black text-zinc-300 border-x border-zinc-800 h-full flex items-center bg-zinc-950 min-w-[60px] justify-center">
                                                {selectedYear}
                                            </div>
                                            <button 
                                                onClick={() => setSelectedYear(y => y + 1)}
                                                className="w-8 h-full flex items-center justify-center text-[10px] font-black hover:bg-zinc-800 transition-colors"
                                            >
                                                &gt;
                                            </button>
                                        </div>

                                        <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5 flex-1 w-full">
                                            {["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((m, idx) => {
                                                const isSelected = customRange?.from && 
                                                    new Date(customRange.from).getMonth() === idx && 
                                                    new Date(customRange.from).getFullYear() === selectedYear &&
                                                    customRange.to &&
                                                    new Date(customRange.to).getMonth() === idx;

                                                return (
                                                    <button
                                                        key={m}
                                                        onClick={() => {
                                                            const start = startOfMonth(new Date(selectedYear, idx));
                                                            const end = endOfMonth(new Date(selectedYear, idx));
                                                            setCustomRange({ from: start, to: end });
                                                        }}
                                                        className={cn(
                                                            "h-8 flex items-center justify-center text-[9px] font-black uppercase tracking-widest transition-all border",
                                                            isSelected 
                                                                ? "bg-zinc-100 text-zinc-950 border-zinc-100" 
                                                                : "bg-zinc-900 text-zinc-500 border-zinc-800 hover:border-zinc-700 hover:text-zinc-200"
                                                        )}
                                                    >
                                                        {m}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            )}

            <div className="flex-1 flex flex-col relative z-10">
                {isError ? (
                    <div className="flex-1 flex flex-col items-center justify-center min-h-[400px] bg-zinc-950/20 border border-zinc-800/50">
                        <div className="w-12 h-12 rounded-none border border-rose-500/50 bg-rose-500/10 flex items-center justify-center mb-6">
                            <span className="text-rose-500 font-black">!</span>
                        </div>
                        <h4 className="text-[11px] font-black uppercase tracking-[0.3em] text-rose-500 mb-2">Network acquisition failure</h4>
                        <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest max-w-xs text-center mb-8">
                            {error instanceof Error ? error.message : "The connection to the traffic stream was interrupted."}
                        </p>
                        <button
                            onClick={() => refetch()}
                            className="px-6 py-2 bg-zinc-100 text-zinc-950 text-[10px] font-black uppercase tracking-widest hover:bg-zinc-200 transition-colors"
                        >
                            Re-establish stream
                        </button>
                    </div>
                ) : isLoading && !data ? (
                    <div className="space-y-6 animate-pulse">
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                            <div className="lg:col-span-1 h-32 bg-surface-1 border border-border" />
                            <div className="lg:col-span-2 grid grid-cols-4 gap-3">
                                {[1, 2, 3, 4, 5, 6, 7, 8].map(i => <div key={i} className="h-16 bg-surface-1/40 border border-border/60" />)}
                            </div>
                        </div>
                        <div className="h-80 bg-surface-1/20 border border-border/40" />
                    </div>
                ) : xAxisData.length > 0 ? (
                    <div className="space-y-6">
                        <div className="space-y-4">
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                {/* SECTION: RX TELEMETRY */}
                                <div className="p-5 bg-surface-1 border border-border border-t-2 border-t-primary/40 flex flex-col justify-between min-h-[130px] relative overflow-hidden">
                                    <div className="space-y-4">
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-2.5">
                                                <div className="w-1 h-3 bg-primary" />
                                                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-500">Ingress throughput (Rx)</p>
                                            </div>
                                            <IconArrowDown className="w-3.5 h-3.5 text-primary animate-pulse" />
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
                                    <div className="grid grid-cols-2 gap-4 pt-4 border-t border-zinc-800">
                                        <div className="flex flex-col">
                                            <span className="text-[8px] font-bold text-zinc-500 mb-0.5">Peak ingress</span>
                                            <span className="text-[11px] font-bold font-mono text-primary">{formatBytes(peakDown)}/s</span>
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="text-[8px] font-bold text-zinc-500 mb-0.5">Avg ingress</span>
                                            <span className="text-[11px] font-bold font-mono text-zinc-400">{formatBytes(avgDown)}/s</span>
                                        </div>
                                    </div>
                                </div>

                                {/* SECTION: TX TELEMETRY */}
                                <div className="p-5 bg-surface-1 border border-border border-t-2 border-t-primary/20 flex flex-col justify-between min-h-[130px] relative overflow-hidden">
                                    <div className="space-y-4">
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-2.5">
                                                <div className="w-1 h-3 bg-primary/60" />
                                                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-500">Egress throughput (Tx)</p>
                                            </div>
                                            <IconArrowUp className="w-3.5 h-3.5 text-primary/60" />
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
                                    <div className="grid grid-cols-2 gap-4 pt-4 border-t border-zinc-800">
                                        <div className="flex flex-col">
                                            <span className="text-[8px] font-bold text-zinc-500 mb-0.5">Peak egress</span>
                                            <span className="text-[11px] font-bold font-mono text-primary/80">{formatBytes(peakUp)}/s</span>
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="text-[8px] font-bold text-zinc-500 mb-0.5">Avg egress</span>
                                            <span className="text-[11px] font-bold font-mono text-zinc-400">{formatBytes(avgUp)}/s</span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="p-5 bg-zinc-900 border border-zinc-800 border-l-2 border-l-zinc-700">
                                <div className="flex items-center gap-2.5 mb-6">
                                    <div className="w-1 h-3 bg-zinc-700" />
                                    <p className="text-[10px] font-bold text-zinc-500">Operational context</p>
                                </div>
                                <div className="grid grid-cols-2 lg:grid-cols-[1fr_1fr_1.2fr_1fr] gap-y-6 lg:gap-0">
                                    <div className="flex flex-col border-r border-zinc-800 pr-4">
                                        <span className="text-[8px] font-black uppercase tracking-widest text-zinc-600 mb-1 whitespace-nowrap">Data points</span>
                                        <span className="text-[12px] font-bold font-mono text-zinc-300">{xAxisData.length} pts</span>
                                    </div>
                                    <div className="flex flex-col lg:border-r border-zinc-800 lg:px-6">
                                        <span className="text-[8px] font-black uppercase tracking-widest text-zinc-600 mb-1 whitespace-nowrap">Sampling</span>
                                        <span className="text-[12px] font-bold font-mono text-zinc-300">{effectiveInterval === 'hour' ? '60m' : '24h'}</span>
                                    </div>
                                    <div className="flex flex-col border-r border-zinc-800 lg:px-6">
                                        <span className="text-[8px] font-black uppercase tracking-widest text-zinc-600 mb-1 whitespace-nowrap">NAS IP</span>
                                        <span className="text-[12px] font-bold font-mono text-zinc-400">{nasIp || '127.0.0.1'}</span>
                                    </div>
                                    <div className="flex flex-col lg:pl-6">
                                        <span className="text-[8px] font-black uppercase tracking-widest text-zinc-600 mb-1 whitespace-nowrap">Link status</span>
                                        <div className="flex items-center gap-2">
                                            <div className="w-1.5 h-1.5 bg-success animate-pulse" />
                                            <span className="text-[11px] font-bold font-mono text-success uppercase tracking-widest">Connected</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="w-full mt-4 bg-surface-1/20 border border-border/40 relative">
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
