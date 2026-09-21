// [DATE: 2026-09-21] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add focused loading and retry coverage for the dashboard NAS SLA summary.
// REASON  : The summary section disappeared silently while its query was pending or failed.
// IMPACT  : RADIUS dashboard SLA recovery-state regression coverage only.
// REF     : NAS-SLA-DASHBOARD-RECOVERY-2026-09-21

import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import RadiusDashboardPage from './page';

const slaSummaryState = vi.hoisted(() => ({
  data: null,
  isLoading: false,
  error: null as Error | null,
  refetch: vi.fn(),
}));

vi.mock('@/lib/next-compat', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => ({ get: () => null }),
}));
vi.mock('@/lib/icons', () => ({
  Globe: () => null,
  Users: () => null,
  Wifi: () => null,
  Zap: () => null,
  Shield: () => null,
  Activity: () => null,
  Clock: () => null,
}));
vi.mock('echarts-for-react', () => ({ default: () => null }));
vi.mock('@/components/layout/PageHeader', () => ({ PageHeader: () => null }));
vi.mock('@/components/features/monitoring/TieredBreadcrumbs', () => ({ TieredBreadcrumbs: () => null }));
vi.mock('@/components/features/monitoring/MonitoringFilter', () => ({ MonitoringFilter: () => null }));
vi.mock('@/components/features/radius/RadiusSystemHero', () => ({ RadiusSystemHero: () => null }));
vi.mock('@/components/widgets/analytics/TrafficTrendChart', () => ({ TrafficTrendChart: () => null }));
vi.mock('@/components/widgets/analytics/UsageHeatmap', () => ({ UsageHeatmap: () => null }));
vi.mock('@/components/features/monitoring/TopConsumersWidget', () => ({ TopConsumersWidget: () => null }));
vi.mock('@/components/features/radius/NasHealthWidget', () => ({ NasHealthWidget: () => null }));
vi.mock('@/components/features/radius/CoAMetricsWidget', () => ({ CoAMetricsWidget: () => null }));
vi.mock('@/components/features/radius/RadiusQuickActions', () => ({ RadiusQuickActions: () => null }));
vi.mock('@/hooks/useRadiusData', () => ({
  useRadiusStats: () => ({ data: null, isLoading: false, refetch: vi.fn() }),
  useFailedLogins: () => ({ data: [], isLoading: false, refetch: vi.fn() }),
  useUserDistribution: () => ({ data: [] }),
  useActiveSessions: () => ({ data: [], isLoading: false }),
  useNasHealth: () => ({ data: { results: [] } }),
}));
vi.mock('@/hooks/useNasOutageData', () => ({
  useNasSlaSummary: () => slaSummaryState,
}));
vi.mock('@/context/RealtimeContext', () => ({
  useRealtime: () => ({
    pulse: { radius: false, flow: false, alerts: false },
    clearPulse: vi.fn(),
  }),
}));

describe('Radius dashboard SLA summary recovery', () => {
  beforeEach(() => {
    slaSummaryState.data = null;
    slaSummaryState.isLoading = false;
    slaSummaryState.error = null;
    vi.clearAllMocks();
  });

  it('announces when the SLA summary is loading', () => {
    slaSummaryState.isLoading = true;

    render(<RadiusDashboardPage />);

    expect(screen.getByRole('status')).toHaveTextContent(/loading nas sla summary/i);
  });

  it('announces SLA summary failures and retries the query', () => {
    slaSummaryState.error = new Error('summary unavailable');

    render(<RadiusDashboardPage />);

    expect(screen.getByRole('alert')).toHaveTextContent(/unable to load nas sla summary/i);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(slaSummaryState.refetch).toHaveBeenCalledOnce();
  });
});
