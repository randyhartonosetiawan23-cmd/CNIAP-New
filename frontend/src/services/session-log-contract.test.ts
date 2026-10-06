import { describe, expect, it, vi } from 'vitest';
import { getAccountingRecords, getAuthLogs, reconcileStaleSessions } from './radius-api';

const api = vi.hoisted(() => ({ fetch: vi.fn().mockResolvedValue({ items: [], total: 0 }) }));
vi.mock('@/lib/api-client', () => ({ apiFetch: api.fetch, apiPost: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }));

describe('Authentication filter wire contract', () => {
  it('sends the recorded RADIUS reply value expected by the backend exact-match filter', async () => {
    await getAuthLogs({ reply: 'reject' });
    const endpoint = api.fetch.mock.calls.at(-1)?.[0] as string;
    expect(new URL(endpoint, 'http://isolated.test').searchParams.get('reply')).toBe('Access-Reject');
  });
});

describe('Accounting record wire contract', () => {
  it('uses the authoritative radacct primary key for frontend record identity', async () => {
    api.fetch.mockResolvedValueOnce({ items: [{ radacctid: 41, username: 'history-user' }], total: 1 });
    const response = await getAccountingRecords();
    expect(response.items[0].id).toBe(41);
  });
  it('preserves an already normalized accounting record ID', async () => {
    api.fetch.mockResolvedValueOnce({ items: [{ id: 42, username: 'legacy-user' }], total: 1 });
    const response = await getAccountingRecords();
    expect(response.items[0].id).toBe(42);
  });
});
describe('Stale reconciliation wire contract', () => {
  it('sends the threshold as the backend query parameter', async () => {
    await reconcileStaleSessions(75);
    const endpoint = api.fetch.mock.calls.at(-1)?.[0] as string;
    expect(new URL(endpoint, 'http://isolated.test').searchParams.get('threshold_minutes')).toBe('75');
  });
});
