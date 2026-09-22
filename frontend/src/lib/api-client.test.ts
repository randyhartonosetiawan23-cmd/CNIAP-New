/**
 * Unit tests for api-client.ts
 * Covers: token management, JWT utilities, ApiError class, apiFetch happy path,
 * error paths (4xx, 408 timeout, network), and data-envelope unwrapping.
 */

import { describe, it, expect, beforeEach, vi } from "vitest";
import {
    getToken,
    setToken,
    removeToken,
    parseJwtPayload,
    isTokenExpired,
    apiFetch,
    ApiError,
} from "@/lib/api-client";

// ─── localStorage mock (already provided by jsdom) ──────────────────────────

describe("getToken", () => {
    beforeEach(() => localStorage.clear());

    it("returns null when no token is stored", () => {
        expect(getToken()).toBeNull();
    });

    it("returns the stored token string", () => {
        localStorage.setItem("campus_nms_token", "abc123");
        expect(getToken()).toBe("abc123");
    });
});

describe("setToken / removeToken", () => {
    beforeEach(() => localStorage.clear());

    it("stores token and can retrieve it", () => {
        setToken("my-token");
        expect(localStorage.getItem("campus_nms_token")).toBe("my-token");
    });

    it("removeToken clears the stored token", () => {
        setToken("to-delete");
        removeToken();
        expect(localStorage.getItem("campus_nms_token")).toBeNull();
    });
});

describe("parseJwtPayload", () => {
    // A real HS256 JWT with payload { sub: "user1", exp: 9999999999 }
    const validJwt = [
        "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9",
        "eyJzdWIiOiJ1c2VyMSIsImV4cCI6OTk5OTk5OTk5OX0",
        "SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c",
    ].join(".");

    it("parses sub and exp from a valid JWT", () => {
        const payload = parseJwtPayload(validJwt);
        expect(payload).not.toBeNull();
        expect(payload?.sub).toBe("user1");
        expect(payload?.exp).toBe(9999999999);
    });

    it("returns null for a malformed token", () => {
        expect(parseJwtPayload("not.a.jwt.at.all.extra")).toBeNull();
        expect(parseJwtPayload("onlyone")).toBeNull();
    });

    it("returns null for empty string", () => {
        expect(parseJwtPayload("")).toBeNull();
    });
});

// ─── isTokenExpired ─────────────────────────────────────────────────────────

describe("isTokenExpired", () => {
    it("returns true for an expired token", () => {
        // exp in the past
        const pastPayload = { sub: "u", exp: Math.floor(Date.now() / 1000) - 100 };
        const jwt = `eyJhbGciOiJIUzI1NiJ9.${btoa(JSON.stringify(pastPayload))}.sig`;
        expect(isTokenExpired(jwt)).toBe(true);
    });

    it("returns false for a future token", () => {
        const futurePayload = { sub: "u", exp: Math.floor(Date.now() / 1000) + 3600 };
        const jwt = `eyJhbGciOiJIUzI1NiJ9.${btoa(JSON.stringify(futurePayload))}.sig`;
        expect(isTokenExpired(jwt)).toBe(false);
    });

    it("returns true for a malformed token", () => {
        expect(isTokenExpired("bad.token")).toBe(true);
    });
});

// ─── ApiError class ─────────────────────────────────────────────────────────

describe("ApiError", () => {
    it("stores status, detail, and optional requestId", () => {
        const err = new ApiError(422, "Validation failed", "req-abc");
        expect(err.status).toBe(422);
        expect(err.detail).toBe("Validation failed");
        expect(err.requestId).toBe("req-abc");
        expect(err.name).toBe("ApiError");
        expect(err.message).toBe("Validation failed");
        expect(err instanceof Error).toBe(true);
    });

    it("works without a requestId", () => {
        const err = new ApiError(500, "Internal Server Error");
        expect(err.requestId).toBeUndefined();
    });
});

// ─── apiFetch ───────────────────────────────────────────────────────────────

describe("apiFetch", () => {
    beforeEach(() => {
        localStorage.clear();
        vi.restoreAllMocks();
    });

    it("returns unwrapped data when the backend uses a data envelope", async () => {
        global.fetch = vi.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({ data: { id: 1, name: "Test" } }),
        } as Response);

        const result = await apiFetch<{ id: number; name: string }>("/test");
        expect(result).toEqual({ id: 1, name: "Test" });
    });

    // [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
    // CHANGE  : Cover pagination metadata inside the standard API data envelope.
    // REASON  : Session history and authentication totals became undefined after the
    //           client returned data before flattening the nested pagination metadata.
    // IMPACT  : Shared API response normalization and paginated frontend consumers.
    // REF     : RADIUS-SESSION-PAGINATION-2026-09-19
    it("preserves pagination totals after unwrapping the standard response envelope", async () => {
        global.fetch = vi.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({
                status: "success",
                data: {
                    items: [],
                    meta: { total: 37, limit: 50, offset: 0 },
                },
            }),
        } as Response);

        const result = await apiFetch<{ items: unknown[]; total: number }>("/radius/accounting");

        expect(result).toEqual({
            items: [],
            meta: { total: 37, limit: 50, offset: 0 },
            total: 37,
        });
    });

    it("returns raw response when no data envelope is present", async () => {
        global.fetch = vi.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => [{ id: 1 }, { id: 2 }],
        } as Response);

        const result = await apiFetch<{ id: number }[]>("/list");
        expect(result).toEqual([{ id: 1 }, { id: 2 }]);
    });

    it("returns empty object for 204 No Content", async () => {
        global.fetch = vi.fn().mockResolvedValue({
            ok: true,
            status: 204,
        } as Response);

        const result = await apiFetch("/delete");
        expect(result).toEqual({});
    });

    it("throws ApiError with status and detail on 400 response", async () => {
        global.fetch = vi.fn().mockResolvedValue({
            ok: false,
            status: 400,
            json: async () => ({ detail: "Bad request body" }),
        } as Response);

        await expect(apiFetch("/bad")).rejects.toMatchObject({
            name: "ApiError",
            status: 400,
            detail: "Bad request body",
        });
    });

    it("throws ApiError with requestId when meta.request_id is present in error", async () => {
        global.fetch = vi.fn().mockResolvedValue({
            ok: false,
            status: 422,
            json: async () => ({
                detail: "Unprocessable",
                meta: { request_id: "req-xyz" },
            }),
        } as Response);

        await expect(apiFetch("/form")).rejects.toMatchObject({
            status: 422,
            requestId: "req-xyz",
        });
    });

    it("throws ApiError(0) on network failure", async () => {
        global.fetch = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));

        await expect(apiFetch("/offline")).rejects.toMatchObject({
            status: 0,
            detail: "Network error. Please check your connection.",
        });
    });

    // [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
    // CHANGE  : Cover caller-driven cancellation independently from the API timeout.
    // REASON  : apiFetch replaced the caller signal, so superseded NAS requests continued and overwrote newer state.
    // IMPACT  : Shared API cancellation semantics and NAS inventory race safety.
    // REF     : NAS-FRONTEND-STABILITY-AUDIT-2026-08-22
    it("propagates caller cancellation to the active fetch without reporting a timeout", async () => {
        const caller = new AbortController();
        let receivedSignal: AbortSignal | null | undefined;
        global.fetch = vi.fn().mockImplementation((_url, opts: RequestInit) => {
            receivedSignal = opts.signal;
            return new Promise((_resolve, reject) => {
                const rejectAbort = () => reject(new DOMException("Aborted", "AbortError"));
                if (opts.signal?.aborted) rejectAbort();
                else opts.signal?.addEventListener("abort", rejectAbort, { once: true });
            });
        });

        const rejection = apiFetch("/cancelled", { signal: caller.signal }).catch((error: unknown) => error);
        await Promise.resolve();
        caller.abort();

        expect(receivedSignal?.aborted).toBe(true);
        await expect(rejection).resolves.toMatchObject({ name: "AbortError" });
    });

    it("throws ApiError(408) when the request times out", async () => {
        global.fetch = vi.fn().mockImplementation((_url, opts: RequestInit) => {
            return new Promise((_resolve, reject) => {
                // simulate abort being fired immediately
                opts.signal?.addEventListener("abort", () => {
                    reject(new DOMException("Aborted", "AbortError"));
                });
            });
        });

        await expect(apiFetch("/slow", {}, 0)).rejects.toMatchObject({
            status: 408,
            detail: "Request timed out.",
        });
    });

    it("does not redirect on 401 when already on login page", async () => {
        Object.defineProperty(window, "location", {
            value: { href: "", pathname: "/cniap/login" },
            writable: true,
        });

        global.fetch = vi.fn().mockResolvedValue({
            ok: false,
            status: 401,
            json: async () => ({ detail: "Unauthorized" }),
        } as Response);

        await expect(apiFetch("/protected")).rejects.toMatchObject({ status: 401 });
        // href should NOT have been changed to /cniap/login?unauthorized=true
        expect(window.location.href).not.toContain("unauthorized");
    });
});
