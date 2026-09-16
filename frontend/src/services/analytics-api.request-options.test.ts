// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for caller cancellation propagation in the executive-summary service.
// REASON  : Dashboard widgets use TanStack Query and must cancel obsolete analytics requests during unmount or refetch.
// IMPACT  : Frontend analytics-service transport options only; response payloads and endpoint contracts are unchanged.
// REF     : UI-AUDIT-ANALYTICS-LIFECYCLE-2026-09-16

import { beforeEach, describe, expect, it, vi } from "vitest";

const { apiFetchMock } = vi.hoisted(() => ({
  apiFetchMock: vi.fn().mockResolvedValue({}),
}));

vi.mock("@/lib/api-client", () => ({
  apiFetch: apiFetchMock,
}));

import { analyticsApi } from "@/services/analytics-api";

describe("analytics API request options", () => {
  beforeEach(() => {
    apiFetchMock.mockClear();
  });

  it("forwards the caller signal to executive-summary requests", async () => {
    const signal = new AbortController().signal;

    await analyticsApi.getExecutiveSummary({ signal });

    expect(apiFetchMock).toHaveBeenCalledWith(
      "/analytics/executive/summary",
      { signal },
    );
  });
});
