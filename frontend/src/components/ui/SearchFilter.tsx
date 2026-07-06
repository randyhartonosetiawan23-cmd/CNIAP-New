// [2026-07-05] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE : Refactored SearchFilter to match the enterprise NOC design tokens (Carbon icons, rounded corners, height h-9, color palette).
// REASON : User requested exact visual and behavior parity across admin pages. Deprecated Lucide icons and soft rounded-xl borders.
// IMPACT : Clean, high-density search and filter bar for the Users page.
// REF : none

"use client";

import { 
 ChevronDown, 
 Filter, 
 Search, 
 Close 
} from "@carbon/icons-react";
import React, { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export interface FilterOption {
 label: string;
 value: string;
}

export interface FilterConfig {
 key: string;
 label: string;
 options: FilterOption[];
 type?: "select" | "multi-select";
}

export interface SearchFilterProps {
 searchPlaceholder?: string;
 searchValue: string;
 onSearchChange: (value: string) => void;
 filters?: FilterConfig[];
 filterValues?: Record<string, string | string[]>;
 onFilterChange?: (key: string, value: string | string[]) => void;
 onClearAll?: () => void;
 debounceMs?: number;
}

function useDebouncedValue<T>(value: T, delay: number): T {
 const [debouncedValue, setDebouncedValue] = useState(value);

 useEffect(() => {
 const timer = setTimeout(() => setDebouncedValue(value), delay);
 return () => clearTimeout(timer);
 }, [value, delay]);

 return debouncedValue;
}

export function SearchFilter({
 searchPlaceholder = "Search...",
 searchValue,
 onSearchChange,
 filters = [],
 filterValues = {},
 onFilterChange,
 onClearAll,
 debounceMs = 300,
}: SearchFilterProps) {
 const [localSearch, setLocalSearch] = useState(searchValue);
 const [openDropdown, setOpenDropdown] = useState<string | null>(null);
 const dropdownRef = useRef<HTMLDivElement>(null);

 const debouncedSearch = useDebouncedValue(localSearch, debounceMs);

 useEffect(() => {
 if (debouncedSearch !== searchValue) {
 onSearchChange(debouncedSearch);
 }
 }, [debouncedSearch, searchValue, onSearchChange]);

 useEffect(() => {
 function handleClickOutside(event: MouseEvent) {
 if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
 setOpenDropdown(null);
 }
 }
 document.addEventListener("mousedown", handleClickOutside);
 return () => document.removeEventListener("mousedown", handleClickOutside);
 }, []);

 const hasActiveFilters =
 localSearch.length > 0 ||
 Object.values(filterValues).some((v) =>
 Array.isArray(v) ? v.length > 0 : v !== ""
 );

 const handleClearAll = () => {
 setLocalSearch("");
 onClearAll?.();
 };

 return (
 <div className="flex flex-wrap items-center gap-2 w-full">
 {/* Search Input */}
 <div className="relative flex-1 min-w-0 max-w-md group">
 <Search
 className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500 group-focus-within:text-zinc-300 transition-colors"
 size={14}
 />
 <input
 type="search"
 value={localSearch}
 onChange={(e) => setLocalSearch(e.target.value)}
 placeholder={searchPlaceholder}
 className="h-9 w-full rounded border border-zinc-800 bg-zinc-900 pl-7 pr-7 text-[12px] text-zinc-200 transition-colors placeholder:text-zinc-650 focus:border-zinc-650 focus:bg-zinc-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
 />
 {localSearch && (
 <button
 onClick={() => setLocalSearch("")}
 className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-zinc-500 hover:bg-zinc-800 hover:text-zinc-300 transition-colors"
 type="button"
 >
 <Close size={14} />
 </button>
 )}
 </div>

 {/* Filter Dropdowns */}
 {filters.length > 0 && (
 <div className="flex items-center gap-2" ref={dropdownRef}>
 {filters.map((filter) => {
 const currentValue = filterValues[filter.key];
 const selectedOption = filter.options.find((o) => o.value === currentValue);
 const isOpen = openDropdown === filter.key;
 const hasVal = currentValue !== undefined && currentValue !== "";

 return (
 <div key={filter.key} className="relative">
 <button
 onClick={() => setOpenDropdown(isOpen ? null : filter.key)}
 type="button"
 className={cn(
 "relative flex h-9 shrink-0 items-center gap-1.5 rounded border px-3 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60",
 isOpen || hasVal
 ? "bg-zinc-800 border-zinc-600 text-zinc-100"
 : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700"
 )}
 >
 <Filter size={14} />
 <span>{selectedOption?.label || filter.label}</span>
 <ChevronDown
 className={cn("transition-transform duration-150", isOpen && "rotate-180")}
 size={14}
 />
 </button>

 {/* Dropdown Menu */}
 {isOpen && (
 <div
 className="absolute top-full left-0 mt-1 min-w-[160px] rounded border border-zinc-800 bg-zinc-950 shadow-2xl z-50 py-1"
 >
 {/* Clear option */}
 {hasVal && (
 <button
 onClick={() => {
 onFilterChange?.(filter.key, "");
 setOpenDropdown(null);
 }}
 type="button"
 className="w-full px-3 py-1.5 text-left text-[11px] font-semibold text-rose-450 hover:bg-zinc-900 transition-colors flex items-center gap-1.5"
 >
 <Close size={13} />
 <span>Clear</span>
 </button>
 )}
 {filter.options.map((option) => (
 <button
 key={option.value}
 onClick={() => {
 onFilterChange?.(filter.key, option.value);
 setOpenDropdown(null);
 }}
 type="button"
 className={cn(
 "w-full px-3 py-1.5 text-left text-[11px] transition-colors",
 currentValue === option.value
 ? "bg-zinc-850 text-zinc-100 font-bold"
 : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
 )}
 >
 {option.label}
 </button>
 ))}
 </div>
 )}
 </div>
 );
 })}
 </div>
 )}

 {/* Clear All Button */}
 {hasActiveFilters && (
 <button
 onClick={handleClearAll}
 type="button"
 className="flex h-9 items-center gap-1 px-3 text-[11px] font-semibold rounded border border-zinc-800 bg-zinc-950 text-zinc-500 hover:border-zinc-700 hover:text-zinc-200 transition-colors"
 >
 <Close size={13} />
 <span>Reset</span>
 </button>
 )}
 </div>
 );
}

interface StatusPillsProps {
 options: { label: string; value: string; count?: number }[];
 value: string;
 onChange: (value: string) => void;
}

export function StatusPills({ options, value, onChange }: StatusPillsProps) {
 return (
 <div className="flex items-center gap-2 flex-wrap">
 {options.map((option) => (
 <button
 key={option.value}
 onClick={() => onChange(option.value)}
 type="button"
 className={cn(
 "px-3 py-1 rounded text-[11px] font-semibold transition-all border",
 value === option.value
 ? "border-blue-500/50 bg-blue-500/10 text-blue-400"
 : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
 )}
 >
 {option.label}
 {option.count !== undefined && (
 <span className="ml-1.5 opacity-60">({option.count})</span>
 )}
 </button>
 ))}
 </div>
 );
}
