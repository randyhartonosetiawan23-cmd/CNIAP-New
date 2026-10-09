import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider, focusManager } from '@tanstack/react-query';
import { UserRegistryWorkspace } from './UserRegistryWorkspace';
import type { RadiusUser } from '@/services/radius-api';
import type * as ApiClient from '@/lib/api-client';
import type { WSEvent } from '@/hooks/useWebSocket';

const state = vi.hoisted(() => ({
  list: vi.fn(), profiles: vi.fn(), portal: vi.fn(), policy: vi.fn(), error: vi.fn(), success: vi.fn(),
  permissions: ['radius:read'], router: { push: vi.fn() }, searchParams: new URLSearchParams(),
  onEvent: undefined as ((event: WSEvent) => void) | undefined,
}));
vi.mock('@/lib/next-compat', () => ({ useRouter: () => state.router, useSearchParams: () => state.searchParams }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: { id: 1, role_slug: 'viewer', permissions: state.permissions }, loading: false, hasPermission: (permission: string) => state.permissions.includes(permission) }) }));
vi.mock('@/context/ToastContext', () => ({ useToast: () => ({ showError: state.error, showSuccess: state.success }) }));
vi.mock('@/hooks/useConfirmAction', () => ({ useConfirmAction: () => ({ confirmDelete: vi.fn(), confirmWarning: vi.fn() }) }));
vi.mock('@/hooks/useWebSocket', () => ({ useWebSocket: ({ onEvent }: { onEvent: (event: WSEvent) => void }) => { state.onEvent = onEvent; } }));
vi.mock('@/services/radius-api', () => ({ getRadiusUsers: state.list, getRadiusProfiles: state.profiles,
  createRadiusUser: vi.fn(), updateRadiusUser: vi.fn(), deleteRadiusUser: vi.fn(), disconnectUserSessions: vi.fn(), exportRadiusUsersXlsx: vi.fn() }));
vi.mock('@/services/hotspot-api', () => ({ getGuestProfiles: state.policy }));
vi.mock('@/lib/api-client', async importOriginal => ({ ...await importOriginal<typeof ApiClient>(), apiFetch: state.portal }));
vi.mock('./UserImportModal', () => ({ UserImportModal: () => null }));
const account = (username: string, id = 1): RadiusUser => ({ id, username, full_name: 'Operator', department: '', comment: '',
  is_active: true, groups: [], custom_attributes: [], created_at: null, created_by: null, active_sessions: 700, total_usage_30d: 0 });
const clients: QueryClient[] = [];
function workspace(kind: 'users' | 'guests', client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })) {
  clients.push(client);
  return { client, view: render(<QueryClientProvider client={client}><UserRegistryWorkspace kind={kind} key={kind} /></QueryClientProvider>) };
}

beforeEach(() => {
  vi.clearAllMocks(); localStorage.clear(); state.permissions = ['radius:read']; state.searchParams = new URLSearchParams();
  state.list.mockResolvedValue([account('operator')]); state.profiles.mockResolvedValue([]);
  state.portal.mockResolvedValue(null); state.policy.mockRejectedValue(Error('Forbidden')); focusManager.setFocused(true);
});
afterEach(() => { clients.splice(0).forEach(client => client.clear()); focusManager.setFocused(undefined); vi.useRealTimers(); vi.restoreAllMocks(); });

describe('Registry snapshot performance and accuracy', () => {
  it('loads a bounded first snapshot without waiting for profile inventory', async () => {
    state.profiles.mockReturnValue(new Promise(() => {}));
    workspace('users');
    await waitFor(() => expect(screen.getAllByText('700')).toHaveLength(2));
    expect(screen.queryByText('Auth Success (24h)')).not.toBeInTheDocument();
    expect(state.list).toHaveBeenCalledWith(expect.objectContaining({ limit: 100, signal: expect.any(AbortSignal) }));
    expect(state.profiles).not.toHaveBeenCalled();
    expect(state.list).toHaveBeenCalledOnce();
  });
  it('publishes the first 100 accounts while the full 3,555-row request remains pending', async () => {
    let finish!: (value: RadiusUser[]) => void;
    const full = new Promise<RadiusUser[]>(resolve => { finish = resolve; });
    const first = Array.from({ length: 100 }, (_, index) => account(`u${index}`, index + 1));
    state.list.mockImplementation(({ limit }: { limit: number }) => limit === 100 ? Promise.resolve(first) : full);
    workspace('users');
    await screen.findByRole('button', { name: 'Inspect u0' });
    expect(screen.getByText('Loading remaining accounts…')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Export identities' })).toBeDisabled();
    await act(async () => finish(Array.from({ length: 3555 }, (_, index) => account(`u${index}`, index + 1))));
    await waitFor(() => expect(screen.getByText('3,555 accounts synchronized')).toBeVisible());
    expect(state.list).toHaveBeenCalledTimes(2);
  });
  it('reuses a fresh complete Users snapshot when navigating to Guests', async () => {
    state.list.mockResolvedValue([account('operator'), account('guest_aabb', 2)]);
    const { client, view } = workspace('users');
    await screen.findByRole('button', { name: 'Inspect operator' });
    view.rerender(<QueryClientProvider client={client}><UserRegistryWorkspace kind="guests" key="guests" /></QueryClientProvider>);
    await screen.findByRole('button', { name: 'Inspect guest_aabb' });
    expect(screen.queryByRole('button', { name: 'Inspect operator' })).not.toBeInTheDocument();
    expect(state.list).toHaveBeenCalledOnce();
  });
  it('guest first-load requests only the supported guest username search', async () => {
    state.list.mockResolvedValue([account('guest_aabb')]);
    state.portal.mockReturnValue(new Promise(() => {}));
    state.policy.mockReturnValue(new Promise(() => {}));
    workspace('guests');
    await screen.findByRole('button', { name: 'Inspect guest_aabb' });
    expect(state.list).toHaveBeenCalledWith(expect.objectContaining({ q: 'guest_', limit: 100 }));
  });
  it('retains successful rows on failed refresh and makes recovery explicit', async () => {
    workspace('users');
    await screen.findByRole('button', { name: 'operator' });
    state.list.mockRejectedValueOnce(Error('offline'));
    fireEvent.click(screen.getByRole('button', { name: 'Refresh identity registry' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('last successful snapshot'));
    expect(screen.getByRole('button', { name: 'operator' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Export identities' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Retry sync' }));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });
  it('aborts an unmounted registry request instead of leaving background work running', async () => {
    let signal!: AbortSignal;
    state.list.mockImplementation((params: { signal: AbortSignal }) => { signal = params.signal; return new Promise(() => {}); });
    const { view } = workspace('users');
    await waitFor(() => expect(state.list).toHaveBeenCalledOnce());
    view.unmount();
    expect(signal.aborted).toBe(true);
  });
  it('does not overlap a pending registry request with cadence polling', async () => {
    state.list.mockReturnValue(new Promise(() => {}));
    vi.useFakeTimers();
    workspace('users');
    await act(async () => { await vi.advanceTimersByTimeAsync(60000); });
    expect(state.list).toHaveBeenCalledOnce();
  });
  it('coalesces session event storms instead of reloading the full registry every 500ms', async () => {
    workspace('users');
    await screen.findByRole('button', { name: 'Inspect operator' });
    vi.useFakeTimers();
    await act(async () => {
      for (let index = 0; index < 100; index++) state.onEvent?.({ type: 'session.start', data: { username: 'operator' }, timestamp: new Date().toISOString() } as WSEvent);
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(state.list).toHaveBeenCalledOnce();
  });
});
