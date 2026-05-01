"use client";

import React, { useState } from "react";
import { 
    Calendar, 
    Filter, 
    ChevronDown, 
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

export type MonitoringGranularity = "hour" | "day" | "week" | "month";
export type MonitoringEntity = "all" | "nas" | "profile";
export type MonitoringStatus = "all" | "online" | "offline";
export type MonitoringRange = 7 | 30 | 90;

interface MonitoringFilterProps {
    granularity: MonitoringGranularity;
    onGranularityChange: (g: MonitoringGranularity) => void;
    onRefresh: () => void;
    isRefreshing?: boolean;
    className?: string;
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
    onRefresh,
    isRefreshing,
    className,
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

    const search = searchValue ?? internalSearch;
    const status = selectedStatus ?? internalStatus;
    const entity = selectedEntity ?? internalEntity;
    const anomalies = anomaliesOnly ?? internalAnomaliesOnly;
    const range = lookbackDays ?? internalLookbackDays;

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

    const cycleLookback = () => {
        const sequence: MonitoringRange[] = [7, 30, 90];
        const next = sequence[(sequence.indexOf(range) + 1) % sequence.length];
        onLookbackChange?.(next);
        if (lookbackDays === undefined) {
            setInternalLookbackDays(next);
        }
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
        <div className={cn("flex flex-col gap-3 p-3 md:p-4 bg-[#111318] border border-[#1f2230] rounded-md shadow-2xl relative overflow-hidden", className)}>
            <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500/5 blur-[100px] rounded-full pointer-events-none" />
            
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 md:gap-6 relative z-10">
                {/* Granularity & Time */}
                <div className="flex flex-wrap items-center gap-3 md:gap-4">
                    <div className="flex items-center gap-1 bg-[#0a0b0e] p-1 rounded-md border border-[#1f2230]">
                        {(["hour", "day", "week", "month"] as MonitoringGranularity[]).map((g) => (
                            <button
                                key={g}
                                onClick={() => onGranularityChange(g)}
                                className={cn(
                                    "px-3 md:px-4 py-1.5 rounded text-[10px] font-bold uppercase tracking-widest transition-all relative overflow-hidden",
                                    granularity === g 
                                        ? "text-blue-400 bg-blue-600/10 shadow-[0_0_12px_rgba(37,99,235,0.2)]" 
                                        : "text-zinc-500 hover:text-zinc-300"
                                )}
                            >
                                <span className="relative z-10">{g}</span>
                            </button>
                        ))}
                    </div>

                    <div className="hidden sm:block h-6 w-px bg-[#1f2230] mx-1" />

                    <Button 
                        variant="ghost" 
                        onClick={cycleLookback}
                        className="h-8 px-3 rounded-md bg-[#0a0b0e] border border-[#1f2230] hover:bg-[#161922] text-[10px] font-bold uppercase tracking-widest text-zinc-400 hover:text-blue-400 gap-2 transition-all"
                    >
                        <Calendar size={12} className="text-blue-500" />
                        Last {range}d
                        <ChevronDown size={10} className="opacity-40" />
                    </Button>
                </div>

                {/* Search & Actions */}
                <div className="flex items-center gap-2 md:gap-3">
                    <div className="relative group flex-1 md:flex-none">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-600 group-focus-within:text-blue-500 transition-colors" />
                        <input 
                            type="text" 
                            placeholder="SEARCH ANALYTICS..."
                            value={search}
                            onChange={e => applySearch(e.target.value)}
                            className="bg-[#0a0b0e] border border-[#1f2230] rounded-md h-8 pl-9 pr-4 text-[10px] font-bold tracking-widest uppercase w-full md:w-64 focus:outline-none focus:border-blue-500/50 transition-all placeholder:text-zinc-700"
                        />
                    </div>

                    <button 
                        onClick={onRefresh}
                        disabled={isRefreshing}
                        className={cn(
                            "w-8 h-8 flex shrink-0 items-center justify-center rounded-md bg-[#0a0b0e] hover:bg-blue-600/10 text-zinc-500 hover:text-blue-400 border border-[#1f2230] transition-all",
                            isRefreshing && "animate-spin text-blue-500 border-blue-500/20 bg-blue-500/5"
                        )}
                    >
                        <RefreshCcw size={14} />
                    </button>
                </div>
            </div>

            {/* Sub-Filters */}
            <div className="flex flex-wrap items-center gap-3 md:gap-4 pt-3 border-t border-[#1f2230] relative z-10">
                {showStatus && (
                    <div className="flex flex-wrap items-center gap-1.5 md:gap-2">
                        <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-zinc-600 mr-1 hidden sm:inline">Status</span>
                        {(["all", "online", "offline"] as const).map((s) => (
                            <button
                                key={s}
                                onClick={() => applyStatus(s)}
                                className={cn(
                                    "flex items-center gap-1.5 md:gap-2 px-2.5 md:px-3 py-1 rounded text-[9px] font-bold uppercase tracking-widest border transition-all",
                                    status === s
                                        ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                                        : "bg-zinc-900/50 text-zinc-500 border-[#1f2230] hover:border-zinc-700"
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
                        <div className="hidden md:block h-4 w-px bg-[#1f2230] mx-1" />
                        <div className="flex flex-wrap items-center gap-1.5 md:gap-2">
                            <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-zinc-600 mr-1 hidden sm:inline">Context</span>
                            {(["all", "nas", "profile"] as const).map((e) => (
                                <button
                                    key={e}
                                    onClick={() => applyEntity(e)}
                                    className={cn(
                                        "flex items-center gap-1.5 md:gap-2 px-2.5 md:px-3 py-1 rounded text-[9px] font-bold uppercase tracking-widest border transition-all",
                                        entity === e
                                            ? "bg-blue-600/10 text-blue-400 border-blue-500/20"
                                            : "bg-zinc-900/50 text-zinc-500 border-[#1f2230] hover:border-zinc-700"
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
                            "flex items-center gap-2 px-3 py-1 rounded text-[9px] font-bold uppercase tracking-widest border transition-all group flex-1 md:flex-none justify-center",
                            anomalies
                                ? "bg-amber-500/20 text-amber-500 border-amber-500/30"
                                : "bg-zinc-900/50 text-amber-500/60 border-[#1f2230] hover:bg-amber-500/10 hover:border-amber-500/30 hover:text-amber-500"
                        )}
                    >
                        <Zap size={10} className="group-hover:scale-110 transition-transform" />
                        {anomalies ? "Active" : "All"} Anomalies
                    </button>
                    <button onClick={clearAll} className="flex items-center gap-2 px-3 py-1 rounded text-[9px] font-bold uppercase tracking-widest bg-[#0a0b0e] text-zinc-500 border border-[#1f2230] hover:text-zinc-300 hover:bg-[#161922] transition-all flex-1 md:flex-none justify-center">
                        <Filter size={10} />
                        Reset
                    </button>
                </div>
            </div>
        </div>
    );
}
