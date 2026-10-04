import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { CoAAuditLog } from './CoAAuditLog';

vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ hasPermission: () => true, loading: false }) }));
vi.mock('@/services/radius-api', () => ({ getCoALogs: vi.fn().mockResolvedValue([
  { id: 1, request_id: 'request-1', username: 'audit-user', nas_ip: '192.0.2.1', request_type: 'disconnect',
    status: 'failed', error_message: 'NAS rejected the request', created_at: '2026-10-04T00:00:00Z', updated_at: null,
    created_by: 'operator', attributes: {}, latency_ms: null },
]) }));
class Boundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <p>Render failure</p> : this.props.children; }
}
describe('CoA audit evidence', () => {
  it('marks the snapshot pending immediately when the username filter changes', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const onSnapshotChange = vi.fn();
    render(<QueryClientProvider client={client}><CoAAuditLog onSnapshotChange={onSnapshotChange} /></QueryClientProvider>);
    await screen.findByText('audit-user', { exact: true });
    await waitFor(() => expect(onSnapshotChange).toHaveBeenLastCalledWith(expect.objectContaining({ fetching: false })));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Filter CoA audit by exact username' }), { target: { value: 'new-user' } });
    expect(onSnapshotChange).toHaveBeenLastCalledWith(expect.objectContaining({ fetching: true }));
  });
  it('renders records with a missing latency without crashing', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><Boundary><CoAAuditLog /></Boundary></QueryClientProvider>);
    expect(await screen.findByText('audit-user', { exact: true })).toBeInTheDocument();
    expect(screen.queryByText('Render failure')).toBeNull();
  });
});
