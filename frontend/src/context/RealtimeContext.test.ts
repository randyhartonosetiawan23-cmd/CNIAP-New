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

    it("has null lastEvent and flowStats", () => {
        expect(initialState.lastEvent).toBeNull();
        expect(initialState.flowStats).toBeNull();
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

    it("replaces a previous lastEvent", () => {
        const first = makeEvent("ping");
        const second = makeEvent("pong");
        let state = reducer(makeState(), { type: "SET_LAST_EVENT", event: first });
        state = reducer(state, { type: "SET_LAST_EVENT", event: second });
        expect(state.lastEvent).toEqual(second);
    });
});

describe("reducer — FLOW_STATS", () => {
    it("stores flow stats", () => {
        const data: FlowStatsLive = {
            flowsPerSecond: 1500,
            bytesPerSecond: 1_000_000,
            activeExporters: 3,
            updatedAt: "2026-03-03T00:00:00Z",
        };
        const next = reducer(makeState(), { type: "FLOW_STATS", data });
        expect(next.flowStats).toEqual(data);
    });

    it("replaces previous flow stats", () => {
        const first: FlowStatsLive = {
            flowsPerSecond: 100,
            bytesPerSecond: 500,
            activeExporters: 1,
            updatedAt: "2026-01-01T00:00:00Z",
        };
        const second: FlowStatsLive = {
            flowsPerSecond: 200,
            bytesPerSecond: 1000,
            activeExporters: 2,
            updatedAt: "2026-01-02T00:00:00Z",
        };
        let state = reducer(makeState(), { type: "FLOW_STATS", data: first });
        state = reducer(state, { type: "FLOW_STATS", data: second });
        expect(state.flowStats?.flowsPerSecond).toBe(200);
    });
});

describe("reducer — ANOMALY_DETECTED", () => {
    it("updates activeAnomalyCount", () => {
        const next = reducer(makeState(), { type: "ANOMALY_DETECTED", count: 7 });
        expect(next.activeAnomalyCount).toBe(7);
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

    it("newest alerts appear first", () => {
        let state = makeState();
        state = reducer(state, { type: "ALERT", alert: makeAlert("old") });
        state = reducer(state, { type: "ALERT", alert: makeAlert("new") });
        expect(state.alerts[0].id).toBe("new");
    });

    it("caps at MAX_ALERTS (50) without error", () => {
        let state = makeState();
        for (let i = 0; i < 60; i++) {
            state = reducer(state, { type: "ALERT", alert: makeAlert(String(i)) });
        }
        expect(state.alerts.length).toBe(50);
        // Most recent (id="59") is first
        expect(state.alerts[0].id).toBe("59");
    });
});

describe("reducer — ZTP_EVENT", () => {
    it("prepends ZTP event", () => {
        const next = reducer(makeState(), {
            type: "ZTP_EVENT",
            host: "sw-01",
            ip: "10.0.0.1",
            timestamp: "2026-03-03T00:00:00Z",
        });
        expect(next.ztpEvents[0].host).toBe("sw-01");
    });

    it("caps at MAX_ZTP (20)", () => {
        let state = makeState();
        for (let i = 0; i < 25; i++) {
            state = reducer(state, {
                type: "ZTP_EVENT",
                host: `sw-${i}`,
                ip: `10.0.0.${i}`,
                timestamp: "2026-03-03T00:00:00Z",
            });
        }
        expect(state.ztpEvents.length).toBe(20);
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

    it("does not affect other alerts", () => {
        let state = makeState();
        const alerts: LiveAlert[] = [
            { id: "a1", severity: "high", message: "", source: "", timestamp: "", acked: false },
            { id: "a2", severity: "low", message: "", source: "", timestamp: "", acked: false },
        ];
        for (const a of alerts) state = reducer(state, { type: "ALERT", alert: a });
        state = reducer(state, { type: "ACK_ALERT", id: "a1" });
        const a2 = state.alerts.find((a) => a.id === "a2");
        expect(a2?.acked).toBe(false);
    });
});

describe("reducer — unknown action", () => {
    it("returns state unchanged for unknown actions", () => {
        // @ts-expect-error intentionally passing unknown action
        const next = reducer(makeState({ activeAnomalyCount: 5 }), { type: "UNKNOWN" });
        expect(next.activeAnomalyCount).toBe(5);
    });
});

// ---------------------------------------------------------------------------
// eventToAction
// ---------------------------------------------------------------------------

describe("eventToAction — flow_stats_update", () => {
    it("maps to FLOW_STATS action with correct fields", () => {
        const event = makeEvent("flow_stats_update", {
            flows_per_second: 1200,
            bytes_per_second: 2_000_000,
            active_exporters: 5,
        });
        const action = eventToAction(event);
        expect(action?.type).toBe("FLOW_STATS");
        if (action?.type === "FLOW_STATS") {
            expect(action.data.flowsPerSecond).toBe(1200);
            expect(action.data.bytesPerSecond).toBe(2_000_000);
            expect(action.data.activeExporters).toBe(5);
        }
    });
});

describe("eventToAction — anomaly events", () => {
    it("maps 'anomaly.detected' to ANOMALY_DETECTED", () => {
        const action = eventToAction(makeEvent("anomaly.detected", { active_count: 3 }));
        expect(action?.type).toBe("ANOMALY_DETECTED");
        if (action?.type === "ANOMALY_DETECTED") {
            expect(action.count).toBe(3);
        }
    });

    it("maps 'anomaly_detected' (snake_case) to ANOMALY_DETECTED", () => {
        const action = eventToAction(makeEvent("anomaly_detected", { active_count: 2 }));
        expect(action?.type).toBe("ANOMALY_DETECTED");
    });

    it("defaults count to 1 when active_count is missing", () => {
        const action = eventToAction(makeEvent("anomaly_detected", {}));
        if (action?.type === "ANOMALY_DETECTED") {
            expect(action.count).toBe(1);
        }
    });
});

describe("eventToAction — alert events", () => {
    it("maps 'alert.new' to ALERT", () => {
        const action = eventToAction(
            makeEvent("alert.new", { id: "x1", severity: "critical", message: "Down", source: "zabbix" })
        );
        expect(action?.type).toBe("ALERT");
        if (action?.type === "ALERT") {
            expect(action.alert.severity).toBe("critical");
            expect(action.alert.acked).toBe(false);
        }
    });

    it("maps 'new_alert' alias to ALERT", () => {
        const action = eventToAction(makeEvent("new_alert", {}));
        expect(action?.type).toBe("ALERT");
    });
});

describe("eventToAction — ZTP events", () => {
    it("maps 'ztp.boot' to ZTP_EVENT", () => {
        const action = eventToAction(
            makeEvent("ztp.boot", { hostname: "sw-02", ip_address: "192.168.1.2" })
        );
        expect(action?.type).toBe("ZTP_EVENT");
        if (action?.type === "ZTP_EVENT") {
            expect(action.host).toBe("sw-02");
            expect(action.ip).toBe("192.168.1.2");
        }
    });

    it("maps 'device_boot' alias to ZTP_EVENT", () => {
        const action = eventToAction(
            makeEvent("device_boot", { hostname: "ap-01", ip_address: "10.1.1.1" })
        );
        expect(action?.type).toBe("ZTP_EVENT");
    });
});

describe("eventToAction — unknown event", () => {
    it("returns null for unknown event types", () => {
        const action = eventToAction(makeEvent("heartbeat", {}));
        expect(action).toBeNull();
    });
});
