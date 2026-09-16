// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for single-flight topology refreshes and cleanup cancellation.
// REASON  : The topology interval could overlap a slow graph request and retain an obsolete API call after unmount.
// IMPACT  : Topology visualization request lifecycle only; graph payload and rendering contracts are unchanged.
// REF     : UI-AUDIT-TOPOLOGY-LIFECYCLE-2026-09-16

import type { ReactNode } from "react";
import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { topologyMocks } = vi.hoisted(() => ({
  topologyMocks: {
    apiFetch: vi.fn(),
    setNodes: vi.fn(),
    setEdges: vi.fn(),
  },
}));

vi.mock("@/lib/api-client", () => ({
  apiFetch: topologyMocks.apiFetch,
}));

vi.mock("reactflow", () => {
  const passthrough = ({ children }: { children?: ReactNode }) => <div>{children}</div>;

  return {
    addEdge: vi.fn(),
    Background: passthrough,
    Controls: passthrough,
    Panel: passthrough,
    Position: { Bottom: "bottom", Left: "left", Right: "right", Top: "top" },
    default: passthrough,
    ReactFlow: passthrough,
    useEdgesState: (initial: unknown[]) => [initial, topologyMocks.setEdges, vi.fn()],
    useNodesState: (initial: unknown[]) => [initial, topologyMocks.setNodes, vi.fn()],
  };
});

vi.mock("dagre", () => ({
  default: {
    graphlib: {
      Graph: class {
        setDefaultEdgeLabel() {}
        setGraph() {}
        setNode() {}
        setEdge() {}
        node() {
          return { x: 110, y: 90 };
        }
      },
    },
    layout() {},
  },
}));

vi.mock("@/components/features/topology/DeviceNode", () => ({
  default: () => <div />,
}));

import TopologyMapV2 from "@/components/features/topology/TopologyMapV2";

describe("TopologyMapV2 request lifecycle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    topologyMocks.apiFetch.mockReturnValue(new Promise(() => {}));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("does not overlap the interval refresh with an in-flight graph request", async () => {
    const { unmount } = render(<TopologyMapV2 />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30000);
    });

    expect(topologyMocks.apiFetch).toHaveBeenCalledTimes(1);

    unmount();
  });

  it("aborts the active graph request when the map unmounts", async () => {
    const { unmount } = render(<TopologyMapV2 />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });

    const [[, options]] = topologyMocks.apiFetch.mock.calls;
    const signal = options?.signal as AbortSignal | undefined;
    expect(signal).toBeInstanceOf(AbortSignal);
    expect(signal?.aborted).toBe(false);

    unmount();

    expect(signal?.aborted).toBe(true);
  });
});
