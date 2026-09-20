// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for operational-log polling and error states.
// REASON  : A failed query was presented as an empty live feed, hiding unavailable evidence.
// IMPACT  : NAS detail Logs tab data-state truthfulness contract.
// REF     : NAS-ENTERPRISE-UX-AUDIT-2026-09-20

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { NasOperationalEvents } from './NasOperationalEvents';

const hooks = vi.hoisted(() => ({
  auth: { data: undefined, isLoading: false, isError: true, refetch: vi.fn() },
  accounting: { data: { items: [] }, isLoading: false, isError: false, refetch: vi.fn() },
}));

vi.mock('@/hooks/useRadiusData', () => ({
  useAuthLogs: () => hooks.auth,
  useAccountingRecords: () => hooks.accounting,
}));

describe('NasOperationalEvents data states', () => {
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
