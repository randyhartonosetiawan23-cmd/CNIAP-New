// [2026-05-18] engineer@sistem.id
// CHANGE  : Standardized border radius from rounded-sm to rounded (4px level 2 rounding) for Filter Chips and Apply buttons.
// REASON  : Satisfy visual parity request with NAS operational dashboard.
// IMPACT  : Policy Engine filter panel styling.
// REF     : BORDER-RADIUS-HARMONIZATION-2

"use client";

import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';
import { Close as IconX } from '@carbon/icons-react';

interface PolicyFilters {
    scopes: string[];
    effects: string[];
    status: string | null;
}

interface PolicyFilterPanelProps {
    isOpen: boolean;
    onClose: () => void;
    filters: PolicyFilters;
    onFiltersChange: (filters: PolicyFilters) => void;
}

export function PolicyFilterPanel({
    isOpen,
    onClose,
    filters,
    onFiltersChange
}: PolicyFilterPanelProps) {

    const toggleFilter = (key: keyof PolicyFilters, value: string) => {
        const current = filters[key];
        if (Array.isArray(current)) {
            const next = current.includes(value)
                ? current.filter(v => v !== value)
                : [...current, value];
            onFiltersChange({ ...filters, [key]: next });
        } else {
            onFiltersChange({ ...filters, [key]: current === value ? null : value });
        }
    };

    return (
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="bg-[#111113] border-b border-zinc-800/50 overflow-hidden"
                >
                    <div className="p-6 grid grid-cols-1 md:grid-cols-3 gap-8 max-w-7xl mx-auto">
                        {/* Scope Filter */}
                        <div className="space-y-4">
                            <div className="flex items-center gap-2">
                                <div className="w-1 h-3 bg-blue-500 rounded-full" />
                                <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-400">Enforcement Scope</h4>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {['authorization', 'accounting', 'coa', 'global'].map((s) => (
                                    <FilterChip
                                        key={s}
                                        label={s}
                                        active={filters.scopes.includes(s)}
                                        onClick={() => toggleFilter('scopes', s)}
                                    />
                                ))}
                            </div>
                        </div>

                        {/* Effect Filter */}
                        <div className="space-y-4">
                            <div className="flex items-center gap-2">
                                <div className="w-1 h-3 bg-amber-500 rounded-full" />
                                <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-400">Rule Effect</h4>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {['permit', 'deny', 'rate-limit', 'redirect'].map((e) => (
                                    <FilterChip
                                        key={e}
                                        label={e}
                                        active={filters.effects.includes(e)}
                                        onClick={() => toggleFilter('effects', e)}
                                    />
                                ))}
                            </div>
                        </div>

                        {/* Actions */}
                        <div className="flex flex-col justify-end items-end gap-4">
                            <button 
                                onClick={() => onFiltersChange({ scopes: [], effects: [], status: null })}
                                className="text-[10px] font-bold text-zinc-500 hover:text-zinc-300 transition-colors uppercase tracking-widest flex items-center gap-2"
                            >
                                <IconX size={14} />
                                Reset Filter Pipeline
                            </button>
                            <button 
                                onClick={onClose}
                                className="px-6 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-[10px] font-black uppercase tracking-widest transition-all rounded border border-zinc-700"
                            >
                                Apply Parameters
                            </button>
                        </div>
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}

function FilterChip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
    return (
        <button
            onClick={onClick}
            className={cn(
                "px-3 py-1.5 rounded text-[10px] font-bold uppercase tracking-wider transition-all border",
                active 
                    ? "bg-zinc-100 border-zinc-100 text-zinc-950 shadow-[0_0_10px_rgba(255,255,255,0.1)]" 
                    : "bg-zinc-950 border-zinc-800 text-zinc-500 hover:border-zinc-700 hover:text-zinc-300"
            )}
        >
            {label}
        </button>
    );
}
