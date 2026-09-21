// ============================================================
// CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Add permission-visibility coverage for NAS outage annotations.
// REASON      : Read-only operators could invoke controls backed by radius:write endpoints.
// RISK        : UI authorization drift can invite unauthorized mutation attempts.
// MITIGATION  : Assert denied and authorized states while retaining backend enforcement.
// TESTING     : Focused Vitest component test and full frontend suite.
// APPROVAL    : Pending repository review.
// REF         : NAS-ENTERPRISE-UX-AUDIT-2026-09-20
// ============================================================

// [DATE: 2026-09-21] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Cover resolve-control authorization through the current AuthContext contract.
// REASON      : Recovery must not restore the removed canWrite prop or expose outage mutations to read-only operators.
// RISK        : UI permission drift could invite mutation requests that backend RBAC rejects.
// MITIGATION  : Assert resolve visibility for radius:write and absence for radius:read.
// REF         : NAS-AUDIT-RECOVERY-2026-09-21

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { NasAuditTimeline } from './NasAuditTimeline';

const auth = vi.hoisted(() => ({ permissions: new Set<string>() }));
const queries = vi.hoisted(() => ({ page: 1, currentError: null as Error | null }));
const incident = {
  id: 91,
  status: 'closed',
  severity: 'warning',
  duration_seconds: 60,
  opened_at: '2026-09-20T00:00:00Z',
  closed_at: '2026-09-20T00:01:00Z',
};

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ hasPermission: (permission: string) => auth.permissions.has(permission) }),
}));
vi.mock('@/context/ToastContext', () => ({
  useToast: () => ({ showSuccess: vi.fn(), showError: vi.fn() }),
}));
vi.mock('@/hooks/useNasOutageData', () => ({
  useCurrentNasOutage: () => ({
    data: { has_open_outage: true, outage: { ...incident, status: 'acknowledged' } },
    isLoading: false,
    error: queries.currentError,
  }),
  useNasOutages: (_nasId: number, page = 1) => {
    queries.page = page;
    return {
      data: { items: [{ ...incident, id: 90 + page }], pagination: { total: 25, page, page_size: 20, total_pages: 2 } },
      isLoading: false,
      error: null,
    };
  },
  useNasOutageAnnotations: () => ({ data: [] }),
  useAcknowledgeOutage: () => ({ mutate: vi.fn(), isPending: false }),
  useResolveOutage: () => ({ mutate: vi.fn(), isPending: false }),
  useAnnotateOutage: () => ({ mutate: vi.fn(), isPending: false }),
}));

describe('NasAuditTimeline permissions', () => {
  it('keeps incident evidence visible but hides mutation controls from read-only operators', () => {
    auth.permissions = new Set(['radius:read']);
    render(<NasAuditTimeline nasId={7} />);

    expect(screen.getByText('INC #91')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add Note' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Resolve' })).toBeNull();
  });

  it('shows annotation controls to radius writers', () => {
    auth.permissions = new Set(['radius:read', 'radius:write']);
    render(<NasAuditTimeline nasId={7} />);

    expect(screen.getByRole('button', { name: 'Add Note' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Resolve' })).toBeInTheDocument();
  });

  it('shows the complete incident count and navigates paginated history', () => {
    auth.permissions = new Set(['radius:read']);
    render(<NasAuditTimeline nasId={7} />);

    expect(screen.getByText('Incident History (25)')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next incident page' }));

    expect(queries.page).toBe(2);
    expect(screen.getByText('INC #92')).toBeInTheDocument();
  });

  it('distinguishes an unavailable current-outage check from no active outage', () => {
    queries.currentError = new Error('Unavailable');
    render(<NasAuditTimeline nasId={7} />);

    expect(screen.getByRole('alert')).toHaveTextContent(/Current outage status is unavailable/i);
    queries.currentError = null;
  });
});
