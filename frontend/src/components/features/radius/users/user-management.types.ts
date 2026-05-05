// [2026-05-05] Antigravity
// CHANGE  : Defined UserFilters and UserStats for industrial hardening
// REASON  : Standardize state management across RADIUS management modules
// IMPACT  : RadiusUsersPage, UserInventoryControls, UserStats
// REF     : UI-UX-NOC-DASHBOARD

export interface UserFilters {
    query: string;
    statuses: ('online' | 'offline')[];
    groups: string[];
}

export const DEFAULT_USER_FILTERS: UserFilters = {
    query: '',
    statuses: [],
    groups: []
};

export interface UserStats {
    total: number;
    active: number;
    restricted: number;
    compliance: number;
    recentProvisioning: number;
}
