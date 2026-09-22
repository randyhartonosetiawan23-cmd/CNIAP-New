// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Replace broad transition-all utilities with explicit interaction transitions.
// REASON  : Broad transitions animated unrelated layout properties and made dense enterprise screens feel imprecise.
// IMPACT  : Frontend transition styling only; state, layout logic, handlers, and data flows remain unchanged.
// REF     : UI-INTERACTION-CONSISTENCY-2026-09-17

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route Tabler icon imports through the application icon registry.
// REASON  : Keep the external icon package behind one frontend-owned boundary.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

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
} from "@/lib/icons";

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

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.max(0, Math.floor(Math.log(Math.abs(bytes)) / Math.log(k)));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + (sizes[i] || 'B');
}

export function TrafficTrendChart({
  nasIp,
  username,
  groupName,
  height = 280,
  lookbackDays = 30,
  granularity: controlledGranularity,
  onGranularityChange,
  customDateRange,
  showGrid = true,
  interactive = true,
  compact = false,
  showControls = true,
}: TrafficTrendChartProps) {
  const [internalInterval, setInternalInterval] = useState<"hour" | "day" | "week" | "month" | "year" | "custom">("day");
  const [chartType, setChartType] = useState<"line" | "bar">("line");
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());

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
    onGranularityChange?.(value);
    if (controlledGranularity === undefined) {
      setInternalInterval(value);
    }
  };

  const { data, isLoading, refetch, isError, error } = useNetworkUsageTrends({
    granularity: effectiveInterval,
    nas_ip: nasIp,
    username: username,
    groupname: groupName,
    start_date: dateRange.from.toISOString(),
    end_date: dateRange.to.toISOString(),
  });

  const { chartData, xAxisData, totalDown, totalUp, peakDown, peakUp, avgDown, avgUp } = useMemo(() => {
    const safeData = data || [];
    let fullTimeline: Date[] = [];
    let aggregatedData: Array<{ time: string; download: number; upload: number; date: Date }> = [];

    try {
      if (effectiveInterval === "hour") {
        const intervalObj = {
          start: dateRange.from,
          end: dateRange.to,
        };
        fullTimeline = eachHourOfInterval(intervalObj);
        
        const hourMap = new Map();
        safeData.forEach(d => {
          const date = new Date(d.time);
          const hourKey = format(date, "yyyy-MM-dd HH");
          if (!hourMap.has(hourKey)) {
            hourMap.set(hourKey, { download: 0, upload: 0, date });
          }
          const existing = hourMap.get(hourKey);
          existing.download += d.download || 0;
          existing.upload += d.upload || 0;
        });

        aggregatedData = fullTimeline.map(time => {
          const hourKey = format(time, "yyyy-MM-dd HH");
          const match = hourMap.get(hourKey);
          return {
            time: format(time, "HH:mm"),
            download: match?.download || 0,
            upload: match?.upload || 0,
            date: time,
          };
        });
      } else if (effectiveInterval === "day") {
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
        fullTimeline = eachWeekOfInterval(
          { start: dateRange.from, end: dateRange.to },
          { weekStartsOn: 1 }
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
          name: '↓ Download (Rx)',
          data: downloadData,
          smooth: true,
          areaStyle: true,
          color: '#34d399',
        },
        {
          name: '↑ Upload (Tx)',
          data: uploadData,
          smooth: true,
          areaStyle: true,
          color: '#60a5fa',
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
  }, [data, effectiveInterval, dateRange]);

  if (compact) {
    return (
      <div className="h-full w-full opacity-60 hover:opacity-100 transition-opacity">
        {isLoading ? (
          <div className="h-full w-full flex items-center justify-center">
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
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

  const rateSuffix = effectiveInterval === 'hour' ? '/hr' : effectiveInterval === 'day' ? '/day' : effectiveInterval === 'week' ? '/wk' : effectiveInterval === 'month' ? '/mo' : '/yr';

  return (
    <div className="flex flex-col h-full bg-[#0a0b0e] relative group space-y-4 select-none">
      {/* Control Header Bar */}
      {showControls && (
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-zinc-800/80">
          <div className="flex items-center gap-2">
            <div className="w-1.5 h-4 bg-emerald-400 rounded-full" />
            <div className="flex flex-col">
              <span className="text-[12px] font-bold text-zinc-100 tracking-tight">Radius Traffic Trends</span>
              <span className="text-[9.5px] font-medium text-zinc-400">Live network traffic &amp; TimescaleDB telemetry</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-start sm:justify-end">
            {/* TYPE SWITCHER */}
            <div className="flex items-center bg-[#14161d] border border-zinc-800 h-7 p-0.5 rounded">
              <button
                type="button"
                onClick={() => setChartType('line')}
                className={cn(
                  "px-2.5 h-full text-[9.5px] font-bold transition-colors rounded-sm",
                  chartType === 'line' ? "bg-emerald-500 text-zinc-950 shadow-sm" : "text-zinc-400 hover:text-zinc-200"
                )}
              >
                Line
              </button>
              <button
                type="button"
                onClick={() => setChartType('bar')}
                className={cn(
                  "px-2.5 h-full text-[9.5px] font-bold transition-colors rounded-sm",
                  chartType === 'bar' ? "bg-emerald-500 text-zinc-950 shadow-sm" : "text-zinc-400 hover:text-zinc-200"
                )}
              >
                Bar
              </button>
            </div>

            {/* INTERVAL SELECTOR */}
            <div className="flex items-center bg-[#14161d] h-7 p-0.5 border border-zinc-800 rounded">
              {(["hour", "day", "week", "month", "year"] as const).map(i => (
                <button
                  key={i}
                  type="button"
                  onClick={() => handleGranularityChange(i)}
                  className={cn(
                    "px-2.5 h-full flex items-center justify-center text-[9.5px] font-bold tracking-wider uppercase transition-colors rounded-sm",
                    intervalSelection === i ? "text-zinc-950 bg-emerald-500 shadow-sm" : "text-zinc-400 hover:text-zinc-200"
                  )}
                >
                  {i}
                </button>
              ))}
            </div>

            {/* ACTIONS */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleGranularityChange("custom")}
                className={cn(
                  "flex items-center gap-1.5 px-2.5 h-7 text-[9.5px] font-bold border transition-colors rounded",
                  intervalSelection === "custom"
                    ? "bg-emerald-500 text-zinc-950 border-emerald-500 shadow-sm"
                    : "bg-[#14161d] text-zinc-400 border-zinc-800 hover:border-zinc-700 hover:text-zinc-200"
                )}
              >
                <IconCalendar className="w-3 h-3" />
                <span>Range</span>
              </button>

              <button
                type="button"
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
                className="flex items-center justify-center px-2.5 h-7 bg-[#14161d] text-zinc-400 border border-zinc-800 hover:text-zinc-200 hover:border-zinc-700 transition-colors rounded group"
                title="Export CSV"
              >
                <IconArrowDown className="w-3 h-3 rotate-180" />
                <span className="ml-1 text-[9.5px] font-bold">Export</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  refetch();
                }}
                className="flex items-center justify-center w-7 h-7 bg-[#14161d] text-zinc-400 border border-zinc-800 hover:text-zinc-200 hover:border-zinc-700 transition-colors rounded group"
                title="Refresh Stream"
              >
                <IconRefresh className={cn("w-3 h-3", isLoading && "animate-spin text-emerald-400")} />
              </button>
            </div>
          </div>
        </div>
      )}

      {showControls && (
        <AnimatePresence>
          {intervalSelection === "custom" && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              onAnimationComplete={() => setIsExpanded(true)}
              onAnimationStart={() => setIsExpanded(false)}
              className={cn("mb-4", isExpanded ? "overflow-visible" : "overflow-hidden")}
            >
              <div className="flex flex-col gap-3 w-full p-3 bg-[#14161d] border border-zinc-800 rounded-md">
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <div className="w-1.5 h-1.5 bg-emerald-400 rounded-full" />
                    <span className="text-[10px] font-bold text-zinc-300">Select Custom Observation Period</span>
                  </div>
                  <DateRangePicker
                    value={customRange}
                    onChange={(range) => setCustomRange(range)}
                    className="w-full sm:w-auto"
                  />
                </div>
                
                <div className="flex flex-col lg:flex-row items-center justify-between gap-3 pt-3 border-t border-zinc-800/80">
                  <div className="flex items-center gap-1.5 bg-[#0e1017] border border-zinc-800 h-7 p-0.5 w-full lg:w-auto rounded">
                    <button 
                      type="button"
                      onClick={() => setSelectedYear(y => y - 1)}
                      className="w-7 h-full flex items-center justify-center text-[10px] font-bold hover:bg-zinc-800 transition-colors"
                    >
                      &lt;
                    </button>
                    <div className="px-3 text-[10px] font-bold font-mono text-zinc-300 border-x border-zinc-800 h-full flex items-center bg-[#0a0b0e] min-w-[55px] justify-center">
                      {selectedYear}
                    </div>
                    <button 
                      type="button"
                      onClick={() => setSelectedYear(y => y + 1)}
                      className="w-7 h-full flex items-center justify-center text-[10px] font-bold hover:bg-zinc-800 transition-colors"
                    >
                      &gt;
                    </button>
                  </div>

                  <div className="grid grid-cols-6 sm:grid-cols-12 gap-1 flex-1 w-full">
                    {["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((m, idx) => {
                      const isSelected = customRange?.from && 
                        new Date(customRange.from).getMonth() === idx && 
                        new Date(customRange.from).getFullYear() === selectedYear &&
                        customRange.to &&
                        new Date(customRange.to).getMonth() === idx;

                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => {
                            const start = startOfMonth(new Date(selectedYear, idx));
                            const end = endOfMonth(new Date(selectedYear, idx));
                            setCustomRange({ from: start, to: end });
                          }}
                          className={cn(
                            "h-7 flex items-center justify-center text-[9px] font-bold transition-colors border rounded",
                            isSelected 
                              ? "bg-emerald-500 text-zinc-950 border-emerald-500 shadow-sm" 
                              : "bg-[#0e1017] text-zinc-400 border-zinc-800 hover:border-zinc-700 hover:text-zinc-200"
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

      {/* Main Body */}
      <div className="flex-1 flex flex-col relative z-10">
        {isError ? (
          <div className="flex-1 flex flex-col items-center justify-center min-h-[260px] bg-[#0e1017] border border-zinc-800/80 rounded-md">
            <div className="w-10 h-10 rounded border border-rose-500/50 bg-rose-500/10 flex items-center justify-center mb-3">
              <span className="text-rose-400 font-bold">!</span>
            </div>
            <h4 className="text-[11px] font-bold tracking-wider text-rose-400 mb-1">Network acquisition failure</h4>
            <p className="text-[10px] font-medium text-zinc-400 max-w-xs text-center mb-4">
              {error instanceof Error ? error.message : "The connection to the traffic stream was interrupted."}
            </p>
            <button
              type="button"
              onClick={() => refetch()}
              className="px-4 py-1 bg-emerald-500 text-zinc-950 text-[10px] font-bold hover:bg-emerald-400 transition-colors rounded"
            >
              Re-establish stream
            </button>
          </div>
        ) : isLoading && !data ? (
          <div className="space-y-4 animate-pulse">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div className="h-28 bg-[#0e1017] border border-zinc-800 rounded" />
              <div className="h-28 bg-[#0e1017] border border-zinc-800 rounded" />
            </div>
            <div className="h-64 bg-[#0e1017] border border-zinc-800 rounded" />
          </div>
        ) : xAxisData.length > 0 ? (
          <div className="space-y-4">
            {/* Telemetry Summary Cards */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {/* RX TELEMETRY */}
              <div className="p-3.5 bg-[#0e1017] border border-zinc-800/80 border-t-2 border-t-emerald-400 flex flex-col justify-between min-h-[120px] rounded-md shadow-sm">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      <p className="text-[9.5px] font-bold uppercase tracking-wider text-zinc-400">Total Ingress Volume (Rx)</p>
                    </div>
                    <IconArrowDown className="w-3.5 h-3.5 text-emerald-400" />
                  </div>
                  <div className="flex items-baseline gap-2">
                    <p className="text-[26px] font-bold tracking-tight text-zinc-100 font-mono leading-none">
                      {formatBytes(totalDown).split(' ')[0]}
                    </p>
                    <p className="text-[12px] font-bold font-mono text-emerald-400">
                      {formatBytes(totalDown).split(' ')[1]}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 pt-2.5 border-t border-zinc-800/80">
                  <div className="flex flex-col">
                    <span className="text-[8.5px] font-bold uppercase tracking-wider text-zinc-400 mb-0.5">Peak Ingress ({effectiveInterval})</span>
                    <span className="text-[10.5px] font-bold font-mono text-emerald-400">{formatBytes(peakDown)}{rateSuffix}</span>
                  </div>
                  <div className="flex flex-col">
                    <span className="text-[8.5px] font-bold uppercase tracking-wider text-zinc-400 mb-0.5">Avg Ingress ({effectiveInterval})</span>
                    <span className="text-[10.5px] font-bold font-mono text-zinc-300">{formatBytes(avgDown)}{rateSuffix}</span>
                  </div>
                </div>
              </div>

              {/* TX TELEMETRY */}
              <div className="p-3.5 bg-[#0e1017] border border-zinc-800/80 border-t-2 border-t-blue-400 flex flex-col justify-between min-h-[120px] rounded-md shadow-sm">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-blue-400" />
                      <p className="text-[9.5px] font-bold uppercase tracking-wider text-zinc-400">Total Egress Volume (Tx)</p>
                    </div>
                    <IconArrowUp className="w-3.5 h-3.5 text-blue-400" />
                  </div>
                  <div className="flex items-baseline gap-2">
                    <p className="text-[26px] font-bold tracking-tight text-zinc-100 font-mono leading-none">
                      {formatBytes(totalUp).split(' ')[0]}
                    </p>
                    <p className="text-[12px] font-bold font-mono text-blue-400">
                      {formatBytes(totalUp).split(' ')[1]}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 pt-2.5 border-t border-zinc-800/80">
                  <div className="flex flex-col">
                    <span className="text-[8.5px] font-bold uppercase tracking-wider text-zinc-400 mb-0.5">Peak Egress ({effectiveInterval})</span>
                    <span className="text-[10.5px] font-bold font-mono text-blue-400">{formatBytes(peakUp)}{rateSuffix}</span>
                  </div>
                  <div className="flex flex-col">
                    <span className="text-[8.5px] font-bold uppercase tracking-wider text-zinc-400 mb-0.5">Avg Egress ({effectiveInterval})</span>
                    <span className="text-[10.5px] font-bold font-mono text-zinc-300">{formatBytes(avgUp)}{rateSuffix}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Operational Context Strip */}
            <div className="p-3 bg-[#0e1017] border border-zinc-800/80 rounded-md">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="flex flex-col border-r border-zinc-800/80 pr-3">
                  <span className="text-[8.5px] font-bold uppercase tracking-wider text-zinc-400 mb-0.5">Data Points</span>
                  <span className="text-[11px] font-bold font-mono text-zinc-200">{xAxisData.length} pts</span>
                </div>
                <div className="flex flex-col lg:border-r border-zinc-800/80 lg:px-3">
                  <span className="text-[8.5px] font-bold uppercase tracking-wider text-zinc-400 mb-0.5">Sampling Window</span>
                  <span className="text-[11px] font-bold font-mono text-zinc-200">{effectiveInterval === 'hour' ? '60m' : '24h'}</span>
                </div>
                <div className="flex flex-col border-r border-zinc-800/80 lg:px-3">
                  <span className="text-[8.5px] font-bold uppercase tracking-wider text-zinc-400 mb-0.5">Target NAS IP</span>
                  <span className="text-[11px] font-bold font-mono text-zinc-200">{nasIp || '127.0.0.1'}</span>
                </div>
                <div className="flex flex-col lg:pl-3">
                  <span className="text-[8.5px] font-bold uppercase tracking-wider text-zinc-400 mb-0.5">Telemetry Link</span>
                  <div className="flex items-center gap-1.5">
                    <div className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-pulse" />
                    <span className="text-[11px] font-bold font-mono text-emerald-400">Connected</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Line Chart */}
            <div className="w-full bg-[#0e1017] border border-zinc-800/80 rounded-md p-3">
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
          <div className="flex-1 flex items-center justify-center min-h-[250px] bg-[#0e1017] border border-zinc-800/80 rounded-md">
            <WidgetStates.Empty
              title="No Telemetry Found"
              message="We couldn't find any network activity for this selected window."
            />
          </div>
        )}
      </div>
    </div>
  );
}

export default TrafficTrendChart;
