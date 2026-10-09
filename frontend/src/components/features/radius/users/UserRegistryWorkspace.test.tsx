import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UserRegistryWorkspace } from './UserRegistryWorkspace';
import type { RadiusUser } from '@/services/radius-api';
import type * as ApiClient from '@/lib/api-client';

const state = vi.hoisted(() => ({
  list: vi.fn(), profiles: vi.fn(), portal: vi.fn(), policy: vi.fn(), error: vi.fn(), success: vi.fn(),
  permissions: ['radius:read'], router: { push: vi.fn() }, searchParams: new URLSearchParams(),
}));
vi.mock('@/lib/next-compat', () => ({ useRouter: () => state.router, useSearchParams: () => state.searchParams }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ loading: false, hasPermission: (permission: string) => state.permissions.includes(permission) }) }));
vi.mock('@/context/ToastContext', () => ({ useToast: () => ({ showError: state.error, showSuccess: state.success }) }));
vi.mock('@/hooks/useConfirmAction', () => ({ useConfirmAction: () => ({ confirmDelete: vi.fn(), confirmWarning: vi.fn() }) }));
vi.mock('@/hooks/useWebSocket', () => ({ useWebSocket: vi.fn() }));
vi.mock('@/services/radius-api', () => ({ getRadiusUsers: state.list, getRadiusProfiles: state.profiles,
  createRadiusUser: vi.fn(), updateRadiusUser: vi.fn(), deleteRadiusUser: vi.fn(), disconnectUserSessions: vi.fn(), exportRadiusUsersXlsx: vi.fn() }));
vi.mock('@/services/hotspot-api', () => ({ getGuestProfiles: state.policy }));
vi.mock('@/lib/api-client', async importOriginal => ({ ...await importOriginal<typeof ApiClient>(), apiFetch: state.portal }));
vi.mock('./UserImportModal', () => ({ UserImportModal: () => null }));
const account = (username: string): RadiusUser => ({ id: 1, username, full_name: 'Operator', department: '', comment: '',
  is_active: true, groups: [], custom_attributes: [], created_at: null, created_by: null, active_sessions: 700, total_usage_30d: 0 });

beforeEach(() => {
  vi.clearAllMocks(); localStorage.clear(); state.permissions = ['radius:read']; state.searchParams = new URLSearchParams();
  state.list.mockResolvedValue([account('operator')]); state.profiles.mockResolvedValue([]);
  state.portal.mockResolvedValue(null); state.policy.mockRejectedValue(Error('Forbidden'));
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('Registry snapshot accuracy', () => {
  it('uses projected per-user session counts and removes invented authentication metrics', async () => {
    render(<UserRegistryWorkspace kind="users" />);
    await waitFor(() => expect(screen.getAllByText('700')).toHaveLength(2));
    expect(screen.queryByText('Auth Success (24h)')).not.toBeInTheDocument();
    expect(screen.queryByText('Security Exceptions')).not.toBeInTheDocument();
    expect(state.list).toHaveBeenCalledWith({ limit: 10000 });
  });
  it('retains successful rows on failed refresh and makes recovery explicit', async () => {
    render(<UserRegistryWorkspace kind="users" />);
    await screen.findByRole('button', { name: 'operator' });
    state.list.mockRejectedValueOnce(Error('offline'));
    fireEvent.click(screen.getByRole('button', { name: 'Refresh identity registry' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('last successful snapshot'));
    expect(screen.getByRole('button', { name: 'operator' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Export identities' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Retry sync' }));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });
  it('discards a late stale snapshot after a newer refresh has succeeded', async () => {
    let resolveOld!: (value: RadiusUser[]) => void;
    state.list.mockReturnValueOnce(new Promise<RadiusUser[]>(resolve => { resolveOld = resolve; }));
    vi.useFakeTimers();
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    render(<UserRegistryWorkspace kind="users" />);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(state.list).toHaveBeenCalledOnce();
    state.list.mockResolvedValueOnce([account('newest')]);
    // Polling supersedes the pending initial request after its cadence elapses.
    await act(async () => { await vi.advanceTimersByTimeAsync(30000); });
    expect(screen.getByRole('button', { name: 'newest' })).toBeVisible();
    await act(async () => resolveOld([account('stale')]));
    expect(screen.queryByRole('button', { name: 'stale' })).not.toBeInTheDocument();
  });
});
