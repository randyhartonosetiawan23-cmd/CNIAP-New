// [2026-05-18] engineer@sistem.id
// CHANGE  : Added high-density NOC comment headers and standard casing
// REASON  : Strict conformance to Rule 1 and repository engineering standards
// IMPACT  : RADIUS Profiles page TypeScript types
// REF     : NOC-OPERATIONAL-REDSIGN

import type { RadiusProfile } from '@/types';

export type ProfileStatus = 'active' | 'disabled' | 'scheduled' | 'legacy';

export type RadiusProfileRow = RadiusProfile;

export interface ProfileStats {
    total: number;
    active: number;
    disabled: number;
    withQos: number;
    qosCoverage: number;
    concurrencyTotal: number;
}

export const DEFAULT_PROFILE_FILTERS = {
    query: '',
    statuses: [] as ProfileStatus[],
    withQos: null as boolean | null,
};

export type ProfileFilters = typeof DEFAULT_PROFILE_FILTERS;
