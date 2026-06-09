// [2026-05-18] engineer@sistem.id
// CHANGE  : Added high-density NOC comment headers and standard casing
// REASON  : Strict conformance to Rule 1 and repository engineering standards
// IMPACT  : RADIUS Profiles page utility functions
// REF     : NOC-OPERATIONAL-REDSIGN

import type { RadiusProfileRow, ProfileStatus } from './profile-management.types';

export function deriveProfileStatus(profile: RadiusProfileRow): ProfileStatus {
    if (!profile.is_active) return 'disabled';
    if (profile.schedule_start_time && profile.schedule_end_time) {
        // [TECHNICAL ASSUMPTION] If it has a schedule, it might be in a 'scheduled' state
        // For now, if active and scheduled, we call it scheduled
        return 'scheduled';
    }
    return 'active';
}

export function matchProfileQuery(profile: RadiusProfileRow, query: string): boolean {
    if (!query.trim()) return true;
    const haystack = [
        profile.name,
        profile.description,
        profile.mikrotik_address_list,
        profile.mikrotik_group,
    ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
    return haystack.includes(query.toLowerCase());
}
