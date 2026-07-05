// [2026-07-05] randyhartonosetiawan23@mhs.politala.ac.id
// CHANGE  : Integrated auto-refresh toggle into a single interactive pill and cleaned up clock layout.
// REASON  : Match the UI design in the provided dashboard screenshot and eliminate layout noise.
// IMPACT  : TimeRangeSelector presentation and control.
// REF     : none

'use client';

import { motion } from 'framer-motion';
import { Calendar, ChevronDown, Clock, RefreshCw, X } from 'lucide-react';
import React, { createContext, useContext, useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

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
                    className="flex h-8 min-w-35 items-center justify-between gap-2 border border-border/35 bg-surface-1/35 px-3 text-[11px] text-zinc-300 transition-colors hover:border-border/60 hover:bg-surface-1/55 select-none"
                >
                    <div className="flex items-center gap-2 overflow-hidden">
                        <Calendar className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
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
                            className="absolute right-0 mt-1 w-48 rounded-md border border-border/50 bg-popover shadow-panel z-50 overflow-hidden py-1"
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
                                        ? 'bg-primary/10 text-primary'
                                        : 'text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground'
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
                className="flex h-8 w-8 items-center justify-center border border-border/35 bg-surface-1/35 text-zinc-500 transition-colors hover:border-border/60 hover:bg-surface-1/55 hover:text-zinc-200 disabled:cursor-not-allowed disabled:opacity-50"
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
                        className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-[70] w-80 rounded-lg border border-border/50 bg-popover shadow-panel p-4"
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
                                    className="w-full rounded border border-border/60 bg-surface-1 px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary/50 transition-colors [color-scheme:dark]"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wider">To</label>
                                <input
                                    type="datetime-local"
                                    value={tempEnd}
                                    onChange={(e) => setTempEnd(e.target.value)}
                                    className="w-full rounded border border-border/60 bg-surface-1 px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary/50 transition-colors [color-scheme:dark]"
                                />
                            </div>

                            <div className="pt-2 flex gap-2">
                                <button
                                    onClick={() => setShowCustomPicker(false)}
                                    className="flex-1 h-8 rounded bg-secondary text-secondary-foreground transition-colors hover:bg-surface-highlight"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={handleCustomApply}
                                    className="flex-1 h-8 rounded bg-primary text-primary-foreground text-xs font-bold transition-all shadow-lg shadow-primary/10 hover:bg-primary/90"
                                >
                                    Apply Range
                                </button>
                            </div>
                        </div>
                    </motion.div>
                </>
            )}

            {/* Last Updated Timer */}
            <div className="hidden lg:flex items-center gap-1.5 text-[10px] text-zinc-500 select-none">
                <Clock className="w-3 h-3 text-zinc-600 shrink-0" />
                <span className="font-semibold uppercase tracking-wider">{formatLastUpdated()}</span>
            </div>

            <div className="hidden lg:block w-px h-3 bg-border/50 mx-1.5" />

            {/* Auto Refresh Status/Toggle */}
            <button
                onClick={() => setAutoRefresh(!autoRefresh)}
                className={cn(
                    "hidden h-8 items-center gap-1.5 border px-3 text-[10px] font-semibold transition-colors select-none lg:flex",
                    autoRefresh
                        ? "border-border/35 bg-surface-1/35 text-zinc-300 hover:border-border/60 hover:bg-surface-1/55"
                        : "border-border/30 bg-transparent text-zinc-500 hover:border-border/60 hover:text-zinc-300"
                )}
                title={autoRefresh ? 'Disable auto-refresh' : 'Enable auto-refresh (30s)'}
            >
                <span className={cn(
                    "w-1.5 h-1.5 rounded-full shrink-0",
                    autoRefresh 
                        ? "bg-emerald-500" 
                        : "bg-zinc-600"
                )} />
                <span>Auto {autoRefresh ? 'on' : 'off'}</span>
            </button>
        </div>
    );
}
