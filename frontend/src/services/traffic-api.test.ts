// [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add coverage for the Rust collector, flow, and top-talker contracts.
// REASON  : The traffic UI consumes multiple backend payloads whose field names
//           and time-window query semantics must remain synchronized.
// IMPACT  : Traffic analytics UI contract regression coverage only.
// REF     : CNIAP-COLLECTOR-API-CONTRACT-2026-08-29

import { describe, expect, it, vi } from "vitest";

import {
  collectorIsRunning,
  getFlowTotal,
  periodToHours,
  trafficApi,
  type CollectorStatus,
} from "@/services/traffic-api";

describe("collectorIsRunning", () => {
  it("reads the nested Rust collector state", () => {
    const status: CollectorStatus = {
      collectors: {
        netflow: true,
        sflow: false,
        ipfix: true,
        syslog: true,
        snmp_trap: true,
      },
      total_flows_ingested: 42,
      status: "active",
    };

    expect(collectorIsRunning(status, "netflow")).toBe(true);
    expect(collectorIsRunning(status, "sflow")).toBe(false);
  });

  it("treats a missing status as inactive", () => {
    expect(collectorIsRunning(null, "netflow")).toBe(false);
  });
});

describe("flow response helpers", () => {
  it("uses the database count when the Rust response has no ingest total", () => {
    expect(
      getFlowTotal({ status: "ok", count: 7, recent_flows: [] }),
    ).toBe(7);
  });

  it("prefers the explicit ingest total when available", () => {
    expect(
      getFlowTotal({
        status: "offline",
        total_flows_ingested: 12,
        recent_flows: [],
      }),
    ).toBe(12);
  });
});

describe("traffic API query contracts", () => {
  it.each([
    ["1h", 1],
    ["6h", 6],
    ["24h", 24],
    ["7d", 168],
  ] as const)("maps %s to %d hours", (period, hours) => {
    expect(periodToHours(period)).toBe(hours);
  });

  it("sends the backend's hours query for top talkers", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify([]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await trafficApi.getTopTalkers({ period: "7d" });

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/traffic/top-talkers?hours=168"),
      expect.any(Object),
    );
    vi.unstubAllGlobals();
  });
});
