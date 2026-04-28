"use client";

import React, { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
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
            {/* Top Toolbar */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 px-1">
                <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/[0.03] border border-white/[0.05]">
                        <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-muted-foreground/60">Inventory Scope</span>
                        <Badge variant="outline" className="bg-primary/5 text-primary border-primary/20 font-bold">
                            {totalCount} Total
                        </Badge>
                    </div>
                    {filteredCount !== totalCount && (
                        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-500/[0.03] border border-amber-500/10">
                            <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-amber-500/60">Filtered</span>
                            <Badge variant="outline" className="bg-amber-500/5 text-amber-500 border-amber-500/20 font-bold">
                                {filteredCount} Matches
                            </Badge>
                        </div>
                    )}
                </div>

                <div className="flex items-center gap-2">
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={onRefresh}
                        disabled={isRefreshing}
                        className="h-9 px-3 text-[10px] font-bold uppercase tracking-[0.15em] text-muted-foreground hover:text-foreground"
                    >
                        <IconRefresh className={cn("w-3.5 h-3.5 mr-2", isRefreshing && "animate-spin")} />
                        Sync Registry
                    </Button>
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={onClearFilters}
                        disabled={activeFiltersCount === 0 && !filters.query}
                        className="h-9 px-3 text-[10px] font-bold uppercase tracking-[0.15em] text-muted-foreground hover:text-foreground"
                    >
                        <IconX className="w-3.5 h-3.5 mr-2" />
                        Clear All
                    </Button>
                </div>
            </div>

            {/* Search & Main Filter Toggle */}
            <div className="flex flex-col lg:flex-row gap-2">
                <div className="relative flex-1 group">
                    <IconSearch className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/40 group-focus-within:text-primary transition-colors" />
                    <Input
                        value={filters.query}
                        onChange={(e) => updateFilter('query', e.target.value)}
                        onFocus={() => setIsSearchFocused(true)}
                        onBlur={() => setTimeout(() => setIsSearchFocused(false), 200)}
                        placeholder="Search infrastructure by IP, name, or zone..."
                        className="pl-11 h-11 bg-white/[0.01] border-white/5 focus:bg-white/[0.03] focus:border-primary/30 transition-all rounded-xl text-sm font-bold"
                    />
                    
                    <AnimatePresence>
                        {isSearchFocused && searchSuggestions.length > 0 && (
                            <motion.div
                                initial={{ opacity: 0, y: 4 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: 4 }}
                                className="absolute top-full left-0 right-0 mt-2 p-2 bg-[#0a0b14] border border-white/10 rounded-xl shadow-2xl z-50 backdrop-blur-xl"
                            >
                                {searchSuggestions.map((suggestion) => (
                                    <button
                                        key={suggestion}
                                        onClick={() => updateFilter('query', suggestion)}
                                        className="w-full text-left px-3 py-2 rounded-xl text-sm text-muted-foreground hover:text-foreground hover:bg-white/5 transition-colors font-bold"
                                    >
                                        {suggestion}
                                    </button>
                                ))}
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>

                <Button
                    onClick={() => setIsFilterPanelOpen(!isFilterPanelOpen)}
                    variant={isFilterPanelOpen ? "default" : "outline"}
                    className={cn(
                        "h-11 px-6 rounded-xl text-[10px] font-bold uppercase tracking-[0.15em] transition-all",
                        isFilterPanelOpen ? "shadow-lg shadow-primary/20" : "bg-white/[0.01] border-white/5"
                    )}
                >
                    <IconAdjustmentsHorizontal className="w-4 h-4 mr-2" />
                    Advanced Filters
                    {activeFiltersCount > 0 && (
                        <span className="ml-2 px-1.5 py-0.5 rounded-full bg-white/20 text-[9px]">
                            {activeFiltersCount}
                        </span>
                    )}
                </Button>
            </div>

            {/* Expandable Filter Panel */}
            <AnimatePresence>
                {isFilterPanelOpen && (
                    <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden"
                    >
                        <Card className="p-6 bg-white/[0.01] border-white/5 rounded-2xl">
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                {/* Architecture */}
                                <div className="space-y-3">
                                    <h4 className="text-[10px] font-bold uppercase tracking-[0.15em] text-muted-foreground/40">Architecture</h4>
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
                                <div className="space-y-3">
                                    <h4 className="text-[10px] font-bold uppercase tracking-[0.15em] text-muted-foreground/40">Health Status</h4>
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
                                <div className="space-y-3">
                                    <h4 className="text-[10px] font-bold uppercase tracking-[0.15em] text-muted-foreground/40">Deployment Zone</h4>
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

                            {/* Preset Management */}
                            <div className="mt-8 pt-6 border-t border-white/5 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                                <div className="flex flex-wrap items-center gap-3">
                                    <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-muted-foreground/40">Saved Presets</span>
                                    {savedFilters.map(preset => (
                                        <button
                                            key={preset.id}
                                            onClick={() => setFilters(preset.filters)}
                                            className="px-3 py-1.5 rounded-lg bg-white/[0.03] border border-white/5 text-[10px] font-bold uppercase tracking-[0.15em] text-muted-foreground hover:text-foreground transition-all"
                                        >
                                            {preset.name}
                                        </button>
                                    ))}
                                </div>
                                <div className="flex items-center gap-2 bg-white/[0.02] border border-white/5 rounded-xl px-3 py-1.5 w-full md:w-auto">
                                    <Input
                                        value={presetName}
                                        onChange={(e) => setPresetName(e.target.value)}
                                        placeholder="Preset name..."
                                        className="h-7 bg-transparent border-0 text-[10px] font-bold uppercase tracking-wider focus-visible:ring-0 w-32 p-0"
                                    />
                                    <Button size="icon" variant="ghost" onClick={handleSavePreset} className="h-7 w-7 rounded-lg">
                                        <IconDeviceFloppy className="w-3.5 h-3.5" />
                                    </Button>
                                </div>
                            </div>
                        </Card>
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
                "px-3 py-1.5 rounded-xl text-[10px] font-bold uppercase tracking-[0.1em] transition-all border",
                active 
                    ? "bg-primary/10 border-primary/30 text-primary" 
                    : "bg-white/[0.01] border-white/5 text-muted-foreground/60 hover:border-white/20 hover:text-muted-foreground"
            )}
        >
            {label}
        </button>
    );
}