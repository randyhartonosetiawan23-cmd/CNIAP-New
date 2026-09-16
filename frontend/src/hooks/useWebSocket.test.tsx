/**
 * Unit tests for useWebSocket hook
 */

// ============================================================
// 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Add regression coverage for the standard REST envelope used by the WebSocket ticket endpoint.
// REASON      : The live FastAPI endpoint returns { data: { ticket } }, while the hook previously read only a root-level ticket.
// RISK        : A valid authenticated user would never establish a WebSocket connection and would silently retry.
// MITIGATION  : Normalize the response at the client boundary and retain the existing one-time ticket flow.
// TESTING     : Test must fail before the client fix and pass afterward; live ticket and WebSocket handshake remain required.
// APPROVAL    : Pending repository review.
// REF         : CNIAP-0155
// ============================================================

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { useWebSocket } from "@/hooks/useWebSocket";

// ─── WebSocket mock ──────────────────────────────────────────────────────────

type WSHandler = (ev: MessageEvent | CloseEvent | Event) => void;

class MockWebSocket {
    static OPEN = 1;
    static CLOSING = 2;
    static CLOSED = 3;

    readyState: number;
    onopen: WSHandler | null = null;
    onmessage: WSHandler | null = null;
    onclose: WSHandler | null = null;
    onerror: WSHandler | null = null;

    static instances: MockWebSocket[] = [];

    constructor(public url: string) {
        this.readyState = MockWebSocket.OPEN;
        MockWebSocket.instances.push(this);
    }

    send = vi.fn();
    close = vi.fn().mockImplementation((_code?: number, _reason?: string) => {
        this.readyState = MockWebSocket.CLOSED;
        this.onclose?.({ code: _code ?? 1000, reason: _reason ?? "" } as CloseEvent);
    });

    simulateMessage(data: unknown) {
        this.onmessage?.({ data: JSON.stringify(data) } as MessageEvent);
    }

    simulateOpen() {
        this.onopen?.({} as Event);
    }

    simulateClose(code = 1000) {
        this.readyState = MockWebSocket.CLOSED;
        this.onclose?.({ code, reason: "" } as CloseEvent);
    }

    static getLatest(): MockWebSocket {
        return MockWebSocket.instances[MockWebSocket.instances.length - 1];
    }

    static count(): number {
        return MockWebSocket.instances.length;
    }

    static reset() {
        MockWebSocket.instances = [];
    }
}

vi.stubGlobal("WebSocket", MockWebSocket);

// ─── Helper ──────────────────────────────────────────────────────────────────

async function flushEffects() {
    await act(async () => {
        // Real macrotask tick lets React's effect scheduler fire useEffect callbacks
        await new Promise<void>((r) => { setTimeout(r, 10); });
    });
}

// ─── Tests ───────────────────────────────────────────────────────────────────

describe("useWebSocket", () => {
    beforeEach(() => {
        MockWebSocket.reset();
        vi.stubGlobal("WebSocket", MockWebSocket);
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
            ok: true,
            json: async () => ({ ticket: "mock-ticket-xyz" })
        }));
        localStorage.setItem("campus_nms_token", "fake-token");
    });

    afterEach(() => {
        vi.restoreAllMocks();
        localStorage.clear();
    });

    it("creates a WebSocket on mount when autoConnect=true", async () => {
        renderHook(() => useWebSocket({ autoConnect: true, rooms: [] }));
        await flushEffects();
        expect(MockWebSocket.count()).toBe(1);
    });

    it("does NOT create a WebSocket when autoConnect=false", async () => {
        renderHook(() => useWebSocket({ autoConnect: false }));
        await flushEffects();
        expect(MockWebSocket.count()).toBe(0);
    });

    it("creates a WebSocket when the ticket is returned in the standard data envelope", async () => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
            ok: true,
            json: async () => ({
                status: "success",
                data: { ticket: "enveloped-ticket-xyz" },
            }),
        }));

        renderHook(() => useWebSocket({ autoConnect: true, rooms: [] }));

        await waitFor(() => expect(MockWebSocket.count()).toBe(1));
        expect(MockWebSocket.getLatest().url).toContain("ticket=enveloped-ticket-xyz");
    });

    it("aborts a ticket request that exceeds the connection timeout", async () => {
        vi.useFakeTimers();
        const abortHandler = vi.fn();
        vi.stubGlobal("fetch", vi.fn().mockImplementation((_url: string, init?: RequestInit) => (
            new Promise<never>((_, reject) => {
                init?.signal?.addEventListener("abort", () => {
                    abortHandler();
                    reject(new DOMException("The operation was aborted.", "AbortError"));
                }, { once: true });
            })
        )));

        try {
            renderHook(() => useWebSocket({ autoConnect: true, rooms: [], maxRetries: 0 }));
            await act(async () => {
                await vi.advanceTimersByTimeAsync(10_000);
            });

            expect(abortHandler).toHaveBeenCalledOnce();
            expect(MockWebSocket.count()).toBe(0);
        } finally {
            vi.useRealTimers();
        }
    });

    it("reports isConnected=true after open event fires", async () => {
        const { result } = renderHook(() =>
            useWebSocket({ autoConnect: true, rooms: ["dashboard"] }),
        );
        await flushEffects();
        act(() => { MockWebSocket.getLatest().simulateOpen(); });
        await waitFor(() => expect(result.current.isConnected).toBe(true));
    });

    it("delivers events via lastEvent and onEvent callback", async () => {
        const onEvent = vi.fn();
        const { result } = renderHook(() =>
            useWebSocket({ autoConnect: true, onEvent }),
        );
        await flushEffects();
        act(() => { MockWebSocket.getLatest().simulateOpen(); });
        await waitFor(() => expect(result.current.isConnected).toBe(true));

        const testEvent = {
            type: "alert_created",
            room: "alerts",
            data: { severity: "critical" },
            timestamp: new Date().toISOString(),
        };
        act(() => { MockWebSocket.getLatest().simulateMessage(testEvent); });

        await waitFor(() => expect(result.current.lastEvent).toMatchObject({ type: "alert_created" }));
        expect(onEvent).toHaveBeenCalledWith(testEvent);
    });

    it("silently ignores pong / connection_established frames", async () => {
        const onEvent = vi.fn();
        renderHook(() => useWebSocket({ autoConnect: true, onEvent }));
        await flushEffects();
        act(() => {
            MockWebSocket.getLatest().simulateOpen();
            MockWebSocket.getLatest().simulateMessage({ type: "pong" });
            MockWebSocket.getLatest().simulateMessage({ type: "connection_established" });
        });
        // Give React a chance to process any state updates
        await waitFor(() => expect(onEvent).not.toHaveBeenCalled());
    });

    it("sendMessage writes JSON to the socket", async () => {
        const { result } = renderHook(() => useWebSocket({ autoConnect: true }));
        await flushEffects();
        act(() => { MockWebSocket.getLatest().simulateOpen(); });
        await waitFor(() => expect(result.current.isConnected).toBe(true));

        act(() => {
            result.current.sendMessage({ type: "subscribe", room: "alerts" });
        });

        expect(MockWebSocket.getLatest().send).toHaveBeenCalledWith(
            JSON.stringify({ type: "subscribe", room: "alerts" }),
        );
    });
});
