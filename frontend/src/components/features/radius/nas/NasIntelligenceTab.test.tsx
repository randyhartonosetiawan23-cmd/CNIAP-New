// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for absent CoA telemetry in NAS analytics.
// REASON  : Missing data was rendered as a fabricated 100% success rate and 0 ms latency.
// IMPACT  : NAS detail Analytics tab data-truthfulness contract.
// REF     : NAS-UI-POLISH-2026-09-20

import { render as renderBase, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { NasRow } from '../nas-inventory.types';
import { NasIntelligenceTab } from './NasIntelligenceTab';
const render=(view:ReactNode)=>renderBase(<MemoryRouter>{view}</MemoryRouter>);

vi.mock('@/components/widgets/analytics/TrafficTrendChart', () => ({
  TrafficTrendChart: () => <div>Traffic chart</div>,
}));

describe('NasIntelligenceTab telemetry truthfulness', () => {
  it('shows no sample instead of fabricated healthy CoA metrics', () => {
    render(
      <NasIntelligenceTab
        liveNas={{ id: 7, nasname: '192.0.2.7', shortname: 'Edge-07' } as NasRow}
      />,
    );

    expect(screen.getAllByText('No sample').length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText('100.0%')).toBeNull();
    expect(screen.queryByText('0ms')).toBeNull();
  });

  it('identifies CoA metrics as fleet-wide and does not claim the chart is live', () => {
    render(
      <NasIntelligenceTab
        liveNas={{ id: 7, nasname: '192.0.2.7', shortname: 'Edge-07' } as NasRow}
        coaMetrics={{ success_rate: 99.4, avg_latency_ms: 18 }}
      />,
    );

    expect(screen.getByText('Fleet-wide CoA success (24h)')).toBeInTheDocument();
    expect(screen.getByText('Fleet-wide avg CoA latency (24h)')).toBeInTheDocument();
    expect(screen.queryByText('Live Telemetry')).toBeNull();
  });
  it('distinguishes denied audit access and a zero-sample aggregate from genuine zero latency',()=>{
    const{unmount}=render(<NasIntelligenceTab liveNas={{id:7,nasname:'192.0.2.7'}as NasRow} coaMetrics={{total:0,success_rate:0,avg_latency_ms:0}} />);
    expect(screen.queryByText('0ms')).toBeNull();expect(screen.getAllByText('No sample').length).toBeGreaterThanOrEqual(2);unmount();
    render(<NasIntelligenceTab liveNas={{id:7,nasname:'192.0.2.7'}as NasRow} canReadCoA={false} />);
    expect(screen.getAllByText('Audit access required')).toHaveLength(2);
  });
});
