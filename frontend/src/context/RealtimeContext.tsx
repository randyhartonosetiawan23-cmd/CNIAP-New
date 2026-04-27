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
import { apiFetch } from "@/lib/api-client";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface FlowStatsLive {
    bandwidth: number;
    activeUsers: number;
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
}

export type RealtimeAction =
    | { type: "ALERT"; alert: LiveAlert }
    | { type: "CONNECTED" }
    | { type: "DISCONNECTED" }
    | { type: "SET_LAST_EVENT"; event: WSEvent }
    | { type: "FLOW_STATS"; stats: FlowStatsLive }
    | { type: "ANOMALY_DETECTED"; anomaly: AnomalyLive }
    | { type: "ZTP_EVENT"; event: ZtpEventLive }
    | { type: "SESSION_UPDATE"; event: SessionEventLive }
    | { type: "ACK_ALERT"; id: string };

// ---------------------------------------------------------------------------
// Reducer
// ---------------------------------------------------------------------------

export const initialState: RealtimeState = {
    isConnected: false,
    alerts: [],
    flowStats: { bandwidth: 0, activeUsers: 0, timestamp: new Date().toISOString() },
    lastAnomalies: [],
    ztpEvents: [],
    recentSessions: [],
    lastEvent: null,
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
                lastAnomalies: [action.anomaly, ...state.lastAnomalies].slice(0, 10),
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
        default:
            return state;
    }
}

// ---------------------------------------------------------------------------
// Context & Mapper
// ---------------------------------------------------------------------------

interface RealtimeContextValue extends RealtimeState {
    sendMessage: (msg: Record<string, unknown>) => void;
    ackAlert: (id: string) => void;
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
                    activeUsers: Number(d.active_users || 0),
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

        default:
            return null;
    }
}

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

export function RealtimeProvider({ children }: { children: ReactNode }) {
    const [state, dispatch] = useReducer(reducer, initialState);

    const { isConnected, sendMessage } = useWebSocket({
        url: "/realtime",
        rooms: ["dashboard", "monitoring", "alerts"],
        onMessage: (event: WSEvent) => {
            const action = eventToAction(event);
            if (action) dispatch(action);
            dispatch({ type: "SET_LAST_EVENT", event });
        },
    });

    useEffect(() => {
        dispatch({ type: isConnected ? "CONNECTED" : "DISCONNECTED" });
    }, [isConnected]);

    useEffect(() => {
        const fetchInitial = async () => {
            try {
                const alerts = await apiFetch<any[]>("/observability/alerts?limit=10&status=active");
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
            } catch (err) {
                console.warn("RealtimeProvider: Failed initial fetch", err);
            }
        };
        fetchInitial();
    }, []);

    const ackAlert = useCallback((id: string) => {
        dispatch({ type: "ACK_ALERT", id });
    }, []);

    const value = useMemo(() => ({
        ...state,
        isConnected,
        sendMessage,
        ackAlert,
    }), [state, isConnected, sendMessage, ackAlert]);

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
    const { flowStats, lastAnomalies, isConnected } = useRealtime();
    return { flowStats, lastAnomalies, isConnected };
}
