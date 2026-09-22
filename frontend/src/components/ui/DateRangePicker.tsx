// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route icon imports through the application icon registry.
// REASON  : Centralize Tabler icon usage behind the application icon registry.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize shared date-range surfaces, density, and focus states.
// REASON  : Date controls used inline hardcoded colors, transition-all, heavy shadow, and extreme tracking.
// IMPACT  : Shared date-range controls only; preset and custom range behavior remain unchanged.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-17

'use client';

import { endOfDay, format, isSameDay, startOfDay, subDays, subMonths, startOfMonth, endOfMonth, setMonth } from 'date-fns';
import { Calendar, ChevronDown, Clock } from '@/lib/icons';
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
 className="flex h-9 items-center gap-2 px-3 rounded-none border border-border bg-surface-1 text-foreground transition-colors hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
 >
 <Calendar className="w-4 h-4 text-muted-foreground" />
 <span className="text-xs font-semibold tracking-tight">{formatDateRange()}</span>
 <ChevronDown
 className={`w-4 h-4 text-muted-foreground transition-transform ${isOpen ? 'rotate-180' : ''}`}
 />
 </button>

 {/* Dropdown */}
 {isOpen && (
 <div
 className="absolute top-full right-0 mt-2 z-50 p-4 rounded-none border border-border bg-surface-1 shadow-panel-soft min-w-[340px] max-h-[500px] overflow-y-auto custom-scrollbar"
 >
 {/* Presets */}
 <div className="space-y-1">
 <p className="text-xs font-semibold tracking-tight mb-3 px-2 text-muted-foreground flex items-center gap-2">
 <Clock className="w-3 h-3" /> Quick Presets
 </p>
 <div className="grid grid-cols-2 gap-1">
 {presets.map((preset) => (
 <button
 key={preset.label}
 onClick={() => handlePresetSelect(preset)}
 className={cn(
 "w-full text-left px-3 py-2 rounded-none text-xs font-medium tracking-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
 selectedPreset === preset.label 
 ? "bg-foreground text-background"
 : "text-muted-foreground hover:bg-surface-highlight hover:text-foreground"
 )}
 >
 {preset.label}
 </button>
 ))}
 </div>
 </div>

 {/* Month Selection - NEW */}
 <div className="mt-6 space-y-1">
 <p className="text-xs font-semibold tracking-tight mb-3 px-2 text-muted-foreground flex items-center gap-2">
 <Calendar className="w-3 h-3" /> Month Selection (2026)
 </p>
 <div className="grid grid-cols-3 gap-1">
 {MONTHS.map((month, idx) => (
 <button
 key={month}
 onClick={() => handleMonthSelect(idx)}
 className={cn(
 "w-full text-center px-2 py-2 rounded-none text-xs font-medium tracking-tight transition-colors border border-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
 selectedPreset === month
 ? "bg-primary/10 text-primary border-primary/30"
 : "text-muted-foreground hover:bg-surface-highlight hover:text-foreground hover:border-border"
 )}
 >
 {month.substring(0, 3)}
 </button>
 ))}
 </div>
 </div>

 {/* Divider */}
 <div
 className="my-5 h-px bg-border"
 />

 {/* Custom Range Inputs */}
 <p className="text-xs font-semibold tracking-tight px-2 text-muted-foreground">
 Custom Analysis Window
 </p>
 <div className="space-y-3 mt-3">
 {/* Single Day Picker */}
 <div className="flex items-center gap-2 px-2">
 <span className="text-xs font-medium text-muted-foreground w-12">Date</span>
 <input
 type="date"
 value={value && isSameDay(value.from, value.to) ? format(value.from, 'yyyy-MM-dd') : ''}
 onChange={(e) => {
 const date = new Date(e.target.value);
 onChange({ from: startOfDay(date), to: endOfDay(date) });
 setSelectedPreset(null);
 }}
 className="flex-1 h-9 px-2 py-1.5 rounded-none text-xs font-medium border border-border bg-surface-2 text-foreground outline-none focus:border-border-strong focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 transition-colors"
 title="Pick a single day for hourly analysis"
 />
 </div>
 
 <div className="h-px bg-border mx-2" />
 
 {/* Range Picker */}
 <div className="space-y-2">
 <div className="flex items-center gap-2 px-2">
 <span className="text-xs font-medium text-muted-foreground w-12">From</span>
 <input
 type="date"
 value={value ? format(value.from, 'yyyy-MM-dd') : ''}
 onChange={(e) => {
 const from = new Date(e.target.value);
 onChange({ from: startOfDay(from), to: value?.to || endOfDay(new Date()) });
 setSelectedPreset(null);
 }}
 className="flex-1 h-9 px-2 py-1.5 rounded-none text-xs font-medium border border-border bg-surface-2 text-foreground outline-none focus:border-border-strong focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
 />
 </div>
 <div className="flex items-center gap-2 px-2">
 <span className="text-xs font-medium text-muted-foreground w-12">To</span>
 <input
 type="date"
 value={value ? format(value.to, 'yyyy-MM-dd') : ''}
 onChange={(e) => {
 const to = new Date(e.target.value);
 onChange({ from: value?.from || startOfDay(new Date()), to: endOfDay(to) });
 setSelectedPreset(null);
 }}
 className="flex-1 h-9 px-2 py-1.5 rounded-none text-xs font-medium border border-border bg-surface-2 text-foreground outline-none focus:border-border-strong focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
 />
 </div>
 </div>
 </div>
 </div>
 )}
 </div>
 );
 }
