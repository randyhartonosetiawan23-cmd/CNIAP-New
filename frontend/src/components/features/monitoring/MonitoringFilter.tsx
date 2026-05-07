"use client";

import React, { useState } from "react";
import { 
    Calendar, 
    Filter, 
    RefreshCcw,
    Search,
    ShieldCheck,
    AlertTriangle,
    LayoutGrid,
    Server,
    Zap
} from "lucide-react";
// [CLEANUP] Remove unused framer-motion imports
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/Select";
import { DateRangePicker, type DateRange } from "@/components/ui/DateRangePicker";

export type MonitoringGranularity = "hour" | "day" | "week" | "month" | "year";
export type MonitoringEntity = "all" | "nas" | "profile";
export type MonitoringStatus = "all" | "online" | "offline";
export type MonitoringRange = 7 | 30 | 90;

export interface MonitoringNasOption {
    label: string;
    value: string;
    helper?: string;
}

interface MonitoringFilterProps {
    granularity: MonitoringGranularity;
    onGranularityChange: (g: MonitoringGranularity) => void;
    onCustomDateRangeChange?: (range: DateRange | undefined) => void;
    onRefresh: () => void;
    isRefreshing?: boolean;
    className?: string;
    eyebrow?: string;
    title?: string;
    subtitle?: string;
    statusLabel?: string;
    searchPlaceholder?: string;
    nasOptions?: MonitoringNasOption[];
    selectedNas?: string;
    onNasChange?: (value: string) => void;
    showStatus?: boolean;
    showEntities?: boolean;
    searchValue?: string;
    onSearchChange?: (value: string) => void;
    selectedStatus?: MonitoringStatus;
    onStatusChange?: (value: MonitoringStatus) => void;
    selectedEntity?: MonitoringEntity;
    onEntityChange?: (value: MonitoringEntity) => void;
    anomaliesOnly?: boolean;
    onAnomaliesChange?: (value: boolean) => void;
    lookbackDays?: MonitoringRange;
    onLookbackChange?: (value: MonitoringRange) => void;
    onClearAll?: () => void;
}

export function MonitoringFilter({
    granularity,
    onGranularityChange,
    onCustomDateRangeChange,
    onRefresh,
    isRefreshing,
    className,
    eyebrow = "RADIUS CONTROL",
    title = "Global Control",
    subtitle = "Filter live authentication, session, and infrastructure signals without losing the registry context.",
    statusLabel = "Customizable",
    searchPlaceholder = "Search radius data...",
    nasOptions,
    selectedNas,
    onNasChange,
    showStatus = true,
    showEntities = true,
    searchValue,
    onSearchChange,
    selectedStatus,
    onStatusChange,
    selectedEntity,
    onEntityChange,
    anomaliesOnly,
    onAnomaliesChange,
    lookbackDays,
    onLookbackChange,
    onClearAll
}: MonitoringFilterProps) {
    const [internalSearch, setInternalSearch] = useState("");
    const [internalStatus, setInternalStatus] = useState<MonitoringStatus>("all");
    const [internalEntity, setInternalEntity] = useState<MonitoringEntity>("all");
    const [internalAnomaliesOnly, setInternalAnomaliesOnly] = useState(false);
    const [internalLookbackDays, setInternalLookbackDays] = useState<MonitoringRange>(30);
    const [showCustomDateRange, setShowCustomDateRange] = useState(false);
    const [customDateRange, setCustomDateRange] = useState<DateRange | undefined>();

    const search = searchValue ?? internalSearch;
    const status = selectedStatus ?? internalStatus;
    const entity = selectedEntity ?? internalEntity;
    const anomalies = anomaliesOnly ?? internalAnomaliesOnly;
    const range = lookbackDays ?? internalLookbackDays;
    const activeNas = selectedNas ?? "all";

    const applySearch = (value: string) => {
        onSearchChange?.(value);
        if (searchValue === undefined) {
            setInternalSearch(value);
        }
    };

    const applyStatus = (value: MonitoringStatus) => {
        onStatusChange?.(value);
        if (selectedStatus === undefined) {
            setInternalStatus(value);
        }
    };

    const applyEntity = (value: MonitoringEntity) => {
        onEntityChange?.(value);
        if (selectedEntity === undefined) {
            setInternalEntity(value);
        }
    };

    const applyAnomalies = (value: boolean) => {
        onAnomaliesChange?.(value);
        if (anomaliesOnly === undefined) {
            setInternalAnomaliesOnly(value);
        }
    };

    const applyNas = (value: string) => {
        onNasChange?.(value);
    };

    const clearAll = () => {
        onClearAll?.();
        applySearch("");
        applyStatus("all");
        applyEntity("all");
        applyAnomalies(false);
        onLookbackChange?.(30);
        if (lookbackDays === undefined) {
            setInternalLookbackDays(30);
        }
    };

    return (
        <div className={cn("relative overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950/90 shadow-[0_24px_70px_rgba(0,0,0,0.35)]", className)}>
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-zinc-700 to-transparent" />
            <div className="absolute -top-24 right-0 h-64 w-64 rounded-full bg-cyan-500/5 blur-3xl pointer-events-none" />

            <div className="relative z-10 p-4 md:p-5 space-y-4">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="space-y-2 min-w-0">
                        <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-zinc-900 border border-zinc-800 text-[9px] font-black uppercase tracking-[0.24em] text-zinc-400">
                            <span className="h-1.5 w-1.5 rounded-full bg-success" />
                            {eyebrow}
                        </div>
                        <div className="space-y-1">
                            <h2 className="text-lg md:text-xl font-black tracking-tight text-zinc-50">
                                {title}
                            </h2>
                            <p className="max-w-2xl text-[11px] md:text-xs leading-relaxed text-zinc-500">
                                {subtitle}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 self-start rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-[9px] font-black uppercase tracking-[0.22em] text-zinc-300">
                        <span className="h-1.5 w-1.5 rounded-full bg-zinc-200" />
                        {statusLabel}
                    </div>
                </div>

                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 md:gap-6 relative z-10">
                    {/* Granularity & Time */}
                    <div className="flex flex-wrap items-center gap-2 md:gap-3">
                        <div className="flex items-center gap-0.5 bg-zinc-900 p-0.5 rounded-lg border border-zinc-800 shadow-[0_0_0_1px_rgba(255,255,255,0.03)]">
                        {(["hour", "day", "week", "month", "year"] as MonitoringGranularity[]).map((g) => (
                            <button
                                key={g}
                                onClick={() => onGranularityChange(g)}
                                className={cn(
                                    "px-2.5 md:px-3 py-1 rounded-md text-[9px] font-black uppercase tracking-wide transition-all relative overflow-hidden",
                                    granularity === g 
                                        ? "text-zinc-50 bg-zinc-800 shadow-[0_0_0_1px_rgba(255,255,255,0.08)]" 
                                        : "text-zinc-500 hover:text-zinc-100 hover:bg-zinc-700/50"
                                )}
                            >
                                <span className="relative z-10">{g}</span>
                            </button>
                        ))}
                        </div>

                        <div className="hidden sm:block h-6 w-px bg-zinc-800 mx-1" />

                        {nasOptions && nasOptions.length > 0 && (
                            <div className="space-y-1">
                                <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-zinc-600 hidden sm:inline ml-1">NAS</span>
                                <Select value={activeNas} onValueChange={applyNas}>
                                    <SelectTrigger className="h-9 w-[190px] rounded-xl border-zinc-800 bg-zinc-900 text-[10px] font-bold uppercase tracking-widest text-zinc-100">
                                        <SelectValue placeholder="All NAS" />
                                    </SelectTrigger>
                                    <SelectContent className="w-[220px] border-zinc-800 bg-zinc-950 shadow-2xl">
                                        <SelectItem value="all">
                                            <div className="flex flex-col items-start gap-0.5">
                                                <span className="text-[10px] font-bold uppercase tracking-widest">All NAS</span>
                                                <span className="text-[9px] font-medium normal-case tracking-normal text-zinc-500">Unscoped control view</span>
                                            </div>
                                        </SelectItem>
                                        {nasOptions.map((option) => (
                                            <SelectItem key={option.value} value={option.value}>
                                                <div className="flex flex-col items-start gap-0.5">
                                                    <span className="text-[10px] font-bold uppercase tracking-widest">{option.label}</span>
                                                    <span className="text-[9px] font-medium normal-case tracking-normal text-zinc-500">{option.helper || option.value}</span>
                                                </div>
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        )}

                        <Button 
                            variant="ghost" 
                            onClick={() => setShowCustomDateRange(!showCustomDateRange)}
                            className={cn(
                                "h-8 px-2.5 rounded-lg text-[9px] font-black uppercase tracking-wide gap-1.5 transition-all shadow-[0_0_0_1px_rgba(255,255,255,0.03)]",
                                showCustomDateRange
                                    ? "bg-zinc-800 border border-zinc-700 text-zinc-100 hover:bg-zinc-700"
                                    : "bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800"
                            )}
                        >
                            <Calendar size={11} className={showCustomDateRange ? "text-cyan-400" : "text-zinc-500"} />
                            {showCustomDateRange ? "Custom Date" : `Last ${range}D`}
                        </Button>
                    </div>

                    {/* Search & Actions */}
                    <div className="flex items-center gap-2 md:gap-3">
                        <div className="relative group flex-1 md:flex-none">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-600 group-focus-within:text-zinc-300 transition-colors" />
                            <input 
                                type="text" 
                                placeholder={searchPlaceholder}
                                value={search}
                                onChange={e => applySearch(e.target.value)}
                                className="bg-zinc-900 border border-zinc-800 rounded-xl h-9 pl-9 pr-4 text-[10px] font-bold tracking-widest uppercase w-full md:w-72 focus:outline-none focus:border-zinc-600 transition-all placeholder:text-zinc-700"
                            />
                        </div>

                        <button 
                            onClick={onRefresh}
                            disabled={isRefreshing}
                            className={cn(
                                "w-9 h-9 flex shrink-0 items-center justify-center rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-500 hover:text-zinc-100 border border-zinc-800 transition-all",
                                isRefreshing && "animate-spin text-zinc-100 border-zinc-700 bg-zinc-800"
                            )}
                        >
                            <RefreshCcw size={14} />
                        </button>
                    </div>
                </div>

                {/* Custom Date Range Picker */}
                {showCustomDateRange && (
                    <div className="w-full pt-3 border-t border-zinc-800 relative z-10">
                        <DateRangePicker 
                            value={customDateRange} 
                            onChange={(range) => {
                                setCustomDateRange(range);
                                onCustomDateRangeChange?.(range);
                            }}
                            className="w-full"
                        />
                    </div>
                )}

                {/* Sub-Filters */}
                <div className="flex flex-wrap items-center gap-3 md:gap-4 pt-3 border-t border-zinc-800 relative z-10">
                    {showStatus && (
                        <div className="flex flex-wrap items-center gap-1.5 md:gap-2">
                                <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-zinc-600 mr-1 hidden sm:inline">State</span>
                            {(["all", "online", "offline"] as const).map((s) => (
                                <button
                                    key={s}
                                    onClick={() => applyStatus(s)}
                                    className={cn(
                                        "flex items-center gap-1.5 md:gap-2 px-2.5 md:px-3 py-1 rounded-lg text-[9px] font-bold uppercase tracking-widest border transition-all",
                                        status === s
                                            ? "bg-zinc-100 text-zinc-950 border-zinc-100"
                                            : "bg-zinc-900 text-zinc-500 border-zinc-800 hover:border-zinc-700 hover:text-zinc-200"
                                    )}
                                >
                                    {s === 'online' && <ShieldCheck size={10} />}
                                    {s === 'offline' && <AlertTriangle size={10} />}
                                    {s}
                                </button>
                            ))}
                        </div>
                    )}

                    {showEntities && (
                        <>
                            <div className="hidden md:block h-4 w-px bg-zinc-800 mx-1" />
                            <div className="flex flex-wrap items-center gap-1.5 md:gap-2">
                                <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-zinc-600 mr-1 hidden sm:inline">Scope</span>
                                {(["all", "nas", "profile"] as const).map((e) => (
                                    <button
                                        key={e}
                                        onClick={() => applyEntity(e)}
                                        className={cn(
                                            "flex items-center gap-1.5 md:gap-2 px-2.5 md:px-3 py-1 rounded-lg text-[9px] font-bold uppercase tracking-widest border transition-all",
                                            entity === e
                                                ? "bg-zinc-100 text-zinc-950 border-zinc-100"
                                                : "bg-zinc-900 text-zinc-500 border-zinc-800 hover:border-zinc-700 hover:text-zinc-200"
                                        )}
                                    >
                                        {e === 'nas' && <Server size={10} />}
                                        {e === 'profile' && <LayoutGrid size={10} />}
                                        {e}
                                    </button>
                                ))}
                            </div>
                        </>
                    )}

                    <div className="md:ml-auto flex flex-wrap items-center gap-2 md:gap-3 w-full md:w-auto">
                        <button
                            onClick={() => applyAnomalies(!anomalies)}
                            className={cn(
                                "flex items-center gap-2 px-3 py-1 rounded-lg text-[9px] font-bold uppercase tracking-widest border transition-all group flex-1 md:flex-none justify-center",
                                anomalies
                                    ? "bg-zinc-100 text-zinc-950 border-zinc-100"
                                    : "bg-zinc-900 text-zinc-500 border-zinc-800 hover:bg-zinc-800 hover:border-zinc-700 hover:text-zinc-200"
                            )}
                        >
                            <Zap size={10} className="group-hover:scale-110 transition-transform" />
                            {anomalies ? "Filtered" : "All"} Anomalies
                        </button>
                        <button onClick={clearAll} className="flex items-center gap-2 px-3 py-1 rounded-lg text-[9px] font-bold uppercase tracking-widest bg-zinc-900 text-zinc-500 border border-zinc-800 hover:text-zinc-200 hover:bg-zinc-800 transition-all flex-1 md:flex-none justify-center">
                            <Filter size={10} />
                            Reset
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
