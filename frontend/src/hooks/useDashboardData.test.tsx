// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for TanStack Query cancellation in the executive-summary hook.
// REASON  : The dashboard KPI widget must pass Query cancellation to its analytics service instead of leaking the full query context.
// IMPACT  : Executive-summary widget request lifecycle only; dashboard response mapping is unchanged.
// REF     : UI-AUDIT-ANALYTICS-LIFECYCLE-2026-09-16

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { analyticsMocks } = vi.hoisted(() => ({
  analyticsMocks: {
    getExecutiveSummary: vi.fn(),
  },
}));

vi.mock("@/services/analytics-api", () => ({
  analyticsApi: analyticsMocks,
}));

import { useExecutiveSummary } from "@/hooks/useDashboardData";

describe("useExecutiveSummary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    analyticsMocks.getExecutiveSummary.mockResolvedValue({
      generated_at: "2026-09-16T00:00:00Z",
      health_score: 100,
      health_grade: "A",
      infrastructure: {
        total_hosts: 1,
        online_hosts: 1,
        offline_hosts: 0,
        managed_sites: 1,
        managed_devices: 1,
      },
      security: {
        critical_alerts: 0,
        compliance_score: 100,
        active_threats: 0,
      },
      traffic: {
        avg_throughput: "0 Mbps",
        peak_throughput: "0 Mbps",
        trend: "stable",
      },
    });
  });

  it("passes only the Query cancellation signal to the service", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(() => useExecutiveSummary(0), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(analyticsMocks.getExecutiveSummary).toHaveBeenCalledWith({
      signal: expect.any(AbortSignal),
    });
  });
});
