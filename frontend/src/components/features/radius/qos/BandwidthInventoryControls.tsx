// [2026-05-04] Antigravity
// CHANGE  : Completely overhauled BandwidthInventoryControls to achieve parity with NAS Infrastructure UI
// REASON  : Supporting advanced QoS filtering, preset persistence, and high-density NOC aesthetics
// IMPACT  : Bandwidth Profiles Registry
// REF     : BANDWIDTH-MGMT-IMPL, UI-UX-PROFESSIONALIZATION

"use client";

import React, { useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/Input';
import { 
    IconSearch, 
    IconRefresh, 
    IconX, 
    IconDeviceFloppy,
    IconAdjustmentsHorizontal,
    IconBolt
} from '@tabler/icons-react';
import type { BandwidthFilters, SavedBandwidthFilter } from './bandwidth-inventory.types';

interface BandwidthInventoryControlsProps {
    filters: BandwidthFilters;
    setFilters: (filters: BandwidthFilters) => void;
    savedFilters: SavedBandwidthFilter[];
    setSavedFilters: (filters: SavedBandwidthFilter[]) => void;
    presetName: string;
    setPresetName: (name: string) => void;
    isFilterPanelOpen: boolean;
    setIsFilterPanelOpen: (open: boolean) => void;
    isRefreshing: boolean;
    onRefresh: () => void;
    onClearFilters: () => void;
    activeFiltersCount: number;
    filteredCount: number;
    totalCount: number;
}

export function BandwidthInventoryControls({
    filters,
    setFilters,
    savedFilters,
    setSavedFilters,
    presetName,
    setPresetName,
    isFilterPanelOpen,
    setIsFilterPanelOpen,
    isRefreshing,
    onRefresh,
    onClearFilters,
    activeFiltersCount,
    filteredCount,
    totalCount
}: BandwidthInventoryControlsProps) {

    const updateFilter = useCallback(<K extends keyof BandwidthFilters>(key: K, value: BandwidthFilters[K]) => {
        setFilters({ ...filters, [key]: value });
    }, [filters, setFilters]);

    const togglePriority = useCallback((priority: number) => {
        const current = filters.priorities;
        const next = current.includes(priority)
            ? current.filter(p => p !== priority)
            : [...current, priority];
        updateFilter('priorities', next);
    }, [filters.priorities, updateFilter]);

    const handleSavePreset = () => {
        if (!presetName.trim()) return;
        const newPreset: SavedBandwidthFilter = {
            id: `preset-bandwidth-${Date.now()}`,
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
                        placeholder="Search bandwidth templates (Name, Priority, Description)..."
                        className="pl-10 h-10 bg-zinc-950 border-zinc-800 focus:bg-zinc-900 focus:border-zinc-700 focus:ring-0 focus:outline-none outline-none transition-all rounded-none text-xs font-medium placeholder:text-zinc-700 text-zinc-100"
                    />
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
                                {/* QoS Priority */}
                                <div className="space-y-4">
                                    <h4 className="text-[9px] font-bold uppercase tracking-[0.2em] text-zinc-400 border-l border-zinc-700 pl-2">QoS Priority</h4>
                                    <div className="flex flex-wrap gap-2">
                                        {[1, 2, 4, 8].map(p => (
                                            <FilterChip
                                                key={p}
                                                label={`P${p} ${p === 1 ? 'CRIT' : p === 2 ? 'HIGH' : p === 4 ? 'MED' : 'BEST'}`}
                                                active={filters.priorities.includes(p)}
                                                onClick={() => togglePriority(p)}
                                            />
                                        ))}
                                    </div>
                                </div>

                                {/* Burst Logic */}
                                <div className="space-y-4">
                                    <h4 className="text-[9px] font-bold uppercase tracking-[0.2em] text-zinc-400 border-l border-zinc-700 pl-2">Burst Logic</h4>
                                    <div className="flex flex-wrap gap-2">
                                        <FilterChip
                                            label="Burst Enabled"
                                            active={filters.hasBurst === true}
                                            onClick={() => updateFilter('hasBurst', filters.hasBurst === true ? null : true)}
                                        />
                                        <FilterChip
                                            label="Standard Only"
                                            active={filters.hasBurst === false}
                                            onClick={() => updateFilter('hasBurst', filters.hasBurst === false ? null : false)}
                                        />
                                    </div>
                                </div>

                                {/* Throughput Scale (Subtle placeholder for later) */}
                                <div className="space-y-4">
                                    <h4 className="text-[9px] font-bold uppercase tracking-[0.2em] text-zinc-400 border-l border-zinc-700 pl-2">Policy Status</h4>
                                    <div className="flex items-center gap-3">
                                        <div className="p-2 bg-zinc-950 border border-zinc-800">
                                            <IconBolt className="w-4 h-4 text-emerald-500" />
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="text-[10px] font-black text-zinc-100 uppercase tracking-widest">Compliant Registry</span>
                                            <span className="text-[9px] text-zinc-500 font-bold uppercase tracking-tight">Policies under QoS Governance</span>
                                        </div>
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
