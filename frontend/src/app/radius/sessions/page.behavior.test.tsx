import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SessionsPage from './page';
import { ApiError } from '@/lib/api-client';

const mocks = vi.hoisted(() => ({
  permissions: new Set(['radius:read', 'radius:write', 'device:read', 'device:write', 'audit:read']),
  accounting: vi.fn(), auth: vi.fn(), devices: vi.fn(), confirm: vi.fn(),
  reconcile: vi.fn(), success: vi.fn(), errorToast: vi.fn(),
  active: { sessions: [], counts: { active_sessions: 0, unique_users_today: 0 }, loading: false,
    error: null as Error | null, sessionsError: null as Error | null, countsAvailable: true,
    sessionsAvailable: true, isRefreshing: false, lastUpdatedAt: 1,
    refresh: vi.fn(), handleDisconnect: vi.fn(), handleDisconnectMany: vi.fn(), handleBoost: vi.fn() },
}));
vi.mock('@/hooks/useActiveSessions', () => ({ useActiveSessions: () => mocks.active }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ hasPermission: (permission: string) => mocks.permissions.has(permission), loading: false }) }));
vi.mock('@/context/ToastContext', () => ({ useToast: () => ({ showError: mocks.errorToast, showSuccess: mocks.success }) }));
vi.mock('@/hooks/useConfirmAction', () => ({ useConfirmAction: () => ({ confirmAction: mocks.confirm }) }));
vi.mock('@/services/radius-api', () => ({
  getAccountingRecords: mocks.accounting, getAuthLogs: mocks.auth, reconcileStaleSessions: mocks.reconcile, getCoALogs: vi.fn().mockResolvedValue([]),
}));
vi.mock('@/services/hotspot-api', () => ({ getHotspotDevices: mocks.devices, updateHotspotDevice: vi.fn(), deleteHotspotDevice: vi.fn() }));
vi.mock('@/services/export-api', () => ({ default: { exportSessions: vi.fn() } }));
vi.mock('@/components/ui/DataTable', () => ({
  DataTable: ({ data }: { data: { id: string | number; username?: string; mac_address?: string }[] }) => <div>{data.map((row) => <span key={row.id}>{row.username || row.mac_address}</span>)}</div>,
}));

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}><SessionsPage /></QueryClientProvider>);
}
const record = (username: string) => ({ id: username === 'bob' ? 2 : 1, username, nasipaddress: '192.0.2.1', framedipaddress: null,
  acctsessionid: 'session-1', acctstarttime: '2026-10-04T00:00:00Z', acctstoptime: null, acctsessiontime: 60,
  acctinputoctets: 1, acctoutputoctets: 2, acctterminatecause: null, callingstationid: null });

describe('Session workspace data decisions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.permissions = new Set(['radius:read', 'radius:write', 'device:read', 'device:write', 'audit:read']);
    mocks.accounting.mockReset().mockResolvedValue({ items: [], total: 0 });
    mocks.auth.mockReset().mockResolvedValue({ items: [], total: 0 });
    mocks.devices.mockReset().mockResolvedValue({ items: [], total: 0 });
    mocks.active.error = null; mocks.active.sessionsError = null;
    mocks.reconcile.mockResolvedValue({ count: 3 });
  });

  it('makes failed history retryable rather than implying an empty successful result', async () => {
    mocks.accounting.mockRejectedValue(new Error('history unavailable'));
    show();
    fireEvent.click(screen.getByRole('tab', { name: 'Session history' }));
    expect(await screen.findByRole('button', { name: 'Retry session history' })).toBeInTheDocument();
  });
  it('explains the live backend missing device collection capability without four misleading KPI values', async () => {
    mocks.devices.mockRejectedValue(new ApiError(404, 'Not Found'));
    show();
    fireEvent.click(screen.getByRole('tab', { name: 'Hotspot devices' }));
    expect(await screen.findByText('Device registry unavailable on this backend')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retry hotspot devices' })).toBeNull();
    expect(screen.queryAllByText('No data')).toHaveLength(0);
  });

  it('allows an audit-only reader to inspect the audit workspace without RADIUS mutation access', () => {
    mocks.permissions = new Set(['audit:read']);
    show();
    expect(screen.getByRole('tab', { name: 'CoA actions audit' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reconcile stale sessions' })).toBeNull();
  });

  it('does not claim a healthy stream when the active query has failed', () => {
    mocks.active.error = new Error('active unavailable');
    mocks.active.sessionsError = mocks.active.error;
    show();
    expect(screen.queryByText('Streaming active')).toBeNull();
    expect(screen.getByText('Data unavailable')).toBeInTheDocument();
  });

  it('keeps the newer username result when an earlier request finishes late', async () => {
    let finish!: (value: { items: ReturnType<typeof record>[]; total: number }) => void;
    mocks.accounting.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }))
      .mockResolvedValue({ items: [record('bob')], total: 1 });
    show();
    fireEvent.click(screen.getByRole('tab', { name: 'Session history' }));
    await waitFor(() => expect(mocks.accounting).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByRole('searchbox', { name: /username/i }), { target: { value: 'bob' } });
    await screen.findByText('bob', { exact: true });
    await act(async () => { finish({ items: [record('alice')], total: 1 }); await Promise.resolve(); });
    expect(screen.getByText('bob', { exact: true })).toBeInTheDocument();
    expect(screen.queryByText('alice', { exact: true })).toBeNull();
  });

  it('describes reconciliation as accounting cleanup rather than a confirmed NAS disconnect', () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Reconcile stale sessions' }));
    const options = mocks.confirm.mock.calls[0][0];
    expect(options.message).not.toContain('terminate stale connections');
    expect(options.message).toMatch(/accounting records/i);
  });
  it('reports a successful normalized reconciliation response instead of a false failure', async () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Reconcile stale sessions' }));
    await act(async () => { await mocks.confirm.mock.calls[0][0].onConfirm(); });
    expect(mocks.success).toHaveBeenCalledWith('Accounting reconciled', '3 stale records closed.');
    expect(mocks.errorToast).not.toHaveBeenCalled();
    expect(mocks.active.refresh).toHaveBeenCalled();
  });
});
