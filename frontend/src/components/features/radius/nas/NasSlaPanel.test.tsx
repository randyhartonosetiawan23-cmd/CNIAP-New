// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Require SLA cards to disclose that availability is incident-derived.
// REASON  : A 100% result without coverage metadata must not imply continuous probe coverage.
// IMPACT  : NAS Audit & SLA operator-interpretation regression coverage.
// REF     : NAS-ENTERPRISE-UX-ACCURACY-2026-09-20

// [DATE: 2026-09-21] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for the NAS SLA panel retry path.
// REASON  : A transient SLA query failure currently leaves operators without an in-place recovery action.
// IMPACT  : NAS detail SLA error-state behavior only.
// REF     : NAS-SLA-RECOVERY-2026-09-21

import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { NasSlaPanel } from './NasSlaPanel';

const completeSla = {
  nas_id: 7,
  nasname: 'edge-07',
  sla_target_pct: 99.9,
  periods: [{
    period_label: '24h', period_hours: 24, total_downtime_seconds: 0,
    total_downtime_hours: 0, uptime_percentage: 100, sla_target_pct: 99.9,
    sla_met: true, outage_count: 0, total_outage_duration_seconds: 0,
    mttr_seconds: null, mtbf_seconds: null, maintenance_excluded_seconds: 0,
  }],
};
const slaState = vi.hoisted(() => ({
  data: null as typeof completeSla | null,
  isLoading: false,
  error: null as Error | null,
  refetch: vi.fn(),
}));

vi.mock('@/hooks/useNasOutageData', () => ({
  useNasSla: () => slaState,
}));

describe('NasSlaPanel', () => {
  beforeEach(() => {
    slaState.data = completeSla;
    slaState.isLoading = false;
    slaState.error = null;
    vi.clearAllMocks();
  });

  it('does not present incident-derived 100% as proof of monitoring coverage', () => {
    render(<NasSlaPanel nasId={7} />);

    expect(screen.getByText('100.000%')).toBeInTheDocument();
    expect(screen.getByText(/Calculated from recorded critical outage incidents/i)).toBeInTheDocument();
    expect(screen.getByText(/does not confirm continuous probe coverage/i)).toBeInTheDocument();
  });

  it('announces SLA failures and exposes a retry action', () => {
    slaState.data = null;
    slaState.error = new Error('SLA service unavailable');

    render(<NasSlaPanel nasId={42} />);

    expect(screen.getByRole('alert')).toHaveTextContent(/failed to load sla data/i);
    fireEvent.click(screen.getByRole('button', { name: /retry sla data/i }));
    expect(slaState.refetch).toHaveBeenCalledOnce();
  });

  it('preserves second-level downtime when the backend rounded hours to zero', () => {
    slaState.data = { ...completeSla, periods: [{ ...completeSla.periods[0], total_downtime_seconds: 5, total_downtime_hours: 0 }] };
    render(<NasSlaPanel nasId={7} />);
    expect(screen.getByText('5s')).toBeInTheDocument();
  });

  it('retains three-decimal uptime so a breach does not appear to meet its target', () => {
    slaState.data = { ...completeSla, periods: [{ ...completeSla.periods[0], uptime_percentage: 99.899, sla_met: false }] };
    render(<NasSlaPanel nasId={7} />);
    expect(screen.getByText('99.899%')).toBeInTheDocument();
    expect(screen.getByText('BREACH')).toBeInTheDocument();
  });

  it('shows downtime budget context and discloses the maintenance policy', () => {
    render(<NasSlaPanel nasId={7} />);
    expect(screen.getByText('Budget remaining')).toBeInTheDocument();
    expect(screen.getByText(/Maintenance time counts toward downtime/i)).toBeInTheDocument();
  });
});
