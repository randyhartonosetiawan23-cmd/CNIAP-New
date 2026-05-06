// [2026-05-05] Antigravity
// CHANGE  : Created IndustrialControlBar shared component
// REASON  : Standardize the registry control patterns (Page/Refresh/Intelligence/Presets)
// IMPACT  : NAS, Users, and all high-density registries
// REF     : UI-UX-CONSOLIDATION

import React, { useState, useRef, useEffect } from "react";
import { cn } from "@/lib/utils";
import { Input } from "./Input";
import { 
    IconSearch, 
    IconRefresh, 
    IconAdjustmentsHorizontal, 
    IconChevronDown,
    IconX
} from "@tabler/icons-react";
import { motion, AnimatePresence } from "framer-motion";

interface IndustrialControlBarProps {
    query: string;
    onQueryChange: (q: string) => void;
    placeholder?: string;
    onRefresh: () => void;
    isRefreshing?: boolean;
    onReset: () => void;
    pageSize?: number;
    onPageSizeChange?: (s: number) => void;
    isAdvancedOpen?: boolean;
    onToggleAdvanced: () => void;
    activeFiltersCount?: number;
    metadataLeft?: React.ReactNode;
    metadataRight?: React.ReactNode;
    children?: React.ReactNode;
}

export function IndustrialControlBar({
    query,
    onQueryChange,
    placeholder = "SEARCH REGISTRY...",
    onRefresh,
    isRefreshing = false,
    onReset,
    pageSize = 10,
    onPageSizeChange,
    isAdvancedOpen = false,
    onToggleAdvanced,
    activeFiltersCount = 0,
    metadataLeft,
    metadataRight,
    children
}: IndustrialControlBarProps) {
    const [isPageSizeOpen, setIsPageSizeOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);

    // Close dropdown on click outside
    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsPageSizeOpen(false);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const pageSizes = [10, 25, 50, 100];

    return (
        <div className="flex flex-col gap-3">
            {/* Top Row: Search & Action Matrix */}
            <div className="flex items-center gap-4">
                <div className="relative flex-1 group">
                    <IconSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-600 group-focus-within:text-zinc-300 transition-colors" />
                    <Input
                        value={query}
                        onChange={(e) => onQueryChange(e.target.value)}
                        placeholder={placeholder}
                        className="pl-10 h-10 bg-zinc-950 border-zinc-800 focus:bg-zinc-900 focus:border-zinc-700 transition-all rounded-none text-[10px] font-bold uppercase tracking-widest placeholder:text-zinc-700 text-zinc-100"
                    />
                </div>

                {/* Action Matrix: all controls share h-10 and consistent type treatment */}
                <div className="flex items-stretch border border-zinc-800 divide-x divide-zinc-800">
                    {onPageSizeChange && (
                        <div className="relative flex items-center bg-zinc-950" ref={dropdownRef}>
                            {/* Custom Dropdown Trigger */}
                            <button
                                onClick={() => setIsPageSizeOpen(!isPageSizeOpen)}
                                className="h-10 px-4 flex items-center gap-3 hover:bg-zinc-900 transition-colors group cursor-pointer"
                            >
                                <span className="text-[9px] font-bold tracking-[0.15em] uppercase text-zinc-500 whitespace-nowrap select-none">
                                    ROWS
                                </span>
                                <span className="text-[10px] font-bold font-mono tabular-nums text-zinc-100 min-w-[2ch]">
                                    {pageSize}
                                </span>
                                <IconChevronDown className={cn(
                                    "w-3.5 h-3.5 text-zinc-600 transition-transform duration-200",
                                    isPageSizeOpen ? "rotate-180 text-zinc-300" : "group-hover:text-zinc-400"
                                )} />
                            </button>

                            {/* Custom Dropdown Panel */}
                            <AnimatePresence>
                                {isPageSizeOpen && (
                                    <motion.div
                                        initial={{ opacity: 0, y: 4 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0, y: 4 }}
                                        transition={{ duration: 0.15, ease: "easeOut" }}
                                        className="absolute top-full right-0 mt-1 w-24 bg-zinc-950 border border-zinc-800 shadow-2xl z-50 py-1"
                                    >
                                        {pageSizes.map((size) => (
                                            <button
                                                key={size}
                                                onClick={() => {
                                                    onPageSizeChange(size);
                                                    setIsPageSizeOpen(false);
                                                }}
                                                className={cn(
                                                    "w-full px-4 py-2 text-left text-[10px] font-bold font-mono tabular-nums transition-colors flex items-center justify-between",
                                                    pageSize === size 
                                                        ? "text-zinc-100 bg-zinc-900" 
                                                        : "text-zinc-500 hover:text-zinc-200 hover:bg-zinc-900/50"
                                                )}
                                            >
                                                {size}
                                                {pageSize === size && (
                                                    <div className="w-1 h-1 bg-zinc-100" />
                                                )}
                                            </button>
                                        ))}
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>
                    )}

                    <button
                        onClick={onRefresh}
                        disabled={isRefreshing}
                        className="h-10 px-5 bg-zinc-950 hover:bg-zinc-900 text-[9px] font-bold uppercase tracking-widest text-zinc-300 hover:text-zinc-100 transition-all flex items-center gap-2.5 border-none disabled:opacity-50"
                    >
                        <IconRefresh className={cn("w-3.5 h-3.5", isRefreshing && "animate-spin")} />
                        REFRESH
                    </button>

                    <button
                        onClick={onToggleAdvanced}
                        className={cn(
                            "h-10 px-5 transition-all flex items-center gap-2.5 text-[9px] font-bold uppercase tracking-widest border-none",
                            isAdvancedOpen
                                ? "bg-zinc-100 text-zinc-950"
                                : "bg-zinc-950 text-zinc-300 hover:bg-zinc-900 hover:text-zinc-100"
                        )}
                    >
                        <IconAdjustmentsHorizontal className="w-3.5 h-3.5" />
                        FILTER
                        {activeFiltersCount > 0 && (
                            <div className={cn(
                                "ml-1 px-1.5 py-0.5 text-[8px] font-black leading-none",
                                isAdvancedOpen ? "bg-zinc-950 text-zinc-100" : "bg-zinc-800 text-zinc-100"
                            )}>
                                {activeFiltersCount}
                            </div>
                        )}
                    </button>

                    {activeFiltersCount > 0 && (
                        <button
                            onClick={onReset}
                            className="h-10 px-4 bg-red-950/20 hover:bg-red-900/30 text-red-400 hover:text-red-300 transition-all border-none"
                            title="CLEAR ALL FILTERS"
                        >
                            <IconX className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>
            </div>

            {/* Bottom Row: Registry Metadata */}
            <div className="flex items-center justify-between px-1">
                <div className="text-[9px] font-black uppercase tracking-[0.2em] text-zinc-400 italic">
                    {metadataLeft || "Sync stream active"}
                </div>
                <div className="flex items-center gap-2 px-2 py-0.5 bg-zinc-900/50 border border-zinc-800/50">
                    <div className="w-1.5 h-1.5 bg-emerald-500 animate-pulse" />
                    <span className="text-[8px] font-black uppercase tracking-widest text-emerald-500">
                        {metadataRight || "Registry Synchronized"}
                    </span>
                </div>
            </div>

            {/* Advanced Panel: Dynamic Filter Matrix */}
            <AnimatePresence>
                {isAdvancedOpen && children && (
                    <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden"
                    >
                        <div className="p-6 bg-zinc-900 border border-zinc-800 shadow-2xl relative">
                            {children}
                            
                            {/* Panel Close Trigger */}
                            <button 
                                onClick={onToggleAdvanced}
                                className="absolute top-4 right-4 p-1 text-zinc-500 hover:text-zinc-200 transition-colors"
                            >
                                <IconX className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

/**
 * Standardized Industrial Filter Chip
 */
export function IndustrialFilterChip({ 
    label, 
    active, 
    onClick 
}: { 
    label: string; 
    active: boolean; 
    onClick: () => void 
}) {
    return (
        <button
            onClick={onClick}
            className={cn(
                "px-3 py-1 rounded-none text-[9px] font-bold uppercase tracking-wider transition-all border",
                active 
                    ? "bg-zinc-100 border-zinc-100 text-zinc-950" 
                    : "bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-zinc-700 hover:text-zinc-100"
            )}
        >
            {label}
        </button>
    );
}

/**
 * Industrial Section Label for Filter Panels
 */
export function IndustrialFilterSection({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <div className="space-y-4">
            <h4 className="text-[9px] font-bold uppercase tracking-[0.2em] text-zinc-200 border-l border-zinc-700 pl-2">
                {title}
            </h4>
            <div className="flex flex-wrap gap-2">
                {children}
            </div>
        </div>
    );
}
