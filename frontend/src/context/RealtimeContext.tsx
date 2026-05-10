/**
 * CNIAP v2 - Real-time Telemetry Context
 * 
 * Central hub for all WebSocket-driven events:
 * - Go Engine: Zabbix Problems, RADIUS session logs
 * - Rust Engine: Netflow Stats, ML Anomaly detections
 * - System: ZTP boots, Auth audits
 */

"use client";

import React, {
    createContext,
    useContext,
    useReducer,
    useCallback,
    useEffect,
    useMemo,
    type ReactNode,
} from "react";
import { useWebSocket, type WSEvent } from "@/hooks/useWebSocket";
import { useAuth } from "@/context/AuthContext";
import { apiFetch } from "@/lib/api-client";
import { ApiError } from "@/lib/api-client";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface FlowStatsLive {
    bandwidth: number;
    flowsPerSecond: number;
    activeUsers: number;
    activeExporters: number;
    timestamp: string;
}

export interface SessionEventLive {
    sessionId: string;
    username: string;
    action: "start" | "end" | "update";
    timestamp: string;
}

export interface AnomalyLive {
    id: string;
    type: string;
    severity: string;
    description: string;
    timestamp: string;
}

export interface ZtpEventLive {
    host: string;
    ip: string;
    timestamp: string;
}

export interface LiveAlert {
    id: string;
    severity: "critical" | "high" | "medium" | "warning" | "info" | "success";
    message: string;
    source: string;
    entity?: string;
    timestamp: string;
    acked: boolean;
}

export interface RealtimeState {
    isConnected: boolean;
    lastEvent: WSEvent | null;
    flowStats: FlowStatsLive;
    lastAnomalies: AnomalyLive[];
    alerts: LiveAlert[];
    ztpEvents: ZtpEventLive[];
    recentSessions: SessionEventLive[];
    activeAnomalyCount: number;
    pulse: {
        radius: boolean;
        alerts: boolean;
        flow: boolean;
    };
}

export type RealtimeAction =
    | { type: "ALERT"; alert: LiveAlert }
    | { type: "CONNECTED" }
    | { type: "DISCONNECTED" }
    | { type: "SET_LAST_EVENT"; event: WSEvent }
    | { type: "FLOW_STATS"; stats: FlowStatsLive }
    | { type: "ANOMALY_DETECTED"; count: number; anomaly?: AnomalyLive }
    | { type: "ZTP_EVENT"; event: ZtpEventLive }
    | { type: "SESSION_UPDATE"; event: SessionEventLive }
    | { type: "ACK_ALERT"; id: string }
    | { type: "CLEAR_PULSE"; category: keyof RealtimeState["pulse"] };

// ---------------------------------------------------------------------------
// Reducer
// ---------------------------------------------------------------------------

export const initialState: RealtimeState = {
    isConnected: false,
    alerts: [],
    flowStats: { bandwidth: 0, flowsPerSecond: 0, activeUsers: 0, activeExporters: 0, timestamp: new Date().toISOString() },
    lastAnomalies: [],
    ztpEvents: [],
    recentSessions: [],
    lastEvent: null,
    activeAnomalyCount: 0,
    pulse: {
        radius: false,
        alerts: false,
        flow: false,
    },
};

export function reducer(state: RealtimeState, action: RealtimeAction): RealtimeState {
    switch (action.type) {
        case "CONNECTED":
            return { ...state, isConnected: true };
        case "DISCONNECTED":
            return { ...state, isConnected: false };
        case "ALERT":
            return {
                ...state,
                alerts: [action.alert, ...state.alerts].slice(0, 50),
            };
        case "FLOW_STATS":
            return { ...state, flowStats: action.stats };
        case "ANOMALY_DETECTED":
            return {
                ...state,
                activeAnomalyCount: action.count,
                lastAnomalies: action.anomaly
                    ? [action.anomaly, ...state.lastAnomalies].slice(0, 20)
                    : state.lastAnomalies
            };
        case "ZTP_EVENT":
            return {
                ...state,
                ztpEvents: [action.event, ...state.ztpEvents].slice(0, 20),
            };
        case "SESSION_UPDATE":
            return {
                ...state,
                recentSessions: [action.event, ...state.recentSessions].slice(0, 30),
            };
        case "ACK_ALERT":
            return {
                ...state,
                alerts: state.alerts.map((a) => (a.id === action.id ? { ...a, acked: true } : a)),
            };
        case "SET_LAST_EVENT":
            return { ...state, lastEvent: action.event };
        case "CLEAR_PULSE":
            return {
                ...state,
                pulse: { ...state.pulse, [action.category]: false }
            };
        default:
            return state;
    }
}

// ---------------------------------------------------------------------------
// Action Handlers (Wrapped to include Pulse)
// ---------------------------------------------------------------------------

function wrapActionWithPulse(state: RealtimeState, action: RealtimeAction): RealtimeState {
    const nextState = reducer(state, action);
    
    // Auto-trigger pulse based on action type
    if (action.type === "ALERT") {
        return { ...nextState, pulse: { ...nextState.pulse, alerts: true } };
    } 
    if (action.type === "SESSION_UPDATE") {
        return { ...nextState, pulse: { ...nextState.pulse, radius: true } };
    } 
    if (action.type === "FLOW_STATS") {
        return { ...nextState, pulse: { ...nextState.pulse, flow: true } };
    }
    
    return nextState;
}

// ---------------------------------------------------------------------------
// Context & Mapper
// ---------------------------------------------------------------------------

interface RealtimeContextValue extends RealtimeState {
    sendMessage: (msg: Record<string, unknown>) => void;
    ackAlert: (id: string) => void;
    clearPulse: (category: keyof RealtimeState["pulse"]) => void;
}

const RealtimeContext = createContext<RealtimeContextValue | undefined>(undefined);

export function eventToAction(event: WSEvent): RealtimeAction | null {
    const d = event.data as Record<string, unknown>;

    switch (event.type) {
        case "zabbix.problem": {
            const rawSev = String(d.severity).toLowerCase();
            let sev: LiveAlert["severity"] = "medium";

            if (rawSev === "5" || rawSev === "critical" || rawSev === "disaster") sev = "critical";
            else if (rawSev === "4" || rawSev === "high") sev = "high";
            else if (rawSev === "3" || rawSev === "average" || rawSev === "medium") sev = "medium";
            else if (rawSev === "2" || rawSev === "warning") sev = "warning";
            else if (rawSev === "1" || rawSev === "info" || rawSev === "information") sev = "info";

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

        case "alert.new": {
            const rawSev = String(d.severity).toLowerCase();
            let sev: LiveAlert["severity"] = "medium";
            if (rawSev === "critical" || rawSev === "5") sev = "critical";
            else if (rawSev === "high" || rawSev === "4") sev = "high";
            else if (rawSev === "warning" || rawSev === "2") sev = "warning";
            else if (rawSev === "info" || rawSev === "1") sev = "info";

            return {
                type: "ALERT",
                alert: {
                    id: (d.alert_id as string) ?? crypto.randomUUID(),
                    severity: sev,
                    message: (d.message as string) ?? (d.title as string) ?? "System Alert",
                    source: (d.source as string) ?? "system",
                    entity: (d.entity as string) ?? (d.host as string) ?? "system",
                    timestamp: event.timestamp || new Date().toISOString(),
                    acked: false,
                },
            };
        }

        case "flow_stats_update": {
            return {
                type: "FLOW_STATS",
                stats: {
                    bandwidth: Number(d.bytes_per_second || 0),
                    flowsPerSecond: Number(d.flows_per_second || 0),
                    activeUsers: Number(d.active_users || 0),
                    activeExporters: Number(d.active_exporters || 0),
                    timestamp: event.timestamp || new Date().toISOString(),
                },
            };
        }

        case "session.start":
        case "session.end":
        case "session.update": {
            return {
                type: "SESSION_UPDATE",
                event: {
                    sessionId: (d.session_id as string) ?? "",
                    username: (d.username as string) ?? "anonymous",
                    action: (d.action as "start" | "end" | "update") ?? "update",
                    timestamp: event.timestamp || new Date().toISOString(),
                }
            };
        }

        case "ztp.boot":
        case "device_boot": {
            return {
                type: "ZTP_EVENT",
                event: {
                    host: (d.hostname as string) ?? "unknown",
                    ip: (d.ip_address as string) ?? "",
                    timestamp: event.timestamp || new Date().toISOString(),
                }
            };
        }

        case "anomaly.detected":
        case "anomaly_detected": {
            return {
                type: "ANOMALY_DETECTED",
                count: Number(d.active_count || 1),
                anomaly: d.id ? {
                    id: String(d.id),
                    type: String(d.type || "unknown"),
                    severity: String(d.severity || "warning"),
                    description: String(d.message || d.description || "Anomalous traffic pattern detected"),
                    timestamp: event.timestamp || new Date().toISOString(),
                } : undefined
            };
        }

        case "auth.failed":
        case "radius.reject": {
            return {
                type: "ALERT",
                alert: {
                    id: crypto.randomUUID(),
                    severity: "critical",
                    message: `FAILED LOGIN: ${d.username || "unknown"}`,
                    source: "radius",
                    entity: (d.nas_ip || d.nas_ip_address || "nas") as string,
                    timestamp: event.timestamp || new Date().toISOString(),
                    acked: false,
                }
            };
        }

        default:
            return null;
    }
}

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

export function RealtimeProvider({ children }: { children: ReactNode }) {
    const [state, dispatch] = useReducer(wrapActionWithPulse, initialState);

    const { isConnected, sendMessage } = useWebSocket({
        rooms: ["dashboard", "monitoring", "alerts", "radius"],
        onEvent: (event: WSEvent) => {
            const action = eventToAction(event);
            if (action) dispatch(action);
            dispatch({ type: "SET_LAST_EVENT", event });
        },
    });

    useEffect(() => {
        dispatch({ type: isConnected ? "CONNECTED" : "DISCONNECTED" });
    }, [isConnected]);

    const { isAuthenticated } = useAuth();

    useEffect(() => {
        if (!isAuthenticated) return;
        
        const fetchInitial = async () => {
            try {
                interface RawAlert {
                    id: number;
                    external_id?: string;
                    severity: string;
                    title: string;
                    description?: string;
                    source: string;
                    host?: string;
                    triggered_at: string;
                }
                const alerts = await apiFetch<RawAlert[]>("/monitoring/alerts?limit=10&status=active");
                if (Array.isArray(alerts)) {
                    alerts.forEach((a) => {
                        const action = eventToAction({
                            type: "alert.new",
                            data: {
                                alert_id: a.external_id || String(a.id),
                                severity: a.severity,
                                title: a.title,
                                message: a.description || "",
                                source: a.source,
                                entity: a.host,
                            },
                            timestamp: a.triggered_at,
                        });
                        if (action) dispatch(action);
                    });
                }
            } catch (err) {
                if (err instanceof ApiError) {
                    // Skip alerts fetch on any API error (404, 400, 500, etc)
                    console.debug("RealtimeProvider: Monitoring alerts unavailable (status:", err.status, ")");
                    return;
                }
                console.warn("RealtimeProvider: Failed initial fetch", err);
            }
        };
        fetchInitial();
    }, [isAuthenticated]);

    const ackAlert = useCallback((id: string) => {
        dispatch({ type: "ACK_ALERT", id });
    }, []);

    const clearPulse = useCallback((category: keyof RealtimeState["pulse"]) => {
        dispatch({ type: "CLEAR_PULSE", category });
    }, []);

    const value = useMemo(() => ({
        ...state,
        isConnected,
        sendMessage,
        ackAlert,
        clearPulse,
    }), [state, isConnected, sendMessage, ackAlert, clearPulse]);

    return (
        <RealtimeContext.Provider value={value}>
            {children}
        </RealtimeContext.Provider>
    );
}

// ---------------------------------------------------------------------------
// Hooks
// ---------------------------------------------------------------------------

export function useRealtime() {
    const ctx = useContext(RealtimeContext);
    if (!ctx) throw new Error("useRealtime must be used within RealtimeProvider");
    return ctx;
}

export function useRealtimeAlerts() {
    const { alerts, ackAlert } = useRealtime();
    const unacked = useMemo(() => alerts.filter(a => !a.acked), [alerts]);
    return { alerts, unacked, unackedCount: unacked.length, ackAlert };
}

export function useRealtimeDashboard() {
    const { flowStats, lastAnomalies, isConnected, activeAnomalyCount } = useRealtime();
    return { flowStats, lastAnomalies, isConnected, activeAnomalyCount };
}
