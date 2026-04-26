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
        <div className="flex items-center gap-2 relative">
            {/* Time Range Dropdown */}
            <div className="relative">
                <button
                    onClick={() => setIsOpen(!isOpen)}
                    className="flex items-center gap-2 px-3 py-2 bg-[rgba(255,255,255,0.05)] hover:bg-[rgba(255,255,255,0.1)] border border-[rgba(255,255,255,0.1)] rounded-xl text-sm text-gray-300 transition-all min-w-35 justify-between"
                >
                    <div className="flex items-center gap-2 overflow-hidden">
                        <Calendar className="w-4 h-4 text-indigo-400 shrink-0" />
                        <span className="font-medium truncate">{getTimeRangeLabel()}</span>
                    </div>
                    <ChevronDown className={`w-4 h-4 transition-transform shrink-0 ${isOpen ? 'rotate-180' : ''}`} />
                </button>

                {isOpen && (
                    <>
                        <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
                        <motion.div
                            initial={{ opacity: 0, y: -10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -10 }}
                            className="absolute right-0 mt-2 w-48 bg-[#0a0a12]/95 backdrop-blur-xl border border-[rgba(255,255,255,0.1)] rounded-xl shadow-2xl z-50 overflow-hidden"
                        >
                            {TIME_RANGE_OPTIONS.map((option) => (
                                <button
                                    key={option.value}
                                    onClick={() => {
                                        if (option.value === 'custom') {
                                            setIsOpen(false);
                                            // Initialize temp values with current or defaults
                                            const now = new Date();
                                            const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
                                            // Format for datetime-local: YYYY-MM-DDTHH:mm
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
                                    className={`w-full px-4 py-2.5 text-left text-sm flex items-center justify-between transition-colors ${timeRange === option.value
                                        ? 'bg-[rgba(79,70,229,0.2)] text-indigo-300'
                                        : 'text-gray-400 hover:bg-[rgba(255,255,255,0.05)] hover:text-white'
                                        }`}
                                >
                                    <span>{option.label}</span>
                                    <span className="text-xs" style={{ opacity: 0.5 }}>{option.shortLabel}</span>
                                </button>
                            ))}
                        </motion.div>
                    </>
                )}
            </div>

            {/* Custom Range Picker Modal/Popover */}
            {showCustomPicker && (
                <>
                    <div className="fixed inset-0 z-[60] bg-[rgba(0,0,0,0.2)] backdrop-blur-[1px]" onClick={() => setShowCustomPicker(false)} />
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        className="absolute top-full right-0 mt-2 z-[70] w-80 bg-[#0a0a12] border border-[rgba(255,255,255,0.1)] rounded-2xl shadow-2xl p-4 ring-1 ring-[rgba(255,255,255,0.1)]"
                    >
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="text-sm font-semibold text-white">Custom Range</h3>
                            <button onClick={() => setShowCustomPicker(false)} className="text-gray-400 hover:text-white">
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="space-y-4">
                            <div className="space-y-1.5">
                                <label className="text-xs text-gray-400">From</label>
                                <input
                                    type="datetime-local"
                                    value={tempStart}
                                    onChange={(e) => setTempStart(e.target.value)}
                                    className="w-full bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500 transition-colors [color-scheme:dark]"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-xs text-gray-400">To</label>
                                <input
                                    type="datetime-local"
                                    value={tempEnd}
                                    onChange={(e) => setTempEnd(e.target.value)}
                                    className="w-full bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500 transition-colors [color-scheme:dark]"
                                />
                            </div>

                            <div className="pt-2 flex gap-2">
                                <button
                                    onClick={() => setShowCustomPicker(false)}
                                    className="flex-1 px-3 py-2 bg-[rgba(255,255,255,0.05)] hover:bg-[rgba(255,255,255,0.1)] text-gray-300 rounded-lg text-sm font-medium transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={handleCustomApply}
                                    className="flex-1 px-3 py-2 bg-indigo-500 hover:bg-indigo-600 text-white rounded-lg text-sm font-medium transition-colors shadow-lg shadow-[rgba(79,70,229,0.2)]"
                                >
                                    Apply Range
                                </button>
                            </div>
                        </div>
                    </motion.div>
                </>
            )}

            {/* Refresh Button */}
            <button
                onClick={refresh}
                disabled={isRefreshing}
                className="flex items-center gap-2 px-3 py-2 bg-[rgba(255,255,255,0.05)] hover:bg-[rgba(255,255,255,0.1)] border border-[rgba(255,255,255,0.1)] rounded-xl text-sm text-gray-400 transition-all disabled:cursor-not-allowed"
                title="Refresh data"
            >
                <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            </button>

            {/* Last Updated */}
            <div className="hidden lg:flex items-center gap-2 text-xs text-gray-500 ml-2">
                <Clock className="w-3.5 h-3.5" />
                <span>{formatLastUpdated()}</span>
                {autoRefresh && (
                    <span className="flex items-center gap-1 text-emerald-400 ml-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        LIVE
                    </span>
                )}
            </div>

            {/* Auto Refresh Toggle */}
            <button
                onClick={() => setAutoRefresh(!autoRefresh)}
                className={`hidden lg:flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs transition-all ml-1 ${autoRefresh
                    ? 'bg-[rgba(16,185,129,0.2)] text-emerald-400 border border-[rgba(16,185,129,0.3)]'
                    : 'bg-[rgba(255,255,255,0.05)] text-gray-500 border border-[rgba(255,255,255,0.1)]'
                    }`}
                title={autoRefresh ? 'Disable auto-refresh' : 'Enable auto-refresh (30s)'}
            >
                {autoRefresh ? 'Auto' : 'Manual'}
            </button>
        </div>
    );
}
