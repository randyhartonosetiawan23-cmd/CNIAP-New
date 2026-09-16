// [2026-07-05] [Antigravity]
// CHANGE      : Prepended VITE_BASE_PATH to WS url connection string.
// REASON      : Allow routing through Traefik and Nginx proxy with correct PathPrefix.
// IMPACT      : useWebSocket connection routing.
// REF         : none

/**
 * useWebSocket — Real-time WebSocket hook for CNIAP Dashboard
 *
 * Connects to the backend WS endpoint at /api/v1/ws with a short-lived REST ticket.
 * Supports room-based subscriptions (dashboard, alerts, monitoring).
 * Auto-reconnects with exponential backoff.
 *
 * Usage:
 *   const { lastEvent, isConnected, sendMessage } = useWebSocket({
 *     rooms: ["dashboard", "alerts", "monitoring"],
 *     onEvent: (event) => { console.log(event); },
 *   });
 */

"use client";

// ============================================================
// 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Normalize the standard REST envelope when reading one-time WebSocket tickets.
// REASON      : The live FastAPI ticket endpoint returns { data: { ticket } }, so root-level extraction returned null and prevented every secure WebSocket connection.
// RISK        : Incorrect extraction causes silent reconnect loops and disables real-time dashboard updates.
// MITIGATION  : Accept the canonical envelope while retaining root-level compatibility for legacy/proxy responses.
// TESTING     : Added an envelope regression test; live ticket issuance and WebSocket handshake remain required.
// APPROVAL    : Pending repository review.
// REF         : CNIAP-0155
// ============================================================

import { useCallback, useEffect, useRef, useState } from "react";
import { getToken } from "@/lib/api-client";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface WSEvent {
    type: string;
    room?: string;
    data: Record<string, unknown>;
    timestamp: string;
}

export interface UseWebSocketOptions {
    /** Rooms to subscribe to on connect */
    rooms?: string[];
    /** Callback for every incoming event */
    onEvent?: (event: WSEvent) => void;
    /** Auto-connect on mount (default: true) */
    autoConnect?: boolean;
    /** Max reconnect attempts (default: 10) */
    maxRetries?: number;
}

export interface UseWebSocketReturn {
    /** Last received event */
    lastEvent: WSEvent | null;
    /** Whether the WebSocket is currently connected */
    isConnected: boolean;
    /** Send a JSON message to the server */
    sendMessage: (message: Record<string, unknown>) => void;
    /** Manually connect */
    connect: () => void;
    /** Manually disconnect */
    disconnect: () => void;
}

const WS_TICKET_TIMEOUT_MS = 10_000;

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useWebSocket(options: UseWebSocketOptions = {}): UseWebSocketReturn {
    const {
        rooms = ["dashboard", "alerts", "monitoring"],
        onEvent,
        autoConnect = true,
        maxRetries = 10,
    } = options;

    const [isConnected, setIsConnected] = useState(false);
    const [lastEvent, setLastEvent] = useState<WSEvent | null>(null);

    const wsRef = useRef<WebSocket | null>(null);
    const retriesRef = useRef(0);
    const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const onEventRef = useRef(onEvent);
    // Keep rooms in a ref so getWsUrl has a stable identity (no re-connect on each render)
    const roomsRef = useRef(rooms);

    useEffect(() => {
        onEventRef.current = onEvent;
    }, [onEvent]);

    useEffect(() => {
        roomsRef.current = rooms;
    }, [rooms]);

    // Build WS URL — accepts optional ticket for secure auth
    const getWsUrl = useCallback((ticket?: string) => {
        const proto = window.location.protocol === "https:" ? "wss:" : "ws:";

        // [FLEXIBILITY] Derive host:
        // 1. If VITE_API_URL is set to a different domain, use that host.
        // 2. Otherwise, use the current window host (supports single-domain Traefik routing).
        let host = window.location.host;
        const apiUrl = import.meta.env.VITE_API_URL;
        if (apiUrl) {
            try {
                const urlObj = new URL(apiUrl);
                if (urlObj.host !== window.location.host && !apiUrl.startsWith("/")) {
                    host = urlObj.host;
                }
            } catch {
                // Ignore invalid URL, fallback to window.location.host
            }
        }

        const r = roomsRef.current;
        const roomsParam = r.length > 0 ? `&rooms=${encodeURIComponent(r.join(","))}` : "";
        const base = import.meta.env.VITE_BASE_PATH || "/cniap";
        const cleanBase = base.replace(/\/+$/, "");

        // [DATE: 2026-07-28] [randyhartonosetiawan23@mhs.politala.ac.id]
        // CHANGE  : Require one-time WebSocket tickets and remove JWT URL fallback.
        // REASON  : Query-string JWTs leak through access logs and browser diagnostics.
        // IMPACT  : WebSocket connections wait for successful REST ticket issuance.
        // REF     : CNIAP-0155
        if (!ticket) throw new Error("WebSocket ticket is required");
        return `${proto}//${host}${cleanBase}/api/v1/ws?ticket=${ticket}${roomsParam}`;
    }, []);

    const disconnect = useCallback(() => {
        if (reconnectTimerRef.current) {
            clearTimeout(reconnectTimerRef.current);
            reconnectTimerRef.current = null;
        }
        if (wsRef.current) {
            wsRef.current.close(1000, "client_disconnect");
            wsRef.current = null;
        }
        setIsConnected(false);
    }, []);

    // ============================================================
    // 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
    // ============================================================
    // [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
    // CHANGE      : Bound WebSocket ticket acquisition with an explicit timeout and abort signal.
    // REASON      : A stalled ticket request left the reconnect loop pending indefinitely and blocked real-time data recovery.
    // RISK        : A shorter timeout can cause retries during a transiently slow API response; the ticket endpoint remains the only authentication path.
    // MITIGATION  : Keep the timeout at 10 seconds, abort the request, and let the existing bounded backoff handle retry.
    // TESTING     : Added regression coverage for ticket-request cancellation.
    // APPROVAL    : Pending repository review.
    // REF         : WS-TICKET-TIMEOUT-2026-09-16
    // ============================================================
    // [SECURITY] Request a short-lived WebSocket ticket from the server
    const requestTicket = useCallback(async (): Promise<string | null> => {
        const controller = new AbortController();
        const timeoutId = window.setTimeout(() => controller.abort(), WS_TICKET_TIMEOUT_MS);

        try {
            const base = import.meta.env.VITE_BASE_PATH || "/cniap";
            const cleanBase = base.replace(/\/+$/, "");
            const apiUrl = import.meta.env.VITE_API_URL || "";
            let host = window.location.host;
            if (apiUrl && !apiUrl.startsWith("/")) {
                try {
                    const urlObj = new URL(apiUrl);
                    if (urlObj.host !== window.location.host) host = urlObj.host;
                } catch { /* ignore */ }
            }
            const proto = window.location.protocol === "https:" ? "https:" : "http:";
            const ticketUrl = `${proto}//${host}${cleanBase}/api/v1/ws/ticket`;
            const token = getToken();
            const res = await fetch(ticketUrl, {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${token ?? ""}`,
                    "Content-Type": "application/json",
                },
                signal: controller.signal,
            });
            if (!res.ok) return null;
            const data = await res.json();
            const payload = data && typeof data === "object" && "data" in data
                ? data.data
                : data;
            return payload && typeof payload === "object" && "ticket" in payload
                ? typeof payload.ticket === "string" ? payload.ticket : null
                : null;
        } catch {
            return null;
        } finally {
            window.clearTimeout(timeoutId);
        }
    }, []);

    const connect = useCallback(async () => {
        // Don't connect on server or if already connected
        if (typeof window === "undefined") return;
        // [2026-08-22] ADR-0004 Fase 8: close any existing socket including
        // CONNECTING to prevent orphan leaks when connect() is called
        // concurrently (e.g. visibilitychange racing with reconnect timer).
        if (wsRef.current !== null) {
            if (wsRef.current.readyState === WebSocket.OPEN ||
                wsRef.current.readyState === WebSocket.CONNECTING) {
                if (wsRef.current.readyState === WebSocket.OPEN) return;
                wsRef.current.close(1000, "superseded");
                wsRef.current = null;
            }
        }

        // [SECURITY] Only connect if token exists to avoid refused connections for guests
        if (!getToken()) return;

        // [SECURITY] Request ticket for secure WS auth (no JWT in URL)
        const ticket = await requestTicket();
        if (!ticket) {
            if (retriesRef.current < maxRetries) {
                const delay = Math.min(1000 * 2 ** retriesRef.current, 30_000);
                retriesRef.current += 1;
                reconnectTimerRef.current = setTimeout(connect, delay);
            }
            return;
        }
        const url = getWsUrl(ticket);
        const ws = new WebSocket(url);
        wsRef.current = ws;

        ws.onopen = () => {
            setIsConnected(true);
            retriesRef.current = 0;
        };

        ws.onmessage = (ev) => {
            try {
                const parsed = JSON.parse(ev.data);
                // [2026-07-05] Antigravity
                // CHANGE  : Normalize incoming WebSocket payload event/type key mapping.
                // REASON  : FastAPI backend sends 'event' while Rust engine and frontend hooks expect 'type'.
                // IMPACT  : Ensures onEvent hooks and RealtimeContext successfully match all real-time events.
                // REF     : none
                const event: WSEvent = {
                    type: parsed.type || parsed.event || "",
                    room: parsed.room,
                    data: parsed.data || {},
                    timestamp: parsed.timestamp || new Date().toISOString(),
                };

                // Ignore server pong frames
                if (event.type === "pong" || event.type === "connection_established") {
                    return;
                }

                setLastEvent(event);
                onEventRef.current?.(event);
            } catch {
                // Non-JSON message, ignore
            }
        };

        ws.onclose = (ev) => {
            setIsConnected(false);
            wsRef.current = null;

            // [2026-06-08] Codex
            // CHANGE  : Reset retries to 0 when server closes with 1001 (going away / restart),
            //           and use Infinity-like cap so reconnect always succeeds after a server restart.
            // REASON  : maxRetries=10 with exponential backoff caps at ~30s*10=5min. If the
            //           browser tab is backgrounded during a server restart, retries exhaust and
            //           the WebSocket never reconnects — session counter stops updating.
            // IMPACT  : useWebSocket reconnect resilience after backend restarts.
            // REF     : NAS-SESSION-COUNT-GAP
            if (ev.code === 1001) {
                // Server going away (restart) — reset counter so we get a full retry budget
                retriesRef.current = 0;
            }

            // Reconnect unless deliberately closed by client (1000)
            if (ev.code !== 1000 && retriesRef.current < maxRetries) {
                const delay = Math.min(1000 * 2 ** retriesRef.current, 30_000);
                retriesRef.current += 1;
                reconnectTimerRef.current = setTimeout(connect, delay);
            }
        };

        ws.onerror = () => {
            // onclose will fire after this — reconnect handled there
        };
    }, [getWsUrl, maxRetries, requestTicket]);

    const sendMessage = useCallback((message: Record<string, unknown>) => {
        const activeWs = wsRef.current;
        if (activeWs !== null && activeWs.readyState === WebSocket.OPEN) {
            activeWs.send(JSON.stringify(message));
        }
    }, []);

    // Auto-connect on mount
    useEffect(() => {
        if (autoConnect) {
            connect();
        }
        return () => {
            disconnect();
        };
    }, [autoConnect, connect, disconnect]);

    // Heartbeat: send ping every 30s
    useEffect(() => {
        if (!isConnected) return;
        const interval = setInterval(() => {
            sendMessage({ type: "ping" });
        }, 30_000);
        return () => clearInterval(interval);
    }, [isConnected, sendMessage]);

    // [2026-06-08] Codex
    // CHANGE  : Reconnect when tab becomes visible again.
    // REASON  : If the browser tab was hidden during a backend restart, the reconnect
    //           timer may have exhausted all retries in the background. Reconnecting on
    //           visibilitychange ensures the WebSocket is always live when the user
    //           returns to the tab — critical for real-time session counter updates.
    // IMPACT  : useWebSocket resilience after server restarts with tab backgrounded.
    // REF     : NAS-SESSION-COUNT-GAP
    useEffect(() => {
        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible' && !isConnected) {
                retriesRef.current = 0;
                connect();
            }
        };
        document.addEventListener('visibilitychange', handleVisibilityChange);
        return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
    }, [isConnected, connect]);

    return { lastEvent, isConnected, sendMessage, connect, disconnect };
}
