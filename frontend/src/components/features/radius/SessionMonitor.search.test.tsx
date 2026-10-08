import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SessionMonitor } from './SessionMonitor';
import type { ActiveSession } from '@/services/radius-api';

vi.mock('@/hooks/useConfirmAction', () => ({ useConfirmAction: () => ({ confirmAction: vi.fn() }) }));
const base: ActiveSession = { username: 'alice', nas_ip_address: '192.0.2.1', framed_ip_address: '198.51.100.1', acct_session_id: 'session-alice', acct_start_time: '2026-10-05T00:00:00Z', duration_seconds: 60, acct_input_octets: 1, acct_output_octets: 2, mac_address: 'AA:BB:CC:DD:EE:FF' };
function show() {
  render(<SessionMonitor sessions={[base, { ...base, username: 'bob', nas_ip_address: '192.0.2.2', framed_ip_address: '198.51.100.2', acct_session_id: 'session-bob', mac_address: '11:22:33:44:55:66' }]} loading={false} canWrite={false} onInspect={vi.fn()} handleDisconnect={vi.fn()} handleDisconnectMany={vi.fn()} handleBoost={vi.fn()} />);
}
describe('Loaded session context search', () => {
  it.each(['192.0.2.1', '198.51.100.1', 'session-alice', 'aa:bb:cc:dd:ee:ff'])('matches the advertised context %s', (term) => {
    show();
    fireEvent.change(screen.getByPlaceholderText(/Filter identity|Search username/), { target: { value: term } });
    expect(screen.getByRole('button', { name: 'alice' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'bob' })).toBeNull();
  });
  it('distinguishes a local search miss from an empty accounting stream', () => {
    show();
    fireEvent.change(screen.getByPlaceholderText(/Filter identity|Search username/), { target: { value: 'missing-user' } });
    expect(screen.getByText('No sessions match these filters')).toBeInTheDocument();
    expect(screen.queryByText('RADIUS has not reported an active session yet.')).toBeNull();
  });
});
