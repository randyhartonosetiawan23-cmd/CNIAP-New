// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Require SLA cards to disclose that availability is incident-derived.
// REASON  : A 100% result without coverage metadata must not imply continuous probe coverage.
// IMPACT  : NAS Audit & SLA operator-interpretation regression coverage.
// REF     : NAS-ENTERPRISE-UX-ACCURACY-2026-09-20

import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { NasSlaPanel } from './NasSlaPanel';

vi.mock('@/hooks/useNasOutageData', () => ({
  useNasSla: () => ({
    data: {
      nas_id: 7,
      nasname: 'edge-07',
      sla_target_pct: 99.9,
      periods: [{
        period_label: '24h', period_hours: 24, total_downtime_seconds: 0,
        total_downtime_hours: 0, uptime_percentage: 100, sla_target_pct: 99.9,
        sla_met: true, outage_count: 0, total_outage_duration_seconds: 0,
        mttr_seconds: null, mtbf_seconds: null, maintenance_excluded_seconds: 0,
      }],
    },
    isLoading: false,
    error: null,
  }),
}));

describe('NasSlaPanel calculation provenance', () => {
  it('does not present incident-derived 100% as proof of monitoring coverage', () => {
    render(<NasSlaPanel nasId={7} />);

    expect(screen.getByText('100.00%')).toBeInTheDocument();
    expect(screen.getByText(/Calculated from recorded critical outage incidents/i)).toBeInTheDocument();
    expect(screen.getByText(/does not confirm continuous probe coverage/i)).toBeInTheDocument();
  });
});
