// [2026-05-18] engineer@sistem.id
// CHANGE  : Refactored bandwidth-inventory.types.ts for strict alignment with advanced controls
// REASON  : Ensuring zero-warning type safety and supporting complex QoS filtering logic
// IMPACT  : Bandwidth Profiles Registry
// REF     : BANDWIDTH-MGMT-IMPL

export interface BandwidthInventoryFilters {
    search: string;
    priority: string; // 'all' | '1' | '2' | '4' | '8'
    has_burst: string; // 'all' | 'yes' | 'no'
}

export interface BandwidthFilters {
    query: string;
    priorities: number[];
    hasBurst: boolean | null;
    minDownload: number | null;
    maxDownload: number | null;
}

export const DEFAULT_BANDWIDTH_FILTERS: BandwidthFilters = {
    query: '',
    priorities: [],
    hasBurst: null,
    minDownload: null,
    maxDownload: null,
};

export interface SavedBandwidthFilter {
    id: string;
    name: string;
    filters: BandwidthFilters;
}
