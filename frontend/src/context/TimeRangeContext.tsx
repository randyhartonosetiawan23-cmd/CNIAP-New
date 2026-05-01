'use client';

import { motion } from 'framer-motion';
import { Calendar, ChevronDown, Clock, RefreshCw, X } from 'lucide-react';
import React, { createContext, useContext, useEffect, useState } from 'react';

// =============================================================================
// TIME RANGE OPTIONS (Enterprise standard)
// =============================================================================

export type TimeRange = '5m' | '15m' | '1h' | '6h' | '24h' | '7d' | '30d' | 'custom';

export interface TimeRangeOption {
    value: TimeRange;
    label: string;
    shortLabel: string;
}

export const TIME_RANGE_OPTIONS: TimeRangeOption[] = [
    { value: '5m', label: 'Last 5 minutes', shortLabel: '5m' },
    { value: '15m', label: 'Last 15 minutes', shortLabel: '15m' },
    { value: '1h', label: 'Last 1 hour', shortLabel: '1h' },
    { value: '6h', label: 'Last 6 hours', shortLabel: '6h' },
    { value: '24h', label: 'Last 24 hours', shortLabel: '24h' },
    { value: '7d', label: 'Last 7 days', shortLabel: '7d' },
    { value: '30d', label: 'Last 30 days', shortLabel: '30d' },
    { value: 'custom', label: 'Custom Range', shortLabel: 'Custom' },
];

// =============================================================================
// CONTEXT
// =============================================================================

interface TimeRangeContextType {
    timeRange: TimeRange;
    setTimeRange: (range: TimeRange) => void;
    lastUpdated: Date | null;
    isRefreshing: boolean;
    refresh: () => void;
    autoRefresh: boolean;
    setAutoRefresh: (enabled: boolean) => void;
    getTimeRangeLabel: () => string;
    customRange: { start: Date | null; end: Date | null };
    setCustomRange: (range: { start: Date | null; end: Date | null }) => void;
}

const TimeRangeContext = createContext<TimeRangeContextType | null>(null);

export function useTimeRange() {
    const context = useContext(TimeRangeContext);
    if (!context) {
        throw new Error('useTimeRange must be used within TimeRangeProvider');
    }
    return context;
}

// =============================================================================
// PROVIDER
// =============================================================================

export function TimeRangeProvider({ children }: { children: React.ReactNode }) {
    const [timeRange, setTimeRange] = useState<TimeRange>('24h');
    const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [autoRefresh, setAutoRefresh] = useState(true);

    const [customRange, setCustomRange] = useState<{ start: Date | null; end: Date | null }>({ start: null, end: null });

    const refresh = () => {
        setIsRefreshing(true);
        setLastUpdated(new Date());
        // Simulate refresh delay
        setTimeout(() => setIsRefreshing(false), 500);
    };

    const getTimeRangeLabel = () => {
        if (timeRange === 'custom' && customRange.start && customRange.end) {
            return `${customRange.start.toLocaleDateString()} - ${customRange.end.toLocaleDateString()}`;
        }
        const option = TIME_RANGE_OPTIONS.find(o => o.value === timeRange);
        return option?.label || 'Custom';
    };

    // Auto refresh every 30 seconds if enabled
    useEffect(() => {
        if (!autoRefresh) return;

        const interval = setInterval(() => {
            refresh();
        }, 30000);

        return () => clearInterval(interval);
    }, [autoRefresh]);

    // Initial update
    useEffect(() => {
        setTimeout(() => setLastUpdated(new Date()), 0);
    }, []);

    return (
        <TimeRangeContext.Provider value={{
            timeRange,
            setTimeRange,
            lastUpdated,
            isRefreshing,
            refresh,
            autoRefresh,
            setAutoRefresh,
            getTimeRangeLabel,
            customRange,
            setCustomRange,
        }}>
            {children}
        </TimeRangeContext.Provider>
    );
}

// =============================================================================
// TIME RANGE SELECTOR COMPONENT
// =============================================================================

export function TimeRangeSelector() {
    const { timeRange, setTimeRange, lastUpdated, isRefreshing, refresh, autoRefresh, setAutoRefresh, customRange, setCustomRange, getTimeRangeLabel } = useTimeRange();
    const [isOpen, setIsOpen] = useState(false);
    const [showCustomPicker, setShowCustomPicker] = useState(false);

    // Local state for custom picker
    const [tempStart, setTempStart] = useState('');
    const [tempEnd, setTempEnd] = useState('');

    const formatLastUpdated = () => {
        if (!lastUpdated) return 'Never';
        const now = new Date();
        const diffSec = Math.floor((now.getTime() - lastUpdated.getTime()) / 1000);

        if (diffSec < 5) return 'Just now';
        if (diffSec < 60) return `${diffSec}s ago`;
        if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
        return lastUpdated.toLocaleTimeString();
    };

    const handleCustomApply = () => {
        if (tempStart && tempEnd) {
            setCustomRange({
                start: new Date(tempStart),
                end: new Date(tempEnd)
            });
            setTimeRange('custom');
            setShowCustomPicker(false);
            refresh();
        }
    };

    return (
        <div className="flex items-center gap-1.5 relative">
            {/* Time Range Dropdown */}
            <div className="relative">
                <button
                    onClick={() => setIsOpen(!isOpen)}
                    className="flex h-8 items-center gap-2 px-3 bg-[#0a0b0e] hover:bg-[#161922] border border-[#1f2230] hover:border-zinc-700 rounded-md text-[11px] text-zinc-300 transition-all min-w-35 justify-between select-none"
                >
                    <div className="flex items-center gap-2 overflow-hidden">
                        <Calendar className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                        <span className="font-semibold tracking-tight truncate">{getTimeRangeLabel()}</span>
                    </div>
                    <ChevronDown className={`w-3 h-3 transition-transform shrink-0 text-zinc-500 ${isOpen ? 'rotate-180' : ''}`} />
                </button>

                {isOpen && (
                    <>
                        <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
                        <motion.div
                            initial={{ opacity: 0, y: -4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.15 }}
                            className="absolute right-0 mt-1 w-48 bg-[#111318] border border-[#1f2230] rounded-md shadow-2xl z-50 overflow-hidden py-1"
                        >
                            {TIME_RANGE_OPTIONS.map((option) => (
                                <button
                                    key={option.value}
                                    onClick={() => {
                                        if (option.value === 'custom') {
                                            setIsOpen(false);
                                            const now = new Date();
                                            const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
                                            const fmt = (d: Date) => d.toISOString().slice(0, 16);
                                            setTempStart(customRange.start ? fmt(customRange.start) : fmt(yesterday));
                                            setTempEnd(customRange.end ? fmt(customRange.end) : fmt(now));
                                            setShowCustomPicker(true);
                                        } else {
                                            setTimeRange(option.value);
                                            setIsOpen(false);
                                            refresh();
                                        }
                                    }}
                                    className={`w-full px-4 py-2 text-left text-[11px] flex items-center justify-between transition-colors ${timeRange === option.value
                                        ? 'bg-blue-600/10 text-blue-400'
                                        : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
                                        }`}
                                >
                                    <span className="font-medium">{option.label}</span>
                                    <span className="text-[9px] uppercase tracking-wider text-zinc-600" style={{ opacity: 0.8 }}>{option.shortLabel}</span>
                                </button>
                            ))}
                        </motion.div>
                    </>
                )}
            </div>

            {/* Refresh Button */}
            <button
                onClick={refresh}
                disabled={isRefreshing}
                className="flex h-8 w-8 items-center justify-center bg-[#0a0b0e] hover:bg-[#161922] border border-[#1f2230] hover:border-zinc-700 rounded-md text-zinc-500 hover:text-zinc-200 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                title="Refresh data"
            >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            </button>

            {/* Custom Range Picker Modal/Popover */}
            {showCustomPicker && (
                <>
                    <div className="fixed inset-0 z-[60] bg-black/40 backdrop-blur-sm" onClick={() => setShowCustomPicker(false)} />
                    <motion.div
                        initial={{ opacity: 0, scale: 0.98, y: 10 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.98, y: 10 }}
                        className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-[70] w-80 bg-[#111318] border border-[#1f2230] rounded-lg shadow-2xl p-4"
                    >
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="text-xs font-bold uppercase tracking-[0.1em] text-zinc-400">Custom Range</h3>
                            <button onClick={() => setShowCustomPicker(false)} className="text-zinc-500 hover:text-zinc-200 p-1">
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="space-y-4">
                            <div className="space-y-1.5">
                                <label className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wider">From</label>
                                <input
                                    type="datetime-local"
                                    value={tempStart}
                                    onChange={(e) => setTempStart(e.target.value)}
                                    className="w-full bg-[#0a0b0e] border border-[#1f2230] rounded px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-blue-500/50 transition-colors [color-scheme:dark]"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wider">To</label>
                                <input
                                    type="datetime-local"
                                    value={tempEnd}
                                    onChange={(e) => setTempEnd(e.target.value)}
                                    className="w-full bg-[#0a0b0e] border border-[#1f2230] rounded px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-blue-500/50 transition-colors [color-scheme:dark]"
                                />
                            </div>

                            <div className="pt-2 flex gap-2">
                                <button
                                    onClick={() => setShowCustomPicker(false)}
                                    className="flex-1 h-8 bg-[#1f2230] hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 rounded text-xs font-semibold transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={handleCustomApply}
                                    className="flex-1 h-8 bg-blue-600 hover:bg-blue-500 text-white rounded text-xs font-bold transition-all shadow-lg shadow-blue-600/10"
                                >
                                    Apply Range
                                </button>
                            </div>
                        </div>
                    </motion.div>
                </>
            )}

            {/* Last Updated & Info */}
            <div className="hidden lg:flex items-center gap-1.5 text-[10px] text-zinc-600 ml-1 select-none">
                <Clock className="w-3 h-3" />
                <span className="font-medium uppercase tracking-tight">{formatLastUpdated()}</span>
                
                <div className="w-px h-3 bg-[#1f2230] mx-1" />

                {autoRefresh && (
                    <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-emerald-500/5 border border-emerald-500/10 text-emerald-500">
                        <span className="w-1 h-1 rounded-full bg-emerald-500 animate-pulse" />
                        <span className="font-bold uppercase tracking-wider text-[9px]">Auto</span>
                    </div>
                )}
            </div>

            {/* Auto Refresh Toggle */}
            <button
                onClick={() => setAutoRefresh(!autoRefresh)}
                className={`hidden lg:flex h-6 items-center px-2 rounded text-[9px] font-bold uppercase tracking-widest transition-all ml-1 ${autoRefresh
                    ? 'text-emerald-500 hover:text-emerald-400'
                    : 'text-zinc-600 hover:text-zinc-400'
                    }`}
                title={autoRefresh ? 'Disable auto-refresh' : 'Enable auto-refresh (30s)'}
            >
                {autoRefresh ? 'On' : 'Off'}
            </button>
        </div>
    );
}
