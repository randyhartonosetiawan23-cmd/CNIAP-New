// [2026-05-14] Antigravity
// CHANGE  : Created ProfileFilterPanel for consolidated policy filtering
// REASON  : Consistency with NAS and Identity Registry operational standards
// IMPACT  : RADIUS Profiles/QoS filtering UX
// REF     : NOC-OPERATIONAL-REDSIGN, WINBOX-UX-REDESIGN

"use client";

import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';
import { 
    IconX, 
    IconAdjustmentsHorizontal
} from '@tabler/icons-react';
import type { ProfileFilters, ProfileStatus } from './profile-management.types';

interface ProfileFilterPanelProps {
    isOpen: boolean;
    onClose: () => void;
    filters: ProfileFilters;
    onFiltersChange: (filters: ProfileFilters) => void;
}

export function ProfileFilterPanel({
    isOpen,
    onClose,
    filters,
    onFiltersChange
}: ProfileFilterPanelProps) {

    const toggleStatus = (status: ProfileStatus) => {
        const next = filters.statuses.includes(status)
            ? filters.statuses.filter(s => s !== status)
            : [...filters.statuses, status];
        onFiltersChange({ ...filters, statuses: next });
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
                        {/* Status Filter */}
                        <div className="space-y-4">
                            <div className="flex items-center gap-2">
                                <div className="w-1 h-3 bg-emerald-500 rounded-full" />
                                <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-400">Policy Status</h4>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {(['active', 'disabled', 'scheduled', 'legacy'] as ProfileStatus[]).map((s) => (
                                    <FilterChip
                                        key={s}
                                        label={s}
                                        active={filters.statuses.includes(s)}
                                        onClick={() => toggleStatus(s)}
                                    />
                                ))}
                            </div>
                        </div>

                        {/* Integration Filter */}
                        <div className="space-y-4">
                            <div className="flex items-center gap-2">
                                <div className="w-1 h-3 bg-blue-500 rounded-full" />
                                <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-400">QoS Integration</h4>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                <FilterChip
                                    label="Has QoS Link"
                                    active={filters.withQos === true}
                                    onClick={() => onFiltersChange({ ...filters, withQos: filters.withQos === true ? null : true })}
                                />
                                <FilterChip
                                    label="Best Effort Only"
                                    active={filters.withQos === false}
                                    onClick={() => onFiltersChange({ ...filters, withQos: filters.withQos === false ? null : false })}
                                />
                            </div>
                        </div>

                        {/* Actions */}
                        <div className="flex flex-col justify-end items-end gap-4">
                            <button 
                                onClick={() => onFiltersChange({ ...filters, statuses: [], withQos: null })}
                                className="text-[10px] font-bold text-zinc-500 hover:text-zinc-300 transition-colors uppercase tracking-widest flex items-center gap-2"
                            >
                                <IconX size={14} />
                                Clear All Parameters
                            </button>
                            <button 
                                onClick={onClose}
                                className="px-6 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-[10px] font-black uppercase tracking-widest transition-all rounded-sm border border-zinc-700"
                            >
                                Apply Optimization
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
                "px-3 py-1.5 rounded-sm text-[10px] font-bold uppercase tracking-wider transition-all border",
                active 
                    ? "bg-zinc-100 border-zinc-100 text-zinc-950 shadow-[0_0_10px_rgba(255,255,255,0.1)]" 
                    : "bg-zinc-950 border-zinc-800 text-zinc-500 hover:border-zinc-700 hover:text-zinc-300"
            )}
        >
            {label}
        </button>
    );
}
