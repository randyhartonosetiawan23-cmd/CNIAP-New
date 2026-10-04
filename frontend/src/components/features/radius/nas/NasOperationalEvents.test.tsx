// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for operational-log polling and error states.
// REASON  : A failed query was presented as an empty live feed, hiding unavailable evidence.
// IMPACT  : NAS detail Logs tab data-state truthfulness contract.
// REF     : NAS-ENTERPRISE-UX-AUDIT-2026-09-20

import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { NasOperationalEvents } from './NasOperationalEvents';

const hooks = vi.hoisted(() => ({
  auth: { data: undefined as { items: { username: string; is_success: boolean; reply_category: string; reply: string | null; authdate: string }[] } | undefined, isLoading: false, isError: true, refetch: vi.fn() },
  accounting: { data: { items: [] as { username: string; framedipaddress: string | null; acctstarttime: string; acctstoptime: string | null }[] }, isLoading: false, isError: false, refetch: vi.fn() },
}));

vi.mock('@/hooks/useRadiusData', () => ({
  useAuthLogs: () => hooks.auth,
  useAccountingRecords: () => hooks.accounting,
}));

describe('NasOperationalEvents data states', () => {
  beforeEach(() => {
    hooks.auth.data = undefined;
    hooks.auth.isError = true;
    hooks.accounting.data.items = [];
  });

  it('does not invent a RADIUS reply or framed address when fields are absent', () => {
    hooks.auth.isError = false;
    hooks.auth.data = { items: [{ username: 'alice', is_success: true, reply_category: 'Access-Accept', reply: null, authdate: '2026-09-29T01:00:00Z' }] };
    hooks.accounting.data.items = [{ username: 'alice', framedipaddress: null, acctstarttime: '2026-09-29T01:00:00Z', acctstoptime: null }];

    render(<NasOperationalEvents nasIp="192.0.2.7" />);
    expect(screen.getByText('No reply recorded')).toBeInTheDocument();
    expect(screen.queryByText('Standard response payload')).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Accounting' }));
    expect(screen.getByText('Framed IP: Not recorded')).toBeInTheDocument();
    expect(screen.queryByText('Framed IP: 0.0.0.0')).toBeNull();
  });

  it('associates authentication and accounting tabs with their visible streams', () => {
    render(<NasOperationalEvents nasIp="192.0.2.7" />);
    const authTab = screen.getByRole('tab', { name: 'Authentication' });
    expect(screen.getByRole('tabpanel', { name: 'Authentication' }).id).toBe(authTab.getAttribute('aria-controls'));

    fireEvent.click(screen.getByRole('tab', { name: 'Accounting' }));
    const acctTab = screen.getByRole('tab', { name: 'Accounting' });
    expect(screen.getByRole('tabpanel', { name: 'Accounting' }).id).toBe(acctTab.getAttribute('aria-controls'));
  });

  it('shows a retryable error instead of an empty live-feed claim', () => {
    render(<NasOperationalEvents nasIp="192.0.2.7" refreshInterval={30_000} />);

    expect(screen.getByText('Polling every 30s')).toBeInTheDocument();
    expect(screen.getByText('Authentication events unavailable.')).toBeInTheDocument();
    expect(screen.queryByText('Live Feed')).toBeNull();
    expect(screen.queryByText('No recent RADIUS authentication events.')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Retry authentication events' }));
    expect(hooks.auth.refetch).toHaveBeenCalledOnce();
  });
});
