/**
 * Unit tests for api-client.ts — token management and JWT utilities
 */

import { describe, it, expect, beforeEach } from "vitest";
import {
    getToken,
    setToken,
    removeToken,
    parseJwtPayload,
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
