"use client";

/**
 * RealtimeContext — App-wide WebSocket connection and live data store.
 *
 * Provides:
 * - Connection state (isConnected)
 * - Live dashboard metrics (flow stats, active anomalies, ZTP events, etc.)
 * - Unacked alert queue for NOC/monitoring pages
 * - Helper hooks (useRealtimeDashboard, useRealtimeAlerts, etc.)
 *
 * Architecture:
 *   ClientRootLayout
 *     └── RealtimeProvider  ← single WS connection for the whole app
 *           ├── DashboardPage   → useRealtimeDashboard()
 *           ├── MonitoringPage  → useRealtimeAlerts()
 *           └── AnyOtherPage   → useRealtime() for raw events
 */

import React, {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useReducer,
    type ReactNode,
} from "react";
import { useWebSocket, type WSEvent } from "@/hooks/useWebSocket";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface FlowStatsLive {
    flowsPerSecond: number;
    bytesPerSecond: number;
    activeExporters: number;
    updatedAt: string;
}

export interface LiveAlert {
    id: string;
    severity: "critical" | "high" | "medium" | "low" | "info";
    message: string;
    source: string;
    entity?: string;
    timestamp: string;
    acked: boolean;
}

export interface RealtimeState {
    isConnected: boolean;
    lastEvent: WSEvent | null;
    /** Latest flow stats broadcast by Rust Engine via FlowStatsConsumer */
    flowStats: FlowStatsLive | null;
    /** Count of active (unresolved) anomalies pushed by AnomalyConsumer */
    activeAnomalyCount: number;
    /** Recent alerts in the notification queue */
    alerts: LiveAlert[];
    /** ZTP / device-boot events */
    ztpEvents: { host: string; ip: string; timestamp: string }[];
}

// ---------------------------------------------------------------------------
// Reducer
// ---------------------------------------------------------------------------

type Action =
    | { type: "CONNECTED" }
    | { type: "DISCONNECTED" }
    | { type: "SET_LAST_EVENT"; event: WSEvent }
    | { type: "FLOW_STATS"; data: FlowStatsLive }
    | { type: "ANOMALY_DETECTED"; count: number }
    | { type: "ALERT"; alert: LiveAlert }
    | { type: "ZTP_EVENT"; host: string; ip: string; timestamp: string }
    | { type: "ACK_ALERT"; id: string };

const MAX_ALERTS = 50;
const MAX_ZTP = 20;

/** @internal – exported for unit-testing only */
export const initialState: RealtimeState = {
    isConnected: false,
    lastEvent: null,
    flowStats: null,
    activeAnomalyCount: 0,
    alerts: [],
    ztpEvents: [],
};

/** @internal – exported for unit-testing only */
export function reducer(state: RealtimeState, action: Action): RealtimeState {
    switch (action.type) {
        case "CONNECTED":
            return { ...state, isConnected: true };
        case "DISCONNECTED":
            return { ...state, isConnected: false };
        case "SET_LAST_EVENT":
            return { ...state, lastEvent: action.event };
        case "FLOW_STATS":
            return { ...state, flowStats: action.data };
        case "ANOMALY_DETECTED":
            return { ...state, activeAnomalyCount: action.count };
        case "ALERT":
            // Newest first, cap at MAX_ALERTS
            return {
                ...state,
                alerts: [action.alert, ...state.alerts].slice(0, MAX_ALERTS),
            };
        case "ZTP_EVENT":
            return {
                ...state,
                ztpEvents: [
                    { host: action.host, ip: action.ip, timestamp: action.timestamp },
                    ...state.ztpEvents,
                ].slice(0, MAX_ZTP),
            };
        case "ACK_ALERT":
            return {
                ...state,
                alerts: state.alerts.map((a) =>
                    a.id === action.id ? { ...a, acked: true } : a
                ),
            };
        default:
            return state;
    }
}

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------

interface RealtimeContextValue extends RealtimeState {
    /** Send a raw WS message (e.g. subscribe to extra room) */
    sendMessage: (msg: Record<string, unknown>) => void;
    /** Mark an alert as acknowledged */
    ackAlert: (id: string) => void;
}

const RealtimeContext = createContext<RealtimeContextValue | undefined>(undefined);

// ---------------------------------------------------------------------------
// Event → Action mapper
// ---------------------------------------------------------------------------

/** @internal – exported for unit-testing only */
export function eventToAction(event: WSEvent): Action | null {
    switch (event.type) {
        case "flow_stats_update": {
            const d = event.data as Record<string, unknown>;
            return {
                type: "FLOW_STATS",
                data: {
                    flowsPerSecond: (d.flows_per_second as number) ?? 0,
                    bytesPerSecond: (d.bytes_per_second as number) ?? 0,
                    activeExporters: (d.active_exporters as number) ?? 0,
                    updatedAt: event.timestamp || new Date().toISOString(),
                },
            };
        }
        case "anomaly.detected":
        case "anomaly_detected": {
            const d = event.data as Record<string, unknown>;
            return {
                type: "ANOMALY_DETECTED",
                count: (d.active_count as number) ?? 1,
            };
        }
        case "alert.new":
        case "new_alert": {
            const d = event.data as Record<string, unknown>;
            const msgStr = (d.message as string) || "";
            return {
                type: "ALERT",
                alert: {
                    id: (d.alert_id as string) ?? (d.id as string) ?? crypto.randomUUID(),
                    severity: (d.severity as LiveAlert["severity"]) ?? "info",
                    message: d.title ? `${d.title} - ${msgStr}` : msgStr,
                    source: (d.source as string) ?? "system",
                    entity: d.entity as string | undefined,
                    timestamp: event.timestamp || new Date().toISOString(),
                    acked: false,
                },
            };
        }
        case "zabbix.problem": {
            const d = event.data as Record<string, unknown>;
            // Convert numeric Zabbix severity if necessary
            let sev: LiveAlert["severity"] = "medium";
            const s = Number(d.severity);
            if (s >= 4) sev = "critical";
            else if (s === 3) sev = "high";
            else if (s === 2) sev = "medium";
            else if (s <= 1) sev = "info";

            return {
                type: "ALERT",
                alert: {
                    id: (d.problem_id as string) ?? crypto.randomUUID(),
                    severity: sev,
                    message: (d.trigger as string) ?? "Zabbix Problem",
                    source: "zabbix",
                    entity: (d.host as string) ?? "unknown",
                    timestamp: event.timestamp || new Date().toISOString(),
                    acked: false,
                },
            };
        }
        case "ztp.boot":
        case "device_boot": {
            const d = event.data as Record<string, unknown>;
            return {
                type: "ZTP_EVENT",
                host: (d.hostname as string) ?? "unknown",
                ip: (d.ip_address as string) ?? "",
                timestamp: event.timestamp || new Date().toISOString(),
            };
        }
        default:
            return null;
    }
}

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

const WS_ROOMS = ["dashboard", "alerts", "monitoring", "topology"] as const;

export function RealtimeProvider({ children }: { children: ReactNode }) {
    const [state, dispatch] = useReducer(reducer, initialState);

    const handleEvent = useCallback((event: WSEvent) => {
        dispatch({ type: "SET_LAST_EVENT", event });
        const action = eventToAction(event);
        if (action) dispatch(action);
    }, []);

    const { isConnected, sendMessage } = useWebSocket({
        rooms: [...WS_ROOMS],
        onEvent: handleEvent,
        autoConnect: true,
    });

    // Sync isConnected into reducer state
    useEffect(() => {
        dispatch({ type: isConnected ? "CONNECTED" : "DISCONNECTED" });
    }, [isConnected]);

    const ackAlert = useCallback((id: string) => {
        dispatch({ type: "ACK_ALERT", id });
    }, []);

    const value: RealtimeContextValue = {
        ...state,
        isConnected,
        sendMessage,
        ackAlert,
    };

    return (
        <RealtimeContext.Provider value={value}>
            {children}
        </RealtimeContext.Provider>
    );
}

// ---------------------------------------------------------------------------
// Hooks
// ---------------------------------------------------------------------------

/** Full realtime context */
export function useRealtime(): RealtimeContextValue {
    const ctx = useContext(RealtimeContext);
    if (!ctx) {
        throw new Error("useRealtime must be used inside <RealtimeProvider>");
    }
    return ctx;
}

/** Convenience: live dashboard flow metrics */
export function useRealtimeDashboard() {
    const { isConnected, flowStats, activeAnomalyCount } = useRealtime();
    return { isConnected, flowStats, activeAnomalyCount };
}

/** Convenience: live alert queue */
export function useRealtimeAlerts() {
    const { alerts, activeAnomalyCount, ackAlert } = useRealtime();
    const unacked = alerts.filter((a) => !a.acked);
    return { alerts, unacked, unackedCount: unacked.length, activeAnomalyCount, ackAlert };
}

/** Convenience: raw last event (for debugging / NOC wall board) */
export function useLastRealtimeEvent(): WSEvent | null {
    return useRealtime().lastEvent;
}
