// [2026-05-05] Antigravity
// CHANGE  : Refactored UserInventoryControls to use IndustrialControlBar shared component
// REASON  : Eliminate duplication and ensure absolute visual parity with screenshots
// IMPACT  : RADIUS Users Registry controls
// REF     : UI-UX-CONSOLIDATION

import React from "react";
import { 
    IndustrialControlBar, 
    IndustrialFilterChip, 
    IndustrialFilterSection 
} from "@/components/ui/IndustrialControlBar";
import type { UserFilters } from "./user-management.types";

interface UserInventoryControlsProps {
    filters: UserFilters;
    setFilters: (f: UserFilters) => void;
    isRefreshing: boolean;
    onRefresh: () => void;
    onClearFilters: () => void;
    activeFiltersCount: number;
    filteredCount: number;
    totalCount: number;
    pageSize: number;
    setPageSize: (s: number) => void;
    setIsFilterPanelOpen: (open: boolean) => void;
    isFilterPanelOpen: boolean;
    groupOptions: string[];
}

export function UserInventoryControls({
    filters,
    setFilters,
    isRefreshing,
    onRefresh,
    onClearFilters,
    activeFiltersCount,
    filteredCount,
    totalCount,
    pageSize,
    setPageSize,
    setIsFilterPanelOpen,
    isFilterPanelOpen,
    groupOptions
}: UserInventoryControlsProps) {
    const toggleFilter = <K extends keyof UserFilters>(key: K, value: string) => {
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
            placeholder="SEARCH IDENTITY REGISTRY (USERNAME, NAME, COMMENT)..."
            onRefresh={onRefresh}
            isRefreshing={isRefreshing}
            onReset={onClearFilters}
            pageSize={pageSize}
            onPageSizeChange={setPageSize}
            onToggleAdvanced={() => setIsFilterPanelOpen(!isFilterPanelOpen)}
            isAdvancedOpen={isFilterPanelOpen}
            activeFiltersCount={activeFiltersCount}
            metadataLeft={`VAULT VISIBILITY  ${filteredCount}/${totalCount}`}
            metadataRight="REGISTRY SYNCHRONIZED"
        >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <IndustrialFilterSection title="Account State">
                    {['online', 'offline'].map(s => (
                        <IndustrialFilterChip
                            key={s}
                            label={s}
                            active={filters.statuses.includes(s as 'online' | 'offline')}
                            onClick={() => toggleFilter('statuses', s)}
                        />
                    ))}
                </IndustrialFilterSection>

                <IndustrialFilterSection title="Authorization Groups">
                    {groupOptions.map(g => (
                        <IndustrialFilterChip
                            key={g}
                            label={g}
                            active={filters.groups.includes(g)}
                            onClick={() => toggleFilter('groups', g)}
                        />
                    ))}
                </IndustrialFilterSection>
            </div>
        </IndustrialControlBar>
    );
}
