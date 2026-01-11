'use client';

import { endOfDay, format, startOfDay, subDays, subMonths } from 'date-fns';
import { Calendar, ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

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

    const formatDateRange = () => {
        if (!value) return 'Select date range';
        return `${format(value.from, 'MMM d, yyyy')} - ${format(value.to, 'MMM d, yyyy')}`;
    };

    return (
        <div ref={containerRef} className={`relative inline-block ${className}`}>
            {/* Trigger Button */}
            <button
                onClick={() => setIsOpen(!isOpen)}
                className="flex items-center gap-2 px-4 py-2 rounded-xl border transition-all hover:border-[var(--color-primary)]"
                style={{
                    backgroundColor: 'var(--color-background-secondary)',
                    borderColor: isOpen ? 'var(--color-primary)' : 'var(--color-border)',
                    color: 'var(--color-foreground)',
                }}
            >
                <Calendar className="w-4 h-4" style={{ color: 'var(--color-primary)' }} />
                <span className="text-sm font-medium">{formatDateRange()}</span>
                <ChevronDown
                    className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                    style={{ color: 'var(--color-foreground-muted)' }}
                />
            </button>

            {/* Dropdown */}
            {isOpen && (
                <div
                    className="absolute top-full left-0 mt-2 z-50 p-3 rounded-xl border shadow-xl min-w-[200px]"
                    style={{
                        backgroundColor: 'var(--color-card)',
                        borderColor: 'var(--color-border)',
                    }}
                >
                    {/* Presets */}
                    <div className="space-y-1">
                        <p
                            className="text-xs font-semibold uppercase tracking-wider mb-2 px-2"
                            style={{ color: 'var(--color-foreground-muted)' }}
                        >
                            Quick Select
                        </p>
                        {presets.map((preset) => (
                            <button
                                key={preset.label}
                                onClick={() => handlePresetSelect(preset)}
                                className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${selectedPreset === preset.label ? 'font-medium' : ''
                                    }`}
                                style={{
                                    backgroundColor:
                                        selectedPreset === preset.label
                                            ? 'var(--color-primary-glow)'
                                            : 'transparent',
                                    color:
                                        selectedPreset === preset.label
                                            ? 'var(--color-primary)'
                                            : 'var(--color-foreground)',
                                }}
                            >
                                {preset.label}
                            </button>
                        ))}
                    </div>

                    {/* Divider */}
                    <div
                        className="my-3 h-px"
                        style={{ backgroundColor: 'var(--color-border)' }}
                    />

                    {/* Custom Range Inputs */}
                    <div className="space-y-2">
                        <p
                            className="text-xs font-semibold uppercase tracking-wider px-2"
                            style={{ color: 'var(--color-foreground-muted)' }}
                        >
                            Custom Range
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                            <input
                                type="date"
                                value={value ? format(value.from, 'yyyy-MM-dd') : ''}
                                onChange={(e) => {
                                    const from = new Date(e.target.value);
                                    onChange({ from: startOfDay(from), to: value?.to || endOfDay(new Date()) });
                                    setSelectedPreset(null);
                                }}
                                className="px-2 py-1.5 rounded-lg text-xs border outline-none focus:border-[var(--color-primary)]"
                                style={{
                                    backgroundColor: 'var(--color-background-secondary)',
                                    borderColor: 'var(--color-border)',
                                    color: 'var(--color-foreground)',
                                }}
                            />
                            <input
                                type="date"
                                value={value ? format(value.to, 'yyyy-MM-dd') : ''}
                                onChange={(e) => {
                                    const to = new Date(e.target.value);
                                    onChange({ from: value?.from || startOfDay(new Date()), to: endOfDay(to) });
                                    setSelectedPreset(null);
                                }}
                                className="px-2 py-1.5 rounded-lg text-xs border outline-none focus:border-[var(--color-primary)]"
                                style={{
                                    backgroundColor: 'var(--color-background-secondary)',
                                    borderColor: 'var(--color-border)',
                                    color: 'var(--color-foreground)',
                                }}
                            />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
