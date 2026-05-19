// [2026-05-18] engineer@sistem.id
// CHANGE  : Standardized top offset, heights, Carbon icons, border roundings, and sentence-casing in UserFilterPanel to match NasFilterPanel NOC standards.
// REASON  : User request: complete redesign to achieve NOC-grade parity with NAS workspace
// IMPACT  : RADIUS Users advanced filter panel styling and layout
// REF     : NOC-OPERATIONAL-REDSIGN, WINBOX-UX-REDESIGN

"use client";

import React, { useEffect } from 'react';
import { cn } from '@/lib/utils';
import { 
    Close as X, 
    Filter, 
    Tag as Tags, 
    Activity 
} from '@carbon/icons-react';
import type { UserFilters } from './user-management.types';

interface UserFilterPanelProps {
    isOpen: boolean;
    onClose: () => void;
    filters: UserFilters;
    onFiltersChange: (filters: UserFilters) => void;
    availableGroups: string[];
}

export function UserFilterPanel({ isOpen, onClose, filters, onFiltersChange, availableGroups }: UserFilterPanelProps) {
    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    const toggleStatus = (status: 'online' | 'offline') => {
        const newStatuses = filters.statuses.includes(status)
            ? filters.statuses.filter(s => s !== status)
            : [...filters.statuses, status];
        onFiltersChange({ ...filters, statuses: newStatuses });
    };

    const toggleGroup = (group: string) => {
        const newGroups = filters.groups.includes(group)
            ? filters.groups.filter(g => g !== group)
            : [...filters.groups, group];
        onFiltersChange({ ...filters, groups: newGroups });
    };

    const clearFilters = () => {
        onFiltersChange({
            query: filters.query,
            statuses: [],
            groups: []
        });
    };

    return (
        <>
        <div className="fixed inset-0 z-[59]" onClick={onClose} />
        <div className="fixed top-[64px] right-0 w-80 h-[calc(100vh-64px)] bg-[#0c0c0d] border-l border-zinc-800/60 shadow-xl z-[60] flex flex-col animate-in slide-in-from-right duration-200">
            <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800/40">
                <div className="flex items-center gap-2">
                    <Filter size={16} className="text-zinc-400" />
                    <h3 className="text-[13px] font-semibold text-zinc-100 tracking-tight">Advanced filters</h3>
                </div>
                <button onClick={onClose} className="p-1 hover:bg-zinc-800 text-zinc-500 transition-colors active:scale-90 rounded">
                    <X size={16} />
                </button>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-8">
                {/* Status Section */}
                <div className="space-y-3">
                    <div className="flex items-center gap-2 text-zinc-500">
                        <Activity size={12} />
                        <span className="text-[11px] font-semibold tracking-tight">Operational state</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        {(['online', 'offline'] as const).map(status => (
                            <button
                                key={status}
                                onClick={() => toggleStatus(status)}
                                className={cn(
                                    "px-3 py-2 text-[11px] font-medium transition-all border text-left active:scale-[0.98] rounded tracking-wide",
                                    filters.statuses.includes(status)
                                        ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                                        : "bg-zinc-900 border-zinc-800 text-zinc-500 hover:border-zinc-700"
                                )}
                            >
                                {status === 'online' ? 'Active' : 'Disconnected'}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Groups Section */}
                <div className="space-y-3">
                    <div className="flex items-center gap-2 text-zinc-500">
                        <Tags size={12} />
                        <span className="text-[11px] font-semibold tracking-tight">Policy groups</span>
                    </div>
                    <div className="grid grid-cols-1 gap-1">
                        {availableGroups.length === 0 ? (
                            <p className="text-[11px] text-zinc-600 italic px-3 py-2 tracking-tight">No policy groups discovered in registry.</p>
                        ) : (
                            availableGroups.map(group => (
                                <button
                                    key={group}
                                    onClick={() => toggleGroup(group)}
                                    className={cn(
                                        "w-full flex items-center justify-between px-3 py-2 text-[11px] font-medium border transition-all active:scale-[0.98] font-mono rounded",
                                        filters.groups.includes(group)
                                            ? "bg-amber-500/10 border-amber-500/20 text-amber-500"
                                            : "bg-transparent border-transparent text-zinc-500 hover:bg-zinc-900/50"
                                    )}
                                >
                                    {group}
                                    {filters.groups.includes(group) && <div className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-pulse shadow-[0_0_8px_rgba(245,158,11,0.5)]" />}
                                </button>
                            ))
                        )}
                    </div>
                </div>
            </div>

            <div className="p-6 border-t border-zinc-800/40 bg-zinc-900/20 flex items-center gap-3">
                <button
                    onClick={clearFilters}
                    className="flex-1 py-2 text-[12px] font-bold text-zinc-500 hover:text-zinc-200 transition-colors rounded"
                >
                    Reset filters
                </button>
                <button
                    onClick={onClose}
                    className="flex-1 py-2 bg-zinc-100 hover:bg-white text-zinc-950 text-[12px] font-black transition-all active:scale-95 rounded"
                >
                    Apply filters
                </button>
            </div>
        </div>
        </>
    );
}
