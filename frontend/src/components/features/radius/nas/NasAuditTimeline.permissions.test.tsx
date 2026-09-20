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

import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { NasAuditTimeline } from './NasAuditTimeline';

const auth = vi.hoisted(() => ({ permissions: new Set<string>() }));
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
  useCurrentNasOutage: () => ({ data: { has_open_outage: false }, isLoading: false }),
  useNasOutages: () => ({ data: { items: [incident] }, isLoading: false, error: null }),
  useNasOutageAnnotations: () => ({ data: [] }),
  useAcknowledgeOutage: () => ({ mutate: vi.fn(), isPending: false }),
  useAnnotateOutage: () => ({ mutate: vi.fn(), isPending: false }),
}));

describe('NasAuditTimeline permissions', () => {
  it('keeps incident evidence visible but hides mutation controls from read-only operators', () => {
    auth.permissions = new Set(['radius:read']);
    render(<NasAuditTimeline nasId={7} />);

    expect(screen.getByText('INC #91')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add Note' })).toBeNull();
  });

  it('shows annotation controls to radius writers', () => {
    auth.permissions = new Set(['radius:read', 'radius:write']);
    render(<NasAuditTimeline nasId={7} />);

    expect(screen.getByRole('button', { name: 'Add Note' })).toBeInTheDocument();
  });
});
