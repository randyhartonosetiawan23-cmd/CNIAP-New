import { describe, expect, it, vi } from 'vitest';
import type { RadiusUser } from '@/services/radius-api';
import { DEFAULT_USER_FILTERS } from './user-management.types';
import { filterRegistryUsers, normalizeUserFilters, runUserBatch, userCreatePayload, userUpdatePayload, validateUserForm } from './user-registry.utils';

const user = (username: string, is_active = true): RadiusUser => ({ id: 1, username, is_active, full_name: 'Campus operator', department: 'ICT', comment: 'Ticket, "approved"', groups: ['campus'], custom_attributes: [], active_sessions: 700, total_usage_30d: 0, created_at: null, created_by: null });

describe('Shared Users/Guests registry contracts', () => {
  it('keeps guests a strict guest_ subset while searching department and groups', () => {
    const accounts = [user('guest_aabb'), user('guestbook'), user('operator')];
    expect(filterRegistryUsers(accounts, { ...DEFAULT_USER_FILTERS, query: 'ICT' }, 'guests').map(account => account.username)).toEqual(['guest_aabb']);
    expect(filterRegistryUsers(accounts, { ...DEFAULT_USER_FILTERS, query: 'campus' }, 'users')).toHaveLength(3);
  });
  it('filters account authorization independently of session connectivity', () => {
    const disabled = user('guest_disabled', false);
    expect(filterRegistryUsers([disabled], { ...DEFAULT_USER_FILTERS, statuses: ['offline'] }, 'guests')).toEqual([disabled]);
  });
  it('recovers safely from malformed persisted filters', () => {
    expect(normalizeUserFilters({ query: 9, statuses: ['online', 'fake'], groups: ['campus', null] })).toEqual({ query: '', statuses: ['online'], groups: ['campus'] });
    expect(normalizeUserFilters(null)).toEqual(DEFAULT_USER_FILTERS);
  });
  it('preserves intentional metadata clearing and omits blank password rotations', () => {
    const payload = userUpdatePayload({ full_name: '', department: '', comment: '', password: '' });
    expect(payload).toMatchObject({ full_name: '', department: '', comment: '' });
    expect(payload).not.toHaveProperty('password');
    expect(payload).not.toHaveProperty('username');
    expect(payload).not.toHaveProperty('id');
  });
  it('canonicalizes changed QoS so attribute replacement cannot restore old limits', () => {
    const payload = userUpdatePayload({ bandwidth_limit_kbps: 5000, upload_limit_kbps: 1000, data_quota_mb: 0,
      custom_attributes: [{ kind: 'reply', attribute: 'Mikrotik-Rate-Limit', op: ':=', value: '256k/512k' },
        { kind: 'check', attribute: 'Usage-Data-Monthly-Limit', op: ':=', value: '10' },
        { kind: 'reply', attribute: 'Framed-Pool', op: ':=', value: 'campus' }] });
    expect(payload.custom_attributes).toEqual([{ kind: 'reply', attribute: 'Framed-Pool', op: ':=', value: 'campus' },
      { kind: 'reply', attribute: 'Mikrotik-Rate-Limit', op: ':=', value: '1000k/5000k', is_sensitive: false }]);
    expect(payload).not.toHaveProperty('bandwidth_limit_kbps');
    expect(payload).not.toHaveProperty('data_quota_mb');
  });
  it('preserves advanced QoS attribute strings when limits are not edited', () => {
    const attributes = [{ kind: 'reply' as const, attribute: 'Mikrotik-Rate-Limit', op: ':=', value: '1M/5M 2M/10M 1M/5M 10/10' }];
    expect(userUpdatePayload({ custom_attributes: attributes }).custom_attributes).toEqual(attributes);
  });
  it('builds a creation payload from guest defaults without read-only record fields', () => {
    const payload = userCreatePayload({ ...user('guest_aabb'), password: '1234' });
    expect(payload).toMatchObject({ username: 'guest_aabb', password: '1234' });
    expect(payload).not.toHaveProperty('id');
    expect(payload).not.toHaveProperty('active_sessions');
  });
  it('matches backend credential policy and rejects invalid guest/limit input', () => {
    expect(validateUserForm({ username: 'A:B', password: '1234' }, false, 'users')).toEqual({});
    expect(validateUserForm({ username: 'guest_', password: '12', data_quota_mb: -1 }, false, 'guests')).toHaveProperty('username');
    expect(validateUserForm({ username: 'user', data_quota_mb: 1.5 }, true, 'users')).toHaveProperty('data_quota_mb');
  });
  it('bounds batch concurrency and separates failed accounts for retry', async () => {
    let active = 0, peak = 0;
    const operation = vi.fn(async (account: RadiusUser) => { active++; peak = Math.max(active, peak); await Promise.resolve(); active--; if (account.username === 'u7') throw Error('failed'); });
    const result = await runUserBatch(Array.from({ length: 12 }, (_, index) => user(`u${index}`)), operation);
    expect(peak).toBeLessThanOrEqual(5); expect(operation).toHaveBeenCalledTimes(12);
    expect(result.failed).toEqual(['u7']); expect(result.succeeded).toHaveLength(11);
  });
});
