// [2026-05-11] Antigravity
// CHANGE  : Created UserFilterPanel for high-density identity filtering
// REASON  : Implement professional NOC filtering capabilities mirroring NAS structure
// IMPACT  : RADIUS Users operational interface UX
// REF     : NOC-FILTER-SYSTEM

"use client";

import React, { useEffect } from 'react';
import { cn } from '@/lib/utils';
import { 
    IconX as X, 
    IconFilter as Filter, 
    IconTags as Tags, 
    IconActivity as Activity 
} from '@tabler/icons-react';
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
        <div className="fixed top-[80px] right-0 w-80 h-[calc(100vh-80px)] bg-[#0c0c0d] border-l border-zinc-800/60 shadow-xl z-[60] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800/40">
                <div className="flex items-center gap-2">
                    <Filter size={16} className="text-zinc-400" />
                    <h3 className="text-[13px] font-semibold text-zinc-100 tracking-tight uppercase">Advanced User Filtering</h3>
                </div>
                <button onClick={onClose} className="p-1 hover:bg-zinc-800 text-zinc-500 transition-colors active:scale-90">
                    <X size={16} />
                </button>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-8">
                {/* Status Section */}
                <div className="space-y-3">
                    <div className="flex items-center gap-2 text-zinc-500">
                        <Activity size={12} />
                        <span className="text-[11px] font-semibold tracking-tight uppercase">Operational State</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        {(['online', 'offline'] as const).map(status => (
                            <button
                                key={status}
                                onClick={() => toggleStatus(status)}
                                className={cn(
                                    "px-3 py-2 text-[11px] font-medium transition-all border text-left active:scale-[0.98] uppercase tracking-wider",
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
                        <span className="text-[11px] font-semibold tracking-tight uppercase">Policy Groups</span>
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
                                        "w-full flex items-center justify-between px-3 py-2 text-[11px] font-medium border transition-all active:scale-[0.98] uppercase tracking-widest font-mono",
                                        filters.groups.includes(group)
                                            ? "bg-blue-500/10 border-blue-500/30 text-blue-400"
                                            : "bg-transparent border-transparent text-zinc-500 hover:bg-zinc-900/50"
                                    )}
                                >
                                    {group}
                                    {filters.groups.includes(group) && <div className="w-1.5 h-1.5 bg-blue-500 rounded-full animate-pulse shadow-[0_0_8px_rgba(59,130,246,0.5)]" />}
                                </button>
                            ))
                        )}
                    </div>
                </div>
            </div>

            <div className="p-6 border-t border-zinc-800/40 bg-zinc-900/20 flex items-center gap-3">
                <button
                    onClick={clearFilters}
                    className="flex-1 py-2 text-[12px] font-bold text-zinc-500 hover:text-zinc-200 transition-colors uppercase tracking-widest"
                >
                    Reset
                </button>
                <button
                    onClick={onClose}
                    className="flex-1 py-2 bg-zinc-100 hover:bg-white text-zinc-950 text-[12px] font-black transition-all active:scale-95 uppercase tracking-widest"
                >
                    Apply
                </button>
            </div>
        </div>
        </>
    );
}
