"use client";

import { ChevronDown, Filter, Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

// ==============================================================================
// TYPES
// ==============================================================================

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

// ==============================================================================
// DEBOUNCE HOOK
// ==============================================================================

function useDebouncedValue<T>(value: T, delay: number): T {
    const [debouncedValue, setDebouncedValue] = useState(value);

    useEffect(() => {
        const timer = setTimeout(() => setDebouncedValue(value), delay);
        return () => clearTimeout(timer);
    }, [value, delay]);

    return debouncedValue;
}

// ==============================================================================
// COMPONENT
// ==============================================================================

/**
 * SearchFilter Component.
 *
 * Combines a search input with multiple dropdown filters.
 *
 * @param onSearchChange - Callback for search input
 * @param filters - Configuration for filter dropdowns
 * @param filterValues - Current filter state
 */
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

    // Debounce search
    const debouncedSearch = useDebouncedValue(localSearch, debounceMs);

    useEffect(() => {
        if (debouncedSearch !== searchValue) {
            onSearchChange(debouncedSearch);
        }
    }, [debouncedSearch, searchValue, onSearchChange]);

    // Close dropdown on outside click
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
        <div className="flex flex-wrap items-center gap-3">
            {/* Search Input */}
            <div className="relative flex-1 min-w-50 max-w-md">
                <Search
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4"
                    style={{ color: "var(--color-foreground-muted)" }}
                />
                <input
                    type="text"
                    value={localSearch}
                    onChange={(e) => setLocalSearch(e.target.value)}
                    placeholder={searchPlaceholder}
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl border outline-none transition-all text-sm focus:ring-2 focus:ring-(--color-primary)/20 focus:border-(--color-primary) placeholder-slate-400"
                    style={{
                        backgroundColor: "var(--color-input)",
                        borderColor: "var(--color-border)",
                        color: "var(--color-foreground)",
                    }}
                />
                {localSearch && (
                    <button
                        onClick={() => setLocalSearch("")}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-md hover:bg-[rgba(255,255,255,0.1)] transition-colors"
                    >
                        <X className="w-3 h-3" style={{ color: "var(--color-foreground-muted)" }} />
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

                        return (
                            <div key={filter.key} className="relative">
                                <button
                                    onClick={() => setOpenDropdown(isOpen ? null : filter.key)}
                                    className="flex items-center gap-2 px-3 py-2.5 rounded-xl border text-sm transition-all hover:border-(--color-primary)"
                                    style={{
                                        backgroundColor: currentValue
                                            ? "var(--color-primary-glow)"
                                            : "var(--color-background-secondary)",
                                        borderColor: currentValue
                                            ? "var(--color-primary)"
                                            : "var(--color-border)",
                                        color: "var(--color-foreground)",
                                    }}
                                >
                                    <Filter className="w-3.5 h-3.5" style={{ color: "var(--color-foreground-muted)" }} />
                                    <span>{selectedOption?.label || filter.label}</span>
                                    <ChevronDown
                                        className={`w-3.5 h-3.5 transition-transform ${isOpen ? "rotate-180" : ""}`}
                                        style={{ color: "var(--color-foreground-muted)" }}
                                    />
                                </button>

                                {/* Dropdown Menu */}
                                {isOpen && (
                                    <div
                                        className="absolute top-full left-0 mt-1 min-w-40 rounded-xl border shadow-lg z-50 py-1 animate-fade-in"
                                        style={{
                                            backgroundColor: "var(--color-card)",
                                            borderColor: "var(--color-border)",
                                        }}
                                    >
                                        {/* Clear option */}
                                        {currentValue && (
                                            <button
                                                onClick={() => {
                                                    onFilterChange?.(filter.key, "");
                                                    setOpenDropdown(null);
                                                }}
                                                className="w-full px-3 py-2 text-left text-sm hover:bg-[rgba(255,255,255,0.05)] transition-colors flex items-center gap-2"
                                                style={{ color: "var(--color-danger)" }}
                                            >
                                                <X className="w-3 h-3" />
                                                Clear
                                            </button>
                                        )}
                                        {filter.options.map((option) => (
                                            <button
                                                key={option.value}
                                                onClick={() => {
                                                    onFilterChange?.(filter.key, option.value);
                                                    setOpenDropdown(null);
                                                }}
                                                className={`w-full px-3 py-2 text-left text-sm hover:bg-[rgba(255,255,255,0.05)] transition-colors ${currentValue === option.value ? "bg-[rgba(255,255,255,0.1)]" : ""
                                                    }`}
                                                style={{ color: "var(--color-foreground)" }}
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
                    className="flex items-center gap-1.5 px-3 py-2 text-sm rounded-xl transition-colors hover:bg-[rgba(255,255,255,0.05)]"
                    style={{ color: "var(--color-foreground-muted)" }}
                >
                    <X className="w-3.5 h-3.5" />
                    Clear all
                </button>
            )}
        </div>
    );
}

// ==============================================================================
// STATUS FILTER PILLS
// ==============================================================================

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
                    className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all border ${value === option.value
                        ? "border-(--color-primary) bg-(--color-primary-glow)"
                        : "border-(--color-border) hover:border-(--color-primary)"
                        }`}
                    style={{
                        color:
                            value === option.value
                                ? "var(--color-primary)"
                                : "var(--color-foreground-muted)",
                        backgroundColor:
                            value === option.value ? "var(--color-primary-glow)" : "transparent",
                    }}
                >
                    {option.label}
                    {option.count !== undefined && (
                        <span className="ml-1.5 opacity-[0.6]">({option.count})</span>
                    )}
                </button>
            ))}
        </div>
    );
}
