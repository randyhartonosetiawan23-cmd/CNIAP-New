// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for unavailable fleet reachability telemetry.
// REASON  : Rendering 100% with zero monitored devices falsely communicated confirmed fleet health.
// IMPACT  : NAS KPI truthfulness when telemetry has no denominator.
// REF     : NAS-ENTERPRISE-UX-AUDIT-2026-09-20

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { NasObservabilityGrid } from './NasObservabilityGrid';

describe('NasObservabilityGrid telemetry truthfulness', () => {
  it('renders no data instead of perfect reachability without monitored samples', () => {
    render(
      <NasObservabilityGrid
        stats={{
          total: 0,
          monitored: 0,
          online: 0,
          offline: 0,
          reachable: 0,
          unreachable: 0,
          unknown: 0,
          degraded: 0,
          sessions: 0,
          throughput: '0 bps',
          failedAuth: 0,
          availability: null,
        }}
      />,
    );

    expect(screen.getByText('No data')).toBeInTheDocument();
    expect(screen.queryByText('100.00%')).toBeNull();
  });
});
