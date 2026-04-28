"use client";

import React, { useState } from "react";
import { 
    Calendar, 
    Filter, 
    ChevronDown, 
    RefreshCcw,
    Clock,
    Search,
    ShieldCheck,
    AlertTriangle,
    LayoutGrid,
    Server,
    Zap
} from "lucide-react";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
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
        <div className={cn("flex flex-col gap-4 p-4 bg-surface-subtle/10 backdrop-blur-3xl border border-white/[0.03] rounded-3xl relative overflow-hidden", className)}>
            <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 blur-[100px] rounded-full pointer-events-none" />
            
            <div className="flex flex-wrap items-center justify-between gap-6 relative z-10">
                {/* Granularity & Time */}
                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-1 bg-black/40 p-1.5 rounded-2xl border border-white/5 shadow-inner">
                        {(["hour", "day", "week", "month"] as MonitoringGranularity[]).map((g) => (
                            <button
                                key={g}
                                onClick={() => onGranularityChange(g)}
                                className={cn(
                                    "px-5 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all relative overflow-hidden",
                                    granularity === g 
                                        ? "text-primary-foreground" 
                                        : "text-muted-foreground/60 hover:text-foreground"
                                )}
                            >
                                {granularity === g && (
                                    <motion.div 
                                        layoutId="active-gran-filter"
                                        className="absolute inset-0 bg-primary shadow-glow-sm z-0"
                                        transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                                    />
                                )}
                                <span className="relative z-10">{g}</span>
                            </button>
                        ))}
                    </div>

                    <div className="h-10 w-px bg-white/10 mx-2" />

                    <Button 
                        variant="ghost" 
                        onClick={cycleLookback}
                        className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/80 hover:text-foreground gap-3 h-12 px-6 rounded-2xl border border-white/5 bg-white/[0.02] hover:bg-white/10 transition-all"
                    >
                        <Calendar size={14} className="text-primary" />
                        Last {range}d
                        <ChevronDown size={12} className="opacity-40" />
                    </Button>
                </div>

                {/* Search & Actions */}
                <div className="flex items-center gap-4">
                    <div className="relative group">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/40 group-focus-within:text-primary transition-colors" />
                        <input 
                            type="text" 
                            placeholder="Global Search..."
                            value={search}
                            onChange={e => applySearch(e.target.value)}
                            className="bg-black/30 border border-white/5 rounded-2xl py-3 pl-11 pr-6 text-[11px] font-bold tracking-tight w-64 focus:outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/20 transition-all placeholder:text-muted-foreground/20"
                        />
                    </div>

                    <button 
                        onClick={onRefresh}
                        disabled={isRefreshing}
                        className={cn(
                            "w-12 h-12 flex items-center justify-center rounded-2xl bg-surface-highlight/20 hover:bg-surface-highlight/40 transition-all text-muted-foreground hover:text-primary border border-white/5 shadow-xl shadow-black/20",
                            isRefreshing && "animate-spin text-primary border-primary/20 bg-primary/5 shadow-primary/10"
                        )}
                    >
                        <RefreshCcw size={18} />
                    </button>
                </div>
            </div>

            {/* Sub-Filters */}
            <div className="flex flex-wrap items-center gap-4 pt-4 border-t border-white/[0.05] relative z-10">
                {showStatus && (
                    <div className="flex items-center gap-2">
                        <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground/40 mr-2">Status:</span>
                        {(["all", "online", "offline"] as const).map((s) => (
                            <button
                                key={s}
                                onClick={() => applyStatus(s)}
                                className={cn(
                                    "flex items-center gap-2 px-4 py-2 rounded-xl text-[9px] font-black uppercase tracking-widest border transition-all",
                                    status === s
                                        ? "bg-primary/10 text-primary border-primary/20 shadow-glow-sm"
                                        : "bg-black/20 text-muted-foreground/60 border-white/5 hover:border-white/10"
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
                        <div className="h-8 w-px bg-white/5 mx-2" />
                        <div className="flex items-center gap-2">
                            <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground/40 mr-2">Context:</span>
                            {(["all", "nas", "profile"] as const).map((e) => (
                                <button
                                    key={e}
                                    onClick={() => applyEntity(e)}
                                    className={cn(
                                        "flex items-center gap-2 px-4 py-2 rounded-xl text-[9px] font-black uppercase tracking-widest border transition-all",
                                        entity === e
                                            ? "bg-secondary/10 text-secondary border-secondary/20 shadow-glow-sm"
                                            : "bg-black/20 text-muted-foreground/60 border-white/5 hover:border-white/10"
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

                <div className="ml-auto flex items-center gap-4">
                    <button
                        onClick={() => applyAnomalies(!anomalies)}
                        className={cn(
                            "flex items-center gap-2 px-4 py-2 rounded-xl text-[9px] font-black uppercase tracking-widest border transition-all group",
                            anomalies
                                ? "bg-amber-500/20 text-amber-400 border-amber-500/30 shadow-glow-sm"
                                : "bg-amber-500/10 text-amber-500 border-amber-500/20 hover:bg-amber-500/20"
                        )}
                    >
                        <Zap size={10} className="group-hover:scale-125 transition-transform" />
                        {anomalies ? "Anomalies On" : "Anomalies Only"}
                    </button>
                    <button onClick={clearAll} className="flex items-center gap-2 px-4 py-2 rounded-xl text-[9px] font-black uppercase tracking-widest bg-white/5 text-muted-foreground/60 border border-white/5 hover:text-foreground hover:bg-white/10 transition-all">
                        <Filter size={10} />
                        Clear All
                    </button>
                </div>
            </div>
        </div>
    );
}
