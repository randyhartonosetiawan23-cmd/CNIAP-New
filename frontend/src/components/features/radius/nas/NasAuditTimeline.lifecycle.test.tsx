// ============================================================
// CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-21] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Add regression coverage for acknowledged outage resolution and retryable history.
// REASON      : Acknowledged incidents had no visible resolution action and failed history was a dead end.
// RISK        : Operators could leave incidents open or lose audit evidence during transient failures.
// MITIGATION  : Require an auditable resolution note, enforce AuthContext permissions, and expose retry.
// TESTING     : Focused Vitest component test.
// APPROVAL    : Pending repository review.
// REF         : NAS-AUDIT-RECOVERY-2026-09-21
// ============================================================

import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { NasOutageIncident } from '@/types';

import { NasAuditTimeline } from './NasAuditTimeline';

const incident: NasOutageIncident = {
  id: 99,
  nas_id: 42,
  opened_at: '2026-09-04T15:37:00Z',
  closed_at: null,
  duration_seconds: 600,
  status: 'acknowledged',
  severity: 'critical',
  primary_signal: 'icmp',
  estimated_cause: null,
  cause_confidence: null,
  evidence_json: {},
  correlation_id: null,
  affected_sessions_count: null,
  sla_impact_seconds: 900,
  maintenance_excluded_seconds: 0,
  created_at: '2026-09-04T15:37:00Z',
  updated_at: '2026-09-04T15:37:00Z',
};

const state = vi.hoisted(() => ({
  permissions: new Set<string>(),
  current: {
    data: null as { has_open_outage: boolean; outage: NasOutageIncident | null } | null,
    isLoading: false,
    error: null as Error | null,
  },
  list: {
    data: null as {
      items: NasOutageIncident[];
      pagination: { total: number; page: number; page_size: number; total_pages: number };
    } | null,
    isLoading: false,
    error: null as Error | null,
    refetch: vi.fn(),
  },
  resolve: vi.fn(),
}));

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ hasPermission: (permission: string) => state.permissions.has(permission) }),
}));
vi.mock('@/hooks/useNasOutageData', () => ({
  useCurrentNasOutage: () => state.current,
  useNasOutages: () => state.list,
  useNasOutageAnnotations: () => ({ data: [] }),
  useAcknowledgeOutage: () => ({ mutate: vi.fn(), isPending: false }),
  useResolveOutage: () => ({ mutate: state.resolve, isPending: false }),
  useAnnotateOutage: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock('@/context/ToastContext', () => ({
  useToast: () => ({ showSuccess: vi.fn(), showError: vi.fn() }),
}));

describe('NasAuditTimeline lifecycle states', () => {
  beforeEach(() => {
    state.permissions = new Set(['radius:read', 'radius:write']);
    state.current.data = { has_open_outage: true, outage: incident };
    state.current.isLoading = false;
    state.current.error = null;
    state.list.data = {
      items: [incident],
      pagination: { total: 1, page: 1, page_size: 20, total_pages: 1 },
    };
    state.list.isLoading = false;
    state.list.error = null;
    vi.clearAllMocks();
  });

  it('labels an acknowledged outage and provides an auditable resolve action', () => {
    render(<NasAuditTimeline nasId={incident.nas_id} />);

    expect(screen.getByText(/acknowledged outage #99/i)).toBeInTheDocument();
    expect(screen.queryByText(/active outage #99/i)).toBeNull();
    expect(screen.getByText('Open for:')).toBeInTheDocument();
    const resolveButton = screen.getByRole('button', { name: 'Resolve' });
    expect(resolveButton).toBeDisabled();

    fireEvent.change(screen.getByRole('textbox', { name: /resolution note/i }), {
      target: { value: 'Uplink replacement completed' },
    });
    fireEvent.click(resolveButton);

    expect(state.resolve).toHaveBeenCalledWith(
      { outageId: incident.id, data: { annotation: 'Uplink replacement completed' } },
      expect.any(Object),
    );
  });

  it('makes outage-history failures retryable', () => {
    state.list.error = new Error('history unavailable');

    render(<NasAuditTimeline nasId={incident.nas_id} />);

    expect(screen.getByRole('alert')).toHaveTextContent(/failed to load incident history/i);
    fireEvent.click(screen.getByRole('button', { name: /retry outage history/i }));
    expect(state.list.refetch).toHaveBeenCalledOnce();
  });
});
