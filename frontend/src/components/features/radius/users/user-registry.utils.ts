import type { RadiusAttribute, RadiusUser, RadiusUserCreatePayload, RadiusUserUpdatePayload } from '@/services/radius-api';
import type { UserFilters } from './user-management.types';
import { downloadSessionCsv } from '../sessions/session-utils';

export const USER_REGISTRY_LIMIT = 10000;
export type RegistryKind = 'users' | 'guests';
export type UserFormValues = Partial<RadiusUser> & { password?: string };

export function isGuestAccount(username: string): boolean {
  return username.toLowerCase().startsWith('guest_');
}

export function normalizeUserFilters(value: unknown): UserFilters {
  const saved = value as Partial<UserFilters> | null;
  return {
    query: typeof saved?.query === 'string' ? saved.query : '',
    statuses: Array.isArray(saved?.statuses) ? saved.statuses.filter(status => status === 'online' || status === 'offline') : [],
    groups: Array.isArray(saved?.groups) ? saved.groups.filter((group): group is string => typeof group === 'string') : [],
  };
}

export function filterRegistryUsers(users: RadiusUser[], filters: UserFilters, kind: RegistryKind): RadiusUser[] {
  const query = filters.query.trim().toLowerCase();
  return users.filter(user => {
    if (kind === 'guests' && !isGuestAccount(user.username)) return false;
    if (query && ![user.username, user.full_name, user.department, user.comment, ...(user.groups ?? [])]
      .some(value => value?.toLowerCase().includes(query))) return false;
    // Legacy persisted keys describe authorization, not live connectivity.
    if (filters.statuses.length && !filters.statuses.includes(user.is_active ? 'online' : 'offline')) return false;
    return !filters.groups.length || (user.groups ?? []).some(group => filters.groups.includes(group));
  });
}

export function userUpdatePayload(values: UserFormValues): RadiusUserUpdatePayload {
  let attributes = [...(values.custom_attributes ?? [])];
  const replace = (kind: RadiusAttribute['kind'], attribute: string, value: string | null) => {
    attributes = attributes.filter(existing => existing.kind !== kind || existing.attribute !== attribute);
    if (value !== null) attributes.push({ kind, attribute, op: ':=', value, is_sensitive: false });
  };
  // The API replaces custom attributes AFTER processing flat QoS fields. Use one
  // canonical attribute set to avoid restoring old limits or duplicate creation.
  if (values.bandwidth_limit_kbps != null || values.upload_limit_kbps != null) {
    const down = values.bandwidth_limit_kbps ?? 0, up = values.upload_limit_kbps ?? 0;
    replace('reply', 'Mikrotik-Rate-Limit', down || up ? `${up}k/${down}k` : null);
  }
  if (values.data_quota_mb != null) replace('check', 'Usage-Data-Monthly-Limit', values.data_quota_mb > 0 ? String(values.data_quota_mb) : null);
  if (values.time_quota_hours != null) replace('check', 'Usage-Time-Monthly-Limit', values.time_quota_hours > 0 ? String(values.time_quota_hours) : null);
  return {
    full_name: values.full_name ?? '', department: values.department ?? '', comment: values.comment ?? '',
    groups: values.groups ?? [], custom_attributes: attributes, is_active: values.is_active ?? true,
    ...(values.password ? { password: values.password } : {}),
  };
}

export function userCreatePayload(values: UserFormValues): RadiusUserCreatePayload {
  return { ...userUpdatePayload(values), username: values.username ?? '', password: values.password ?? '' };
}

export function validateUserForm(values: UserFormValues, editing: boolean, kind: RegistryKind): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!/^[a-zA-Z0-9._@:-]{1,64}$/.test(values.username ?? '')) errors.username = 'Use 1–64 letters, digits, or . _ @ : -';
  if (kind === 'guests' && (!values.username?.startsWith('guest_') || values.username.length <= 6)) errors.username = 'Guest usernames must start with guest_ and include an identifier.';
  if ((!editing || values.password) && ((values.password?.length ?? 0) < 4 || (values.password?.length ?? 0) > 128)) errors.password = 'Use a password of 4–128 characters.';
  for (const key of ['bandwidth_limit_kbps', 'upload_limit_kbps', 'data_quota_mb', 'time_quota_hours'] as const) {
    const value = values[key];
    if (value != null && (!Number.isSafeInteger(value) || value < 0)) errors[key] = 'Use a non-negative whole number.';
  }
  return errors;
}

export function exportRegistryCsv(users: RadiusUser[], kind: RegistryKind): void {
  const scoped = kind === 'guests' ? users.filter(user => isGuestAccount(user.username)) : users;
  downloadSessionCsv(`radius-${kind}-visible-${new Date().toISOString().slice(0, 10)}.csv`,
    ['username', 'full_name', 'department', 'comment', 'is_active', 'groups', 'open_accounting_sessions', 'monthly_usage_bytes'],
    scoped.map(user => [user.username, user.full_name, user.department, user.comment, user.is_active,
      (user.groups ?? []).join(';'), user.active_sessions, user.total_usage_30d]));
}

export async function runUserBatch(users: RadiusUser[], operation: (user: RadiusUser) => Promise<unknown>) {
  const succeeded: string[] = [], failed: string[] = [];
  for (let offset = 0; offset < users.length; offset += 5) {
    const chunk = users.slice(offset, offset + 5);
    const outcomes = await Promise.allSettled(chunk.map(operation));
    outcomes.forEach((outcome, index) => (outcome.status === 'fulfilled' ? succeeded : failed).push(chunk[index].username));
  }
  return { succeeded, failed };
}
