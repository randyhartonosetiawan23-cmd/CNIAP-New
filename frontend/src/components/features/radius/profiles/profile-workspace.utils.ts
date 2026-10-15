import type { RadiusProfile, RadiusProfileCreate, BandwidthProfile, BandwidthProfileCreate } from '@/types';
import type { ProfileFilters } from './profile-management.types';
import type { BandwidthFilters } from '../qos/bandwidth-inventory.types';
import { formatOperationalNumber } from '@/lib/formatters';

export const PROFILE_LIST_LIMIT = 10000;
export function newProfileValues(): RadiusProfileCreate {
  return { name: '', description: '', tracking_mode: 'coarse', is_active: true, auto_disconnect_oldest: false, dynamic_bandwidth_split: false,
    simultaneous_use: 1, session_timeout: null, schedule_days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], schedule_start_time: '00:00', schedule_end_time: '23:59', mikrotik_address_list: null, mikrotik_group: null, bandwidth_profile_id: null, attributes: [] };
}
export function profileValues(profile: RadiusProfile): RadiusProfileCreate {
  return { name: profile.name, description: profile.description, tracking_mode: profile.tracking_mode, is_active: profile.is_active,
    auto_disconnect_oldest: profile.auto_disconnect_oldest, dynamic_bandwidth_split: profile.dynamic_bandwidth_split, simultaneous_use: profile.simultaneous_use,
    session_timeout: profile.session_timeout, schedule_days: profile.schedule_days, schedule_start_time: profile.schedule_start_time, schedule_end_time: profile.schedule_end_time,
    mikrotik_address_list: profile.mikrotik_address_list, mikrotik_group: profile.mikrotik_group, bandwidth_profile_id: profile.bandwidth_profile_id,
    attributes: (profile.attributes ?? []).map(attribute => ({ kind: attribute.kind, attribute: attribute.attribute, op: attribute.op, value: attribute.value, is_sensitive: attribute.is_sensitive })) };
}
export function filterProfiles(profiles: RadiusProfile[], filters: ProfileFilters) {
  const query = filters.query.trim().toLowerCase();
  return profiles.filter(profile => (!query || [profile.name, profile.description, profile.mikrotik_group, profile.mikrotik_address_list].some(value => value?.toLowerCase().includes(query))) &&
    (!filters.statuses.length || filters.statuses.includes(profile.is_active ? 'active' : 'disabled')) && (filters.withQos == null || (profile.bandwidth_profile_id != null) === filters.withQos));
}
export function filterBandwidth(profiles: BandwidthProfile[], filters: BandwidthFilters) {
  const query = filters.query.trim().toLowerCase();
  return profiles.filter(profile => (!query || [profile.name, profile.description].some(value => value?.toLowerCase().includes(query))) &&
    (!filters.priorities.length || filters.priorities.includes(profile.priority)) &&
    (filters.hasBurst == null || !!(profile.download_burst_limit || profile.upload_burst_limit) === filters.hasBurst) &&
    (filters.minDownload == null || profile.download_limit >= filters.minDownload) && (filters.maxDownload == null || profile.download_limit <= filters.maxDownload));
}
export function bandwidthValues(profile?: BandwidthProfile | null): BandwidthProfileCreate {
  return { name: profile?.name ?? '', description: profile?.description ?? '', upload_limit: profile?.upload_limit ?? 1000000, download_limit: profile?.download_limit ?? 10000000,
    upload_burst_limit: profile?.upload_burst_limit ?? null, download_burst_limit: profile?.download_burst_limit ?? null,
    upload_burst_threshold: profile?.upload_burst_threshold ?? null, download_burst_threshold: profile?.download_burst_threshold ?? null,
    upload_burst_time: profile?.upload_burst_time ?? null, download_burst_time: profile?.download_burst_time ?? null,
    priority: profile?.priority ?? 8, upload_min_limit: profile?.upload_min_limit ?? null, download_min_limit: profile?.download_min_limit ?? null, max_data_mb: profile?.max_data_mb ?? null };
}
export function formatProfileRate(value: number | null | undefined): string {
  return value == null || !Number.isFinite(value) ? 'Not recorded' : `${formatOperationalNumber(value / 1000000, 3)} Mbps`;
}
