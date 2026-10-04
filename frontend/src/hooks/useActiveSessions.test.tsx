import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useActiveSessions } from './useActiveSessions';
import type { ActiveSession } from '@/services/radius-api';

const state = vi.hoisted(() => ({ disconnect: vi.fn(), bandwidth: vi.fn(), success: vi.fn(), error: vi.fn() }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ hasPermission: () => true, loading: false }) }));
vi.mock('@/context/ToastContext', () => ({ useToast: () => ({ showSuccess: state.success, showError: state.error }) }));
vi.mock('@/hooks/useConfirmAction', () => ({ useConfirmAction: () => ({ confirmAction: vi.fn() }) }));
vi.mock('@/services/radius-api', () => ({ getActiveSessions: vi.fn().mockResolvedValue([]),
  getSessionCounts: vi.fn().mockResolvedValue({ active_sessions: 0, unique_users_today: 0 }),
  disconnectSession: state.disconnect, changeBandwidth: state.bandwidth }));

function hook() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(() => useActiveSessions({ autoRefresh: false }), {
    wrapper: ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
}
const session = (index: number): ActiveSession => ({ username: `user-${index}`, acct_session_id: String(index),
  nas_ip_address: '192.0.2.1', framed_ip_address: '198.51.100.1', acct_start_time: '2026-10-04T00:00:00Z',
  duration_seconds: 1, acct_input_octets: 0, acct_output_octets: 0 });

describe('Session mutation evidence and pressure', () => {
  beforeEach(() => { vi.clearAllMocks(); state.bandwidth.mockResolvedValue({ status: 'queued', message: 'Request accepted' }); });
  it('bounds bulk requests and returns failed targets for operator review', async () => {
    let inFlight = 0; let maximum = 0;
    state.disconnect.mockImplementation(async (request: { username?: string }) => {
      inFlight++; maximum = Math.max(maximum, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 5)); inFlight--;
      if (request.username === 'user-9') throw new Error('Rejected');
      return { status: 'queued', message: 'Request accepted' };
    });
    const view = hook();
    let outcome: { failed: ActiveSession[] } | undefined;
    await act(async () => { outcome = await view.result.current.handleDisconnectMany(Array.from({ length: 16 }, (_, index) => session(index))); });
    expect(maximum).toBeLessThanOrEqual(5);
    expect(outcome?.failed.map((value) => value.username)).toEqual(['user-9']);
  });
  it('does not claim a queued bandwidth request has already been applied', async () => {
    const view = hook();
    await act(async () => { await view.result.current.handleBoost(session(1)); });
    expect(state.success).toHaveBeenCalledWith('Bandwidth change requested', expect.not.stringContaining('applied'));
  });
});
