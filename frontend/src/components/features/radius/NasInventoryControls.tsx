// [2026-05-01] Antigravity
// CHANGE  : Enhanced visibility of the Preset Persistence section (bottom area)
// REASON  : User feedback regarding low visibility; ensured WCAG AA compliance for bottom controls
// IMPACT  : NAS Inventory filtering interface (Presets section)
// REF     : UI-UX-PROFESSIONALIZATION

"use client";

import React, { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/Input';
import { 
    IconSearch, 
    IconRefresh, 
    IconX, 
    IconDeviceFloppy,
    IconAdjustmentsHorizontal
} from '@tabler/icons-react';
import type { NasInventoryFilters, SavedNasFilter } from './nas-inventory.types';

interface NasInventoryControlsProps {
    filters: NasInventoryFilters;
    setFilters: (filters: NasInventoryFilters) => void;
    savedFilters: SavedNasFilter[];
    setSavedFilters: (filters: SavedNasFilter[]) => void;
    presetName: string;
    setPresetName: (name: string) => void;
    recentSearches: string[];
    setRecentSearches: (searches: string[]) => void;
    searchSuggestions: string[];
    vendorOptions: string[];
    zoneOptions: string[];
    isFilterPanelOpen: boolean;
    setIsFilterPanelOpen: (open: boolean) => void;
    isRefreshing: boolean;
    onRefresh: () => void;
    onClearFilters: () => void;
    activeFiltersCount: number;
    pageSize: number;
    setPageSize: (size: number) => void;
    currentPage: number;
    totalPages: number;
    filteredCount: number;
    totalCount: number;
}

export function NasInventoryControls({
    filters,
    setFilters,
    savedFilters,
    setSavedFilters,
    presetName,
    setPresetName,
    searchSuggestions,
    vendorOptions,
    zoneOptions,
    isFilterPanelOpen,
    setIsFilterPanelOpen,
    isRefreshing,
    onRefresh,
    onClearFilters,
    activeFiltersCount,
    filteredCount,
    totalCount
}: NasInventoryControlsProps) {
    const [isSearchFocused, setIsSearchFocused] = useState(false);

    const updateFilter = useCallback(<K extends keyof NasInventoryFilters>(key: K, value: NasInventoryFilters[K]) => {
        setFilters({ ...filters, [key]: value });
    }, [filters, setFilters]);

    const toggleFilterArray = useCallback(<K extends 'vendors' | 'statuses' | 'zones'>(key: K, value: string) => {
        const current = filters[key] as string[];
        const next = current.includes(value)
            ? current.filter(v => v !== value)
            : [...current, value];
        updateFilter(key, next as unknown as NasInventoryFilters[K]);
    }, [filters, updateFilter]);

    const handleSavePreset = () => {
        if (!presetName.trim()) return;
        const newPreset: SavedNasFilter = {
            id: `preset-${Date.now()}`,
            name: presetName,
            filters: { ...filters }
        };
        setSavedFilters([newPreset, ...savedFilters].slice(0, 10));
        setPresetName('');
    };

    return (
        <div className="space-y-3">
            {/* Header Toolbar */}
            <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2.5">
                        <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">Registry Scope</span>
                        <div className="px-1.5 py-0.5 rounded-none bg-zinc-950 border border-zinc-800 text-zinc-100 text-[9px] font-bold tabular-nums">
                            {totalCount}
                        </div>
                    </div>
                    {filteredCount !== totalCount && (
                        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-none bg-amber-500/10 border border-amber-500/20">
                            <span className="text-[9px] font-bold uppercase tracking-wider text-amber-500">
                                {filteredCount} Matches
                            </span>
                        </div>
                    )}
                </div>

                <div className="flex items-center gap-5">
                    <button
                        onClick={onRefresh}
                        disabled={isRefreshing}
                        className="flex items-center text-[9px] font-bold uppercase tracking-widest text-zinc-400 hover:text-zinc-200 transition-colors disabled:opacity-30"
                    >
                        <IconRefresh className={cn("w-3 h-3 mr-1.5", isRefreshing && "animate-spin")} />
                        Refresh
                    </button>
                    <button
                        onClick={onClearFilters}
                        disabled={activeFiltersCount === 0 && !filters.query}
                        className="flex items-center text-[9px] font-bold uppercase tracking-widest text-zinc-400 hover:text-zinc-200 transition-colors disabled:opacity-30"
                    >
                        <IconX className="w-3 h-3 mr-1.5" />
                        Reset
                    </button>
                </div>
            </div>

            {/* Search Plane */}
            <div className="flex items-center gap-2">
                <div className="relative flex-1 group">
                    <IconSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-600 group-focus-within:text-zinc-300 transition-colors" />
                    <Input
                        value={filters.query}
                        onChange={(e) => updateFilter('query', e.target.value)}
                        onFocus={() => setIsSearchFocused(true)}
                        onBlur={() => setTimeout(() => setIsSearchFocused(false), 200)}
                        placeholder="Search infrastructure registry (IP, Name, Zone)..."
                        className="pl-10 h-10 bg-zinc-950 border-zinc-800 focus:bg-zinc-900 focus:border-zinc-700 focus:ring-0 focus:outline-none outline-none transition-all rounded-none text-xs font-medium placeholder:text-zinc-700 text-zinc-100"
                    />
                    
                    <AnimatePresence>
                        {isSearchFocused && searchSuggestions.length > 0 && (
                            <motion.div
                                initial={{ opacity: 0, y: 4 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: 4 }}
                                className="absolute top-full left-0 right-0 mt-1.5 p-1 bg-zinc-950 border border-zinc-800 rounded-none shadow-2xl z-50"
                            >
                                {searchSuggestions.map((suggestion) => (
                                    <button
                                        key={suggestion}
                                        onClick={() => updateFilter('query', suggestion)}
                                        className="w-full text-left px-3 py-2 rounded-sm text-[10px] font-bold uppercase tracking-wider text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors"
                                    >
                                        {suggestion}
                                    </button>
                                ))}
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>

                <button
                    onClick={() => setIsFilterPanelOpen(!isFilterPanelOpen)}
                    className={cn(
                        "h-10 px-5 rounded-none text-[9px] font-bold uppercase tracking-widest transition-all flex items-center border",
                        isFilterPanelOpen 
                            ? "bg-zinc-100 text-zinc-950 border-zinc-100" 
                            : "bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700"
                    )}
                >
                    <IconAdjustmentsHorizontal className="w-3.5 h-3.5 mr-2" />
                    Advanced
                    {activeFiltersCount > 0 && (
                        <div className={cn(
                            "ml-2 px-1.5 py-0.5 rounded-none text-[8px] font-black",
                            isFilterPanelOpen ? "bg-zinc-950 text-zinc-100" : "bg-zinc-800 text-zinc-100"
                        )}>
                            {activeFiltersCount}
                        </div>
                    )}
                </button>
            </div>

            {/* Expanded Analytics & Filters */}
            <AnimatePresence>
                {isFilterPanelOpen && (
                    <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden"
                    >
                        <div className="p-6 bg-zinc-900 border border-zinc-800 rounded-none space-y-8 shadow-2xl">
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                                {/* Architecture */}
                                <div className="space-y-4">
                                    <h4 className="text-[9px] font-bold uppercase tracking-[0.2em] text-zinc-400 border-l border-zinc-700 pl-2">Architecture</h4>
                                    <div className="flex flex-wrap gap-2">
                                        {vendorOptions.map(v => (
                                            <FilterChip
                                                key={v}
                                                label={v}
                                                active={filters.vendors.includes(v)}
                                                onClick={() => toggleFilterArray('vendors', v)}
                                            />
                                        ))}
                                    </div>
                                </div>

                                {/* Health Status */}
                                <div className="space-y-4">
                                    <h4 className="text-[9px] font-bold uppercase tracking-[0.2em] text-zinc-400 border-l border-zinc-700 pl-2">Health Status</h4>
                                    <div className="flex flex-wrap gap-2">
                                        {(['operational', 'warning', 'critical', 'offline', 'maintenance', 'unmanaged'] as const).map((s) => (
                                            <FilterChip
                                                key={s}
                                                label={s}
                                                active={filters.statuses.includes(s)}
                                                onClick={() => toggleFilterArray('statuses', s)}
                                            />
                                        ))}
                                    </div>
                                </div>

                                {/* Deployment Zone */}
                                <div className="space-y-4">
                                    <h4 className="text-[9px] font-bold uppercase tracking-[0.2em] text-zinc-400 border-l border-zinc-700 pl-2">Deployment Zone</h4>
                                    <div className="flex flex-wrap gap-2">
                                        {zoneOptions.map(z => (
                                            <FilterChip
                                                key={z}
                                                label={z}
                                                active={filters.zones.includes(z)}
                                                onClick={() => toggleFilterArray('zones', z)}
                                            />
                                        ))}
                                    </div>
                                </div>
                            </div>

                            {/* Preset Persistence */}
                            <div className="pt-6 border-t border-zinc-800 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                                <div className="flex flex-wrap items-center gap-3">
                                    <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-zinc-400">Active Presets</span>
                                    {savedFilters.length === 0 ? (
                                        <span className="text-[9px] text-zinc-400 italic font-medium tracking-wide">No saved configurations</span>
                                    ) : savedFilters.map(preset => (
                                        <button
                                            key={preset.id}
                                            onClick={() => setFilters(preset.filters)}
                                            className="px-3 py-1 rounded-none bg-zinc-900 border border-zinc-800 text-[9px] font-bold uppercase tracking-wider text-zinc-400 hover:text-zinc-100 hover:border-zinc-600 transition-all"
                                        >
                                            {preset.name}
                                        </button>
                                    ))}
                                </div>
                                <div className="flex items-center gap-2 bg-zinc-950 border border-zinc-800 rounded-none px-3 py-1.5 w-full md:w-auto focus-within:border-zinc-600 transition-all group">
                                    <Input
                                        value={presetName}
                                        onChange={(e) => setPresetName(e.target.value)}
                                        placeholder="PRESET IDENTIFIER..."
                                        className="h-5 bg-transparent border-0 text-[9px] font-bold uppercase tracking-[0.15em] focus:ring-0 focus:outline-none focus-visible:ring-0 w-44 p-0 placeholder:text-zinc-700 text-zinc-100"
                                    />
                                    <button 
                                        onClick={handleSavePreset} 
                                        className="text-zinc-400 hover:text-zinc-100 transition-colors p-1"
                                        title="Store current filters"
                                    >
                                        <IconDeviceFloppy className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

function FilterChip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
    return (
        <button
            onClick={onClick}
            className={cn(
                "px-3 py-1 rounded-none text-[9px] font-bold uppercase tracking-wider transition-all border",
                active 
                    ? "bg-zinc-100 border-zinc-100 text-zinc-950" 
                    : "bg-zinc-950 border-zinc-800 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200"
            )}
        >
            {label}
        </button>
    );
}