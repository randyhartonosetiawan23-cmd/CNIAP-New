// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize shared search and filter control surfaces.
// REASON  : SearchFilter mixed legacy zinc colors, rounded controls, and inconsistent focus tokens.
// IMPACT  : Shared search/filter controls only; debounce and filter behavior remain unchanged.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-17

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
} from "@/lib/icons/carbon";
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
 className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-foreground transition-colors"
 size={14}
 />
 <input
 type="search"
 value={localSearch}
 onChange={(e) => setLocalSearch(e.target.value)}
 placeholder={searchPlaceholder}
 className="h-9 w-full rounded-none border border-border bg-surface-1 pl-7 pr-7 text-xs text-foreground transition-colors placeholder:text-muted-foreground focus:border-border-strong focus:bg-surface-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
 />
 {localSearch && (
 <button
 onClick={() => setLocalSearch("")}
 className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-none text-muted-foreground hover:bg-surface-highlight hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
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
 "relative flex h-9 shrink-0 items-center gap-1.5 rounded-none border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
 isOpen || hasVal
 ? "bg-surface-highlight border-border-strong text-foreground"
 : "bg-surface-1 border-border text-muted-foreground hover:text-foreground hover:border-border-strong"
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
 className="absolute top-full left-0 mt-1 min-w-[160px] rounded-none border border-border bg-surface-1 shadow-panel-soft z-50 py-1"
 >
 {/* Clear option */}
 {hasVal && (
 <button
 onClick={() => {
 onFilterChange?.(filter.key, "");
 setOpenDropdown(null);
 }}
 type="button"
 className="w-full px-3 py-1.5 text-left text-xs font-semibold text-destructive hover:bg-destructive/10 transition-colors flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
 "w-full px-3 py-1.5 text-left text-xs transition-colors",
 currentValue === option.value
 ? "bg-surface-highlight text-foreground font-semibold"
 : "text-muted-foreground hover:bg-surface-highlight hover:text-foreground"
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
 className="flex h-9 items-center gap-1 px-3 text-xs font-semibold rounded-none border border-border bg-surface-1 text-muted-foreground hover:border-border-strong hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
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
 "px-3 py-1 rounded-none text-xs font-semibold transition-colors border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
 value === option.value
 ? "border-primary/40 bg-primary/10 text-primary"
 : "border-border bg-surface-1 text-muted-foreground hover:border-border-strong hover:text-foreground"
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
