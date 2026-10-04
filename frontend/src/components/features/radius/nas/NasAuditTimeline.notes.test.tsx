import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { NasAuditTimeline } from './NasAuditTimeline';

const calls = vi.hoisted(() => ({ annotations: vi.fn() }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ hasPermission: () => false }) }));
vi.mock('@/context/ToastContext', () => ({ useToast: () => ({ showSuccess: vi.fn(), showError: vi.fn() }) }));
vi.mock('@/hooks/useNasOutageData', () => ({
  useCurrentNasOutage: () => ({ data: { has_open_outage: false, outage: null }, isLoading: false, error: null }),
  useNasOutages: () => ({
    data: { items: [{ id: 77, status: 'closed', severity: 'critical', opened_at: '2026-10-04T00:00:00Z', duration_seconds: 60 }], pagination: { total: 1, total_pages: 1 } },
    isLoading: false, error: null,
  }),
  useNasOutageAnnotations: (id: number, enabled?: boolean) => {
    calls.annotations(id, enabled);
    return { data: [{ id: 1, created_by: 'Duty engineer', action: 'override', created_at: '2026-10-04T00:01:00Z', annotation: 'Validated physical uplink failure', previous_value: 'unknown', new_value: 'uplink_failure' }] };
  },
  useAcknowledgeOutage: () => ({ mutate: vi.fn(), isPending: false }),
  useResolveOutage: () => ({ mutate: vi.fn(), isPending: false }),
  useAnnotateOutage: () => ({ mutate: vi.fn(), isPending: false }),
}));

describe('NAS incident audit notes', () => {
  it('loads notes on demand and preserves actor, action, time, and field-change provenance', () => {
    render(<NasAuditTimeline nasId={7} />);
    expect(calls.annotations).toHaveBeenLastCalledWith(77, false);
    fireEvent.click(screen.getByRole('button', { name: 'Audit notes' }));
    expect(calls.annotations).toHaveBeenLastCalledWith(77, true);
    expect(screen.getByRole('region', { name: 'Audit notes for incident 77' })).toHaveTextContent('Duty engineer');
    expect(screen.getByText('override')).toBeInTheDocument();
    expect(screen.getByText('unknown → uplink_failure')).toBeInTheDocument();
    expect(screen.getByText('Validated physical uplink failure')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add Note' })).toBeNull();
  });
});
