// [DATE: 2026-09-02] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for NAS telemetry query gating.
// REASON  : Hidden NAS detail tabs eagerly refreshed expensive SNMP, flow, and analytics reads.
// IMPACT  : TanStack Query enablement for NAS detail telemetry and CoA analytics.
// REF     : NAS-TELEMETRY-QUERY-GATING-2026-09-02

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  useCoAMetrics,
  useNasAnalytics,
  useNasDnsForensics,
  useNasFlowSummary,
  useNasPortMonthlyStats,
  useNasPortStats,
} from './useRadiusData';

const useQueryMock = vi.hoisted(() => vi.fn());

vi.mock('@tanstack/react-query', () => ({
  useQuery: useQueryMock,
}));

describe('NAS telemetry query gating', () => {
  beforeEach(() => {
    useQueryMock.mockReset();
    useQueryMock.mockImplementation((options: { enabled?: boolean }) => options);
  });

  it('keeps detail telemetry queries disabled when their tab is hidden', () => {
    useNasAnalytics(42, 30000, false);
    expect(useQueryMock).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: false }));

    useNasFlowSummary(42, 24, 30000, false);
    expect(useQueryMock).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: false }));

    useNasPortStats(42, 1, 30000, false);
    expect(useQueryMock).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: false }));

    useCoAMetrics(24, false);
    expect(useQueryMock).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: false }));

    useNasDnsForensics('192.0.2.42', '1d', false);
    expect(useQueryMock).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: false }));
  });

  it('keeps monthly interface history disabled until the Network tab is active', () => {
    useNasPortMonthlyStats(42, 7, 2026, false);
    expect(useQueryMock).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: false }));

    useNasPortMonthlyStats(42, 7, 2026, true);
    expect(useQueryMock).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: true }));
  });
});
