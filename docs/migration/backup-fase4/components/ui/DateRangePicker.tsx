'use client';

import { endOfDay, format, isSameDay, startOfDay, subDays, subMonths, startOfMonth, endOfMonth, setMonth } from 'date-fns';
import { Calendar, ChevronDown, Clock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

// =============================================================================
// TYPES
// =============================================================================

export interface DateRange {
    from: Date;
    to: Date;
}

interface Preset {
    label: string;
    getValue: () => DateRange;
}

interface DateRangePickerProps {
    value?: DateRange;
    onChange: (range: DateRange) => void;
    className?: string;
}

// =============================================================================
// PRESETS
// =============================================================================

const presets: Preset[] = [
    {
        label: 'Today',
        getValue: () => ({
            from: startOfDay(new Date()),
            to: endOfDay(new Date()),
        }),
    },
    {
        label: 'Yesterday',
        getValue: () => ({
            from: startOfDay(subDays(new Date(), 1)),
            to: endOfDay(subDays(new Date(), 1)),
        }),
    },
    {
        label: 'Last 7 Days',
        getValue: () => ({
            from: startOfDay(subDays(new Date(), 7)),
            to: endOfDay(new Date()),
        }),
    },
    {
        label: 'Last 30 Days',
        getValue: () => ({
            from: startOfDay(subDays(new Date(), 30)),
            to: endOfDay(new Date()),
        }),
    },
    {
        label: 'Last 3 Months',
        getValue: () => ({
            from: startOfDay(subMonths(new Date(), 3)),
            to: endOfDay(new Date()),
        }),
    },
];

// [2026-05-10] Antigravity
// MONTH NAMES for current year presets
const MONTHS = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
];

// =============================================================================
// COMPONENT
// =============================================================================

/**
 * DateRangePicker Component.
 *
 * Allows users to select a date range or use presets.
 */
export function DateRangePicker({ value, onChange, className = '' }: DateRangePickerProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [selectedPreset, setSelectedPreset] = useState<string | null>('Last 7 Days');
    const containerRef = useRef<HTMLDivElement>(null);

    // Initialize with default value
    useEffect(() => {
        if (!value && selectedPreset) {
            const preset = presets.find((p) => p.label === selectedPreset);
            if (preset) {
                onChange(preset.getValue());
            }
        }
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    // Close dropdown when clicking outside
    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        }

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handlePresetSelect = (preset: Preset) => {
        setSelectedPreset(preset.label);
        onChange(preset.getValue());
        setIsOpen(false);
    };

    const handleMonthSelect = (monthIndex: number) => {
        const currentYear = new Date().getFullYear();
        const firstDay = startOfMonth(setMonth(new Date(currentYear, 0, 1), monthIndex));
        const lastDay = endOfMonth(firstDay);
        
        setSelectedPreset(MONTHS[monthIndex]);
        onChange({ from: firstDay, to: lastDay });
        setIsOpen(false);
    };

    const formatDateRange = () => {
        if (!value) return 'Select date range';
        return `${format(value.from, 'MMM d, yyyy')} - ${format(value.to, 'MMM d, yyyy')}`;
    };

    return (
        <div ref={containerRef} className={`relative inline-block ${className}`}>
            {/* Trigger Button */}
            <button
                onClick={() => setIsOpen(!isOpen)}
                className="flex items-center gap-2 px-4 py-2 rounded-none border transition-all hover:border-zinc-100"
                style={{
                    backgroundColor: 'var(--color-zinc-900, #18181b)',
                    borderColor: isOpen ? '#f4f4f5' : '#27272a',
                    color: '#f4f4f5',
                }}
            >
                <Calendar className="w-4 h-4" style={{ color: '#fafafa' }} />
                <span className="text-[10px] font-black uppercase tracking-widest">{formatDateRange()}</span>
                <ChevronDown
                    className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                    style={{ color: '#71717a' }}
                />
            </button>

            {/* Dropdown */}
            {isOpen && (
                <div
                    className="absolute top-full right-0 mt-2 z-50 p-4 rounded-none border shadow-2xl min-w-[340px] max-h-[500px] overflow-y-auto custom-scrollbar"
                    style={{
                        backgroundColor: '#09090b',
                        borderColor: '#27272a',
                    }}
                >
                    {/* Presets */}
                    <div className="space-y-1">
                        <p className="text-[9px] font-black uppercase tracking-[0.2em] mb-3 px-2 text-zinc-500 flex items-center gap-2">
                            <Clock className="w-3 h-3" /> Quick Presets
                        </p>
                        <div className="grid grid-cols-2 gap-1">
                            {presets.map((preset) => (
                                <button
                                    key={preset.label}
                                    onClick={() => handlePresetSelect(preset)}
                                    className={cn(
                                        "w-full text-left px-3 py-2 rounded-none text-[10px] font-bold uppercase tracking-widest transition-all",
                                        selectedPreset === preset.label 
                                            ? "bg-zinc-100 text-zinc-950 shadow-lg" 
                                            : "text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-100"
                                    )}
                                >
                                    {preset.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Month Selection - NEW */}
                    <div className="mt-6 space-y-1">
                        <p className="text-[9px] font-black uppercase tracking-[0.2em] mb-3 px-2 text-zinc-500 flex items-center gap-2">
                            <Calendar className="w-3 h-3" /> Month Selection (2026)
                        </p>
                        <div className="grid grid-cols-3 gap-1">
                            {MONTHS.map((month, idx) => (
                                <button
                                    key={month}
                                    onClick={() => handleMonthSelect(idx)}
                                    className={cn(
                                        "w-full text-center px-2 py-2 rounded-none text-[9px] font-black uppercase tracking-widest transition-all border border-transparent",
                                        selectedPreset === month
                                            ? "bg-blue-600/20 text-blue-400 border-blue-500/30"
                                            : "text-zinc-500 hover:bg-zinc-800/30 hover:text-zinc-300 hover:border-zinc-800"
                                    )}
                                >
                                    {month.substring(0, 3)}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Divider */}
                    <div
                        className="my-5 h-px bg-zinc-900"
                    />

                    {/* Custom Range Inputs */}
                        <p className="text-[9px] font-black uppercase tracking-[0.2em] px-2 text-zinc-500">
                            Custom Analysis Window
                        </p>
                        <div className="space-y-3 mt-3">
                            {/* Single Day Picker */}
                            <div className="flex items-center gap-2 px-2">
                                <span className="text-[9px] font-bold text-zinc-600 uppercase w-12">Date</span>
                                <input
                                    type="date"
                                    value={value && isSameDay(value.from, value.to) ? format(value.from, 'yyyy-MM-dd') : ''}
                                    onChange={(e) => {
                                        const date = new Date(e.target.value);
                                        onChange({ from: startOfDay(date), to: endOfDay(date) });
                                        setSelectedPreset(null);
                                    }}
                                    className="flex-1 px-2 py-1.5 rounded-none text-[10px] font-bold border border-zinc-800 bg-zinc-950 text-zinc-100 outline-none focus:border-zinc-500 transition-colors"
                                    title="Pick a single day for hourly analysis"
                                />
                            </div>
                            
                            <div className="h-px bg-zinc-900/50 mx-2" />
                            
                            {/* Range Picker */}
                            <div className="space-y-2">
                                <div className="flex items-center gap-2 px-2">
                                    <span className="text-[9px] font-bold text-zinc-600 uppercase w-12">From</span>
                                    <input
                                        type="date"
                                        value={value ? format(value.from, 'yyyy-MM-dd') : ''}
                                        onChange={(e) => {
                                            const from = new Date(e.target.value);
                                            onChange({ from: startOfDay(from), to: value?.to || endOfDay(new Date()) });
                                            setSelectedPreset(null);
                                        }}
                                        className="flex-1 px-2 py-1.5 rounded-none text-[10px] font-bold border border-zinc-800 bg-zinc-950 text-zinc-100 outline-none focus:border-zinc-500"
                                    />
                                </div>
                                <div className="flex items-center gap-2 px-2">
                                    <span className="text-[9px] font-bold text-zinc-600 uppercase w-12">To</span>
                                    <input
                                        type="date"
                                        value={value ? format(value.to, 'yyyy-MM-dd') : ''}
                                        onChange={(e) => {
                                            const to = new Date(e.target.value);
                                            onChange({ from: value?.from || startOfDay(new Date()), to: endOfDay(to) });
                                            setSelectedPreset(null);
                                        }}
                                        className="flex-1 px-2 py-1.5 rounded-none text-[10px] font-bold border border-zinc-800 bg-zinc-950 text-zinc-100 outline-none focus:border-zinc-500"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        );
    }
