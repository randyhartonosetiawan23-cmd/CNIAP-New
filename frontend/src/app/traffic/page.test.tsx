// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for single-flight traffic refreshes and cleanup cancellation.
// REASON  : The 30-second refresh interval could start overlapping requests and update an obsolete page instance.
// IMPACT  : Traffic analytics request lifecycle and unmount behavior; API payloads are unchanged.
// REF     : UI-AUDIT-TRAFFIC-LIFECYCLE-2026-09-16

import type { ReactNode } from "react";
import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { trafficMocks } = vi.hoisted(() => ({
  trafficMocks: {
    getCollectorStatus: vi.fn(),
    getCacheStats: vi.fn(),
    getFlows: vi.fn(),
    getTopTalkers: vi.fn(),
    showError: vi.fn(),
  },
}));

vi.mock("@/lib/next-compat", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/services/traffic-api", () => ({
  default: {
    getCollectorStatus: trafficMocks.getCollectorStatus,
    getCacheStats: trafficMocks.getCacheStats,
    getFlows: trafficMocks.getFlows,
    getTopTalkers: trafficMocks.getTopTalkers,
    formatBytes: (value: number) => String(value),
  },
  collectorIsRunning: () => false,
  getFlowTotal: () => 0,
}));

vi.mock("@/context/ToastContext", () => ({
  useToast: () => ({ showError: trafficMocks.showError }),
}));

vi.mock("@/components/layout/PageHeader", () => ({
  PageHeader: ({ title, actions }: { title: ReactNode; actions?: ReactNode }) => (
    <header>
      <h1>{title}</h1>
      {actions}
    </header>
  ),
}));

vi.mock("framer-motion", () => {
  const MotionDiv = ({ children }: { children?: ReactNode }) => <div>{children}</div>;
  const MotionTr = ({ children }: { children?: ReactNode }) => <tr>{children}</tr>;
  const AnimatePresence = ({ children }: { children?: ReactNode }) => <>{children}</>;

  return {
    AnimatePresence,
    motion: { div: MotionDiv, tr: MotionTr },
  };
});

import TrafficPage from "@/app/traffic/page";

describe("TrafficPage request lifecycle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    trafficMocks.getCollectorStatus.mockReturnValue(new Promise(() => {}));
    trafficMocks.getCacheStats.mockReturnValue(new Promise(() => {}));
    trafficMocks.getFlows.mockReturnValue(new Promise(() => {}));
    trafficMocks.getTopTalkers.mockReturnValue(new Promise(() => {}));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("does not overlap the interval refresh with an in-flight request", async () => {
    const { unmount } = render(<TrafficPage />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30000);
    });

    expect(trafficMocks.getCollectorStatus).toHaveBeenCalledTimes(1);
    expect(trafficMocks.getCacheStats).toHaveBeenCalledTimes(1);
    expect(trafficMocks.getFlows).toHaveBeenCalledTimes(1);
    expect(trafficMocks.getTopTalkers).toHaveBeenCalledTimes(1);

    unmount();
  });

  it("aborts the active refresh when the page unmounts", async () => {
    const { unmount } = render(<TrafficPage />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });

    const [[{ signal }]] = trafficMocks.getCollectorStatus.mock.calls;
    expect(signal).toBeInstanceOf(AbortSignal);
    expect(signal.aborted).toBe(false);

    unmount();

    expect(signal.aborted).toBe(true);
  });
});
