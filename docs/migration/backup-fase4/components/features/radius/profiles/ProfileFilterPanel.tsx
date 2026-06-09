// [2026-05-18] engineer@sistem.id
// CHANGE  : Overhauled filter panel to a right-hand slide-over drawer using IBM Carbon icons, standard rounded-sm to rounded conversion, and Escape listener
// REASON  : User request: complete visual parity and layout consistency with NAS Management (NasFilterPanel)
// IMPACT  : RADIUS Profiles advanced filtering UI/UX drawer layout
// REF     : NOC-OPERATIONAL-REDSIGN, WINBOX-UX-REDESIGN

"use client";

import React, { useEffect } from 'react';
import { cn } from '@/lib/utils';
import { 
    Close as X, 
    Filter, 
    Timer, 
    Flash as Zap
} from '@carbon/icons-react';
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
    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    const toggleStatus = (status: ProfileStatus) => {
        const next = filters.statuses.includes(status)
            ? filters.statuses.filter(s => s !== status)
            : [...filters.statuses, status];
        onFiltersChange({ ...filters, statuses: next });
    };

    const clearFilters = () => {
        onFiltersChange({
            ...filters,
            statuses: [],
            withQos: null
        });
    };

    return (
        <>
            {/* Backdrop */}
            <div className="fixed inset-0 z-[59]" onClick={onClose} />

            {/* Slide-over Drawer */}
            <div className="fixed top-[64px] right-0 w-80 h-[calc(100vh-64px)] bg-[#0c0c0d] border-l border-zinc-800/60 shadow-xl z-[60] flex flex-col animate-in slide-in-from-right duration-200">
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800/40">
                    <div className="flex items-center gap-2">
                        <Filter size={16} className="text-zinc-400" />
                        <h3 className="text-[13px] font-semibold text-zinc-100 tracking-tight">Advanced Filters</h3>
                    </div>
                    <button onClick={onClose} className="p-1 hover:bg-zinc-800 text-zinc-500 rounded transition-colors">
                        <X size={16} />
                    </button>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-8">
                    {/* Status Section */}
                    <div className="space-y-3">
                        <div className="flex items-center gap-2 text-zinc-500">
                            <Timer size={14} />
                            <span className="text-[11px] font-semibold tracking-tight">Policy Status</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            {(['active', 'disabled', 'scheduled', 'legacy'] as ProfileStatus[]).map(status => (
                                <button
                                    key={status}
                                    onClick={() => toggleStatus(status)}
                                    className={cn(
                                        "px-3 py-2 text-[11px] font-semibold transition-all border text-left rounded active:scale-[0.98]",
                                        filters.statuses.includes(status)
                                            ? "bg-blue-500/10 border-blue-500/30 text-blue-400"
                                            : "bg-zinc-900 border-zinc-800 text-zinc-500 hover:border-zinc-700"
                                    )}
                                >
                                    {status.charAt(0).toUpperCase() + status.slice(1)}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* QoS Integration Section */}
                    <div className="space-y-3">
                        <div className="flex items-center gap-2 text-zinc-500">
                            <Zap size={14} />
                            <span className="text-[11px] font-semibold tracking-tight">QoS Integration</span>
                        </div>
                        <div className="flex flex-col gap-2">
                            <button
                                onClick={() => onFiltersChange({ ...filters, withQos: filters.withQos === true ? null : true })}
                                className={cn(
                                    "w-full flex items-center justify-between px-3 py-2 text-[11px] font-semibold border rounded transition-all active:scale-[0.98]",
                                    filters.withQos === true
                                        ? "bg-blue-500/10 border-blue-500/30 text-blue-400"
                                        : "bg-zinc-900 border-zinc-800 text-zinc-500 hover:border-zinc-700 hover:bg-zinc-850"
                                )}
                            >
                                <span>Has QoS Link</span>
                                {filters.withQos === true && <div className="w-1.5 h-1.5 bg-blue-500 rounded-full" />}
                            </button>
                            <button
                                onClick={() => onFiltersChange({ ...filters, withQos: filters.withQos === false ? null : false })}
                                className={cn(
                                    "w-full flex items-center justify-between px-3 py-2 text-[11px] font-semibold border rounded transition-all active:scale-[0.98]",
                                    filters.withQos === false
                                        ? "bg-blue-500/10 border-blue-500/30 text-blue-400"
                                        : "bg-zinc-900 border-zinc-800 text-zinc-500 hover:border-zinc-700 hover:bg-zinc-850"
                                )}
                            >
                                <span>Best Effort Only</span>
                                {filters.withQos === false && <div className="w-1.5 h-1.5 bg-blue-500 rounded-full" />}
                            </button>
                        </div>
                    </div>
                </div>

                {/* Actions Footer */}
                <div className="p-6 border-t border-zinc-800/40 bg-zinc-900/20 flex items-center gap-3">
                    <button
                        onClick={clearFilters}
                        className="flex-1 py-2 text-[12px] font-bold text-zinc-500 hover:text-zinc-200 transition-colors"
                    >
                        Reset
                    </button>
                    <button
                        onClick={onClose}
                        className="flex-1 py-2 bg-zinc-100 hover:bg-white text-zinc-950 text-[12px] font-bold transition-all rounded active:scale-95 shadow-[0_0_10px_rgba(255,255,255,0.1)] hover:shadow-[0_0_15px_rgba(255,255,255,0.2)]"
                    >
                        Close
                    </button>
                </div>
            </div>
        </>
    );
}

