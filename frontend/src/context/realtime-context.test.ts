/**
 * Unit tests for RealtimeContext pure logic:
 *  - reducer — state transitions for all Action types
 *  - eventToAction — WS event → Action mapper
 *  - initialState — shape contract
 */

import { describe, it, expect } from "vitest";
import {
    reducer,
    eventToAction,
    initialState,
    type RealtimeState,
    type LiveAlert,
    type FlowStatsLive,
} from "./RealtimeContext";
import type { WSEvent } from "@/hooks/useWebSocket";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeState(overrides: Partial<RealtimeState> = {}): RealtimeState {
    return { ...initialState, ...overrides };
}

function makeEvent(type: string, data: Record<string, unknown> = {}): WSEvent {
    return { type, data, timestamp: "2026-03-03T00:00:00Z" };
}

// ---------------------------------------------------------------------------
// initialState
// ---------------------------------------------------------------------------

describe("initialState", () => {
    it("has falsy isConnected", () => {
        expect(initialState.isConnected).toBe(false);
    });

    it("has zeroed flowStats", () => {
        expect(initialState.lastEvent).toBeNull();
        expect(initialState.flowStats.bandwidth).toBe(0);
        expect(initialState.flowStats.flowsPerSecond).toBe(0);
    });

    it("has empty arrays for alerts and ztpEvents", () => {
        expect(initialState.alerts).toEqual([]);
        expect(initialState.ztpEvents).toEqual([]);
    });
});

// ---------------------------------------------------------------------------
// reducer
// ---------------------------------------------------------------------------

describe("reducer — CONNECTED / DISCONNECTED", () => {
    it("sets isConnected=true on CONNECTED", () => {
        const next = reducer(makeState({ isConnected: false }), { type: "CONNECTED" });
        expect(next.isConnected).toBe(true);
    });

    it("sets isConnected=false on DISCONNECTED", () => {
        const next = reducer(makeState({ isConnected: true }), { type: "DISCONNECTED" });
        expect(next.isConnected).toBe(false);
    });
});

describe("reducer — SET_LAST_EVENT", () => {
    it("stores the event in lastEvent", () => {
        const event = makeEvent("ping");
        const next = reducer(makeState(), { type: "SET_LAST_EVENT", event });
        expect(next.lastEvent).toEqual(event);
    });
});

describe("reducer — FLOW_STATS", () => {
    it("stores flow stats", () => {
        const stats: FlowStatsLive = {
            bandwidth: 1_000_000,
            flowsPerSecond: 1200,
            activeUsers: 150,
            activeExporters: 3,
            timestamp: "2026-03-03T00:00:00Z",
        };
        const next = reducer(makeState(), { type: "FLOW_STATS", stats });
        expect(next.flowStats).toEqual(stats);
    });
});

describe("reducer — ANOMALY_DETECTED", () => {
    it("updates activeAnomalyCount and history", () => {
        const anomaly = {
            id: "anom-1",
            type: "DDoS",
            severity: "critical",
            description: "Attack",
            timestamp: "2026-03-03T00:00:00Z",
        };
        const next = reducer(makeState(), { type: "ANOMALY_DETECTED", count: 5, anomaly });
        expect(next.activeAnomalyCount).toBe(5);
        expect(next.lastAnomalies[0].id).toBe("anom-1");
    });
});

describe("reducer — ALERT", () => {
    const makeAlert = (id: string): LiveAlert => ({
        id,
        severity: "high",
        message: "Test alert",
        source: "zabbix",
        timestamp: "2026-03-03T00:00:00Z",
        acked: false,
    });

    it("prepends alert to the front of the list", () => {
        const alert = makeAlert("a1");
        const next = reducer(makeState(), { type: "ALERT", alert });
        expect(next.alerts[0]).toEqual(alert);
    });

    it("caps at MAX_ALERTS (50)", () => {
        let state = makeState();
        for (let i = 0; i < 60; i++) {
            state = reducer(state, { type: "ALERT", alert: makeAlert(String(i)) });
        }
        expect(state.alerts.length).toBe(50);
        expect(state.alerts[0].id).toBe("59");
    });
});

describe("reducer — ZTP_EVENT", () => {
    it("prepends ZTP event", () => {
        const next = reducer(makeState(), {
            type: "ZTP_EVENT",
            event: {
                host: "sw-01",
                ip: "10.0.0.1",
                timestamp: "2026-03-03T00:00:00Z",
            }
        });
        expect(next.ztpEvents[0].host).toBe("sw-01");
    });
});

describe("reducer — ACK_ALERT", () => {
    it("marks the specific alert as acked", () => {
        const alert: LiveAlert = {
            id: "alert-1",
            severity: "critical",
            message: "Disk full",
            source: "zabbix",
            timestamp: "2026-03-03T00:00:00Z",
            acked: false,
        };
        let state = reducer(makeState(), { type: "ALERT", alert });
        state = reducer(state, { type: "ACK_ALERT", id: "alert-1" });
        expect(state.alerts[0].acked).toBe(true);
    });
});

// ---------------------------------------------------------------------------
// eventToAction
// ---------------------------------------------------------------------------

describe("eventToAction — flow_stats_update", () => {
    it("maps to FLOW_STATS action", () => {
        const event = makeEvent("flow_stats_update", {
            bytes_per_second: 2_000_000,
            flows_per_second: 1500,
            active_users: 50,
            active_exporters: 2,
        });
        const action = eventToAction(event);
        expect(action?.type).toBe("FLOW_STATS");
        if (action?.type === "FLOW_STATS") {
            expect(action.stats.bandwidth).toBe(2_000_000);
            expect(action.stats.flowsPerSecond).toBe(1500);
            expect(action.stats.activeUsers).toBe(50);
            expect(action.stats.activeExporters).toBe(2);
        }
    });
});

describe("eventToAction — anomaly events", () => {
    it("maps 'anomaly.detected' to ANOMALY_DETECTED", () => {
        const action = eventToAction(makeEvent("anomaly.detected", { active_count: 3, id: "a1", type: "scan" }));
        expect(action?.type).toBe("ANOMALY_DETECTED");
        if (action?.type === "ANOMALY_DETECTED") {
            expect(action.count).toBe(3);
            expect(action.anomaly?.id).toBe("a1");
        }
    });
});

describe("eventToAction — alert events", () => {
    it("maps 'alert.new' to ALERT", () => {
        const action = eventToAction(
            makeEvent("alert.new", { alert_id: "x1", severity: "critical", message: "Down", source: "zabbix" })
        );
        expect(action?.type).toBe("ALERT");
        if (action?.type === "ALERT") {
            expect(action.alert.severity).toBe("critical");
        }
    });
});

describe("eventToAction — ZTP events", () => {
    it("maps 'ztp.boot' to ZTP_EVENT", () => {
        const action = eventToAction(
            makeEvent("ztp.boot", { hostname: "sw-02", ip_address: "192.168.1.2" })
        );
        expect(action?.type).toBe("ZTP_EVENT");
        if (action?.type === "ZTP_EVENT") {
            expect(action.event.host).toBe("sw-02");
        }
    });
});
