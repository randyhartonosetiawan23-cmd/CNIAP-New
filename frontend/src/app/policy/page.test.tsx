import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PolicyRule } from '@/services/policy-api';

const fixture = vi.hoisted(() => ({ permissions: ['policy:read', 'policy:write'], api: {
  getRules: vi.fn(), getStats: vi.fn(), getHistory: vi.fn(), createRule: vi.fn(), updateRule: vi.fn(), deployRules: vi.fn(),
} }));
vi.mock('@/services/policy-api', () => ({ policyApi: fixture.api }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: { id: 1, permissions: fixture.permissions }, loading: false, hasPermission: (permission: string) => fixture.permissions.includes(permission) }) }));
vi.mock('@/context/ToastContext', () => ({ useToast: () => ({ showError: vi.fn(), showSuccess: vi.fn() }) }));
vi.mock('@/hooks/useConfirmAction', () => ({ useConfirmAction: () => ({ confirmDelete: vi.fn(), confirmWarning: vi.fn() }) }));
vi.mock('@/components/features/policy/PolicyTable', () => ({ PolicyTable: ({ data }: { data: PolicyRule[] }) => <div>{data.map(rule => <span key={rule.id}>{rule.name}</span>)}</div> }));
import PolicyPage from '@/app/policy/page';

function mount() { return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><PolicyPage /></QueryClientProvider>); }
beforeEach(() => {
  vi.clearAllMocks(); fixture.permissions = ['policy:read', 'policy:write'];
  fixture.api.getRules.mockResolvedValue([]);
  fixture.api.getStats.mockResolvedValue({ total_rules: 0, active_rules: 0, total_hits: 0, ab_tests_running: 0, scopes_distribution: {} });
  fixture.api.getHistory.mockResolvedValue({ count: 1, deployments: [{ version: 7, timestamp: '2026-09-16T00:00:00Z', policies: Array.from({ length: 12 }, () => ({})), targets: ['rust_engine'], status: 'success', deployed_by: 'operator' }] });
  fixture.api.createRule.mockResolvedValue({ id: 9 });
});
describe('Policy workspace', () => {
  it('loads real history only when opened and labels it as backend-reported publishing', async () => {
    mount(); await screen.findByRole('heading', { name: 'Policy Engine' });
    expect(fixture.api.getHistory).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Deployment history' }));
    expect(await screen.findByText('Version 7')).toBeInTheDocument();
    expect(screen.getByText('12 rules')).toBeInTheDocument();
    expect(screen.getByText(/These records do not acknowledge application/)).toBeInTheDocument();
    expect(fixture.api.getHistory).toHaveBeenCalledWith(20, expect.any(AbortSignal));
  });
  it('creates a template with POST semantics, a valid slug and no read-only fields', async () => {
    mount(); fireEvent.click(await screen.findByRole('button', { name: 'Use Auto-disconnect oldest template' }));
    expect(screen.getByRole('heading', { name: 'Create policy rule' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Create rule' }));
    await waitFor(() => expect(fixture.api.createRule).toHaveBeenCalledOnce());
    expect(fixture.api.updateRule).not.toHaveBeenCalled();
    expect(fixture.api.createRule.mock.calls[0][0]).toMatchObject({ slug: 'auto-disconnect-oldest-session', scope: 'accounting', effect: 'permit' });
    expect(fixture.api.createRule.mock.calls[0][0]).not.toHaveProperty('id');
  });
  it('retains a rejected draft and allows retry', async () => {
    fixture.api.createRule.mockRejectedValueOnce(new Error('Registry rejected duplicate slug'));
    mount(); fireEvent.click(await screen.findByRole('button', { name: 'Use Dynamic bandwidth split template' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create rule' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Registry rejected duplicate slug');
    expect(screen.getByRole('textbox', { name: 'Slug' })).toHaveValue('dynamic-bandwidth-splitting');
    fireEvent.click(screen.getByRole('button', { name: 'Create rule' }));
    await waitFor(() => expect(fixture.api.createRule).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
  it('keeps loaded rules when the independent statistics request fails', async () => {
    fixture.api.getRules.mockResolvedValue([{ id: 1, name: 'Rule still available', slug: 'available', scope: 'authorization', effect: 'permit', is_active: true }]);
    fixture.api.getStats.mockRejectedValue(new Error('Stats unavailable'));
    mount(); expect(await screen.findByText('Rule still available')).toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent('Policy statistics could not be synchronized');
    expect(screen.getByText('Sync failed')).toBeInTheDocument();
  });
  it('does not fetch denied resources or expose write controls to readers', async () => {
    fixture.permissions = []; mount();
    expect(screen.getByRole('alert')).toHaveTextContent('Policy read permission is required');
    expect(fixture.api.getRules).not.toHaveBeenCalled(); expect(fixture.api.getStats).not.toHaveBeenCalled();
  });
});
