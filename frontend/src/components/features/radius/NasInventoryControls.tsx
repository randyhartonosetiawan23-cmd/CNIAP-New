// [2026-05-01] Antigravity
// CHANGE  : Refactored NasInventoryControls to use IndustrialControlBar shared component
// REASON  : Standardize aesthetics and reuse professional NOC layout patterns
// IMPACT  : NAS Inventory filtering interface
// REF     : UI-UX-CONSOLIDATION

import React from "react";
import { 
    IndustrialControlBar, 
    IndustrialFilterChip, 
    IndustrialFilterSection 
} from "@/components/ui/IndustrialControlBar";
import type { NasInventoryFilters, NasInventoryStatus } from "./nas-inventory.types";

interface NasInventoryControlsProps {
    filters: NasInventoryFilters;
    setFilters: (filters: NasInventoryFilters) => void;
    vendorOptions: string[];
    zoneOptions: string[];
    isFilterPanelOpen: boolean;
    setIsFilterPanelOpen: (open: boolean) => void;
    isRefreshing: boolean;
    onRefresh: () => void;
    onClearFilters: () => void;
    activeFiltersCount: number;
    pageSize: number;
    setPageSize: (size: number) => void;
    filteredCount: number;
    totalCount: number;
}

export function NasInventoryControls({
    filters,
    setFilters,
    vendorOptions,
    zoneOptions,
    isFilterPanelOpen,
    setIsFilterPanelOpen,
    isRefreshing,
    onRefresh,
    onClearFilters,
    activeFiltersCount,
    filteredCount,
    totalCount,
    pageSize,
    setPageSize
}: NasInventoryControlsProps) {
    const toggleFilter = <K extends keyof NasInventoryFilters>(key: K, value: string) => {
        const current = filters[key] as string[];
        const next = current.includes(value)
            ? current.filter(v => v !== value)
            : [...current, value];
        setFilters({ ...filters, [key]: next });
    };
    return (
        <IndustrialControlBar
            query={filters.query}
            onQueryChange={(q) => setFilters({ ...filters, query: q })}
            placeholder="SEARCH INFRASTRUCTURE REGISTRY (IP, NAME, ZONE)..."
            onRefresh={onRefresh}
            isRefreshing={isRefreshing}
            onReset={onClearFilters}
            pageSize={pageSize}
            onPageSizeChange={setPageSize}
            onToggleAdvanced={() => setIsFilterPanelOpen(!isFilterPanelOpen)}
            isAdvancedOpen={isFilterPanelOpen}
            activeFiltersCount={activeFiltersCount}
            metadataLeft={`REGISTRY SCOPE  ${filteredCount}/${totalCount}`}
            metadataRight="FLEET REAL-TIME"
        >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <IndustrialFilterSection title="Infrastructure Zone">
                    {zoneOptions.map(z => (
                        <IndustrialFilterChip
                            key={z}
                            label={z}
                            active={filters.zones.includes(z)}
                            onClick={() => toggleFilter('zones', z)}
                        />
                    ))}
                </IndustrialFilterSection>

                <IndustrialFilterSection title="Operational Status">
                    {(['operational', 'warning', 'critical', 'offline'] as NasInventoryStatus[]).map(s => (
                        <IndustrialFilterChip
                            key={s}
                            label={s}
                            active={filters.statuses.includes(s)}
                            onClick={() => toggleFilter('statuses', s)}
                        />
                    ))}
                </IndustrialFilterSection>

                <IndustrialFilterSection title="Vendor Architecture">
                    {vendorOptions.map(v => (
                        <IndustrialFilterChip
                            key={v}
                            label={v}
                            active={filters.vendors.includes(v)}
                            onClick={() => toggleFilter('vendors', v)}
                        />
                    ))}
                </IndustrialFilterSection>
            </div>
        </IndustrialControlBar>
    );
}