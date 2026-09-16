// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for caller cancellation propagation in the traffic service.
// REASON  : Traffic refreshes must be cancellable when the page is superseded or unmounted.
// IMPACT  : Frontend traffic-service request options only; backend payload contracts are unchanged.
// REF     : UI-AUDIT-TRAFFIC-LIFECYCLE-2026-09-16

import { beforeEach, describe, expect, it, vi } from "vitest";

const { apiFetchMock } = vi.hoisted(() => ({
  apiFetchMock: vi.fn().mockResolvedValue([]),
}));

vi.mock("@/lib/api-client", () => ({
  apiFetch: apiFetchMock,
}));

import { trafficApi } from "@/services/traffic-api";

describe("traffic API request options", () => {
  beforeEach(() => {
    apiFetchMock.mockClear();
  });

  it("forwards the caller signal to collector status requests", async () => {
    const signal = new AbortController().signal;

    await trafficApi.getCollectorStatus({ signal });

    expect(apiFetchMock).toHaveBeenCalledWith(
      "/rust-proxy/collectors/status",
      { signal },
    );
  });

  it("forwards the caller signal to top-talker requests", async () => {
    const signal = new AbortController().signal;

    await trafficApi.getTopTalkers({ period: "24h" }, { signal });

    expect(apiFetchMock).toHaveBeenCalledWith(
      "/traffic/top-talkers?hours=24",
      { signal },
    );
  });
});
