/**
 * Unit tests for src/utils/format.ts
 * Covers formatBytes, formatBandwidth, formatDuration
 */

import { describe, it, expect } from "vitest";
import { formatBytes, formatBandwidth, formatDuration } from "./format";

// ---------------------------------------------------------------------------
// formatBytes
// ---------------------------------------------------------------------------

describe("formatBytes", () => {
    it("returns '0 B' for zero", () => {
        expect(formatBytes(0)).toBe("0 B");
    });

    it("formats bytes", () => {
        expect(formatBytes(512)).toBe("512 B");
    });

    it("formats kilobytes", () => {
        expect(formatBytes(1024)).toBe("1 KB");
    });

    it("formats megabytes", () => {
        expect(formatBytes(1024 * 1024)).toBe("1 MB");
    });

    it("formats gigabytes", () => {
        expect(formatBytes(1024 ** 3)).toBe("1 GB");
    });

    it("formats terabytes", () => {
        expect(formatBytes(1024 ** 4)).toBe("1 TB");
    });

    it("formats fractional KB with two decimals", () => {
        // 1536 bytes = 1.5 KB
        expect(formatBytes(1536)).toBe("1.5 KB");
    });
});

// ---------------------------------------------------------------------------
// formatBandwidth
// ---------------------------------------------------------------------------

describe("formatBandwidth", () => {
    it("returns '0 bps' for zero", () => {
        expect(formatBandwidth(0)).toBe("0 bps");
    });

    it("formats low bandwidth as bps", () => {
        // 10 bytes/s * 8 = 80 bps
        const result = formatBandwidth(10);
        expect(result).toMatch(/bps/);
    });

    it("formats Mbps correctly", () => {
        // 1 Mbps = 1_000_000 / 8 bytes/s = 125_000 bytes/s
        // But we use 1024-based: 1048576/8 = 131072 bytes/s → 1 Mbps
        const result = formatBandwidth(131072);
        expect(result).toMatch(/Mbps/);
    });

    it("formats Gbps correctly", () => {
        // 1 Gbps = 1073741824/8 bytes/s = 134_217_728 bytes/s
        const result = formatBandwidth(134_217_728);
        expect(result).toMatch(/Gbps/);
    });
});

// ---------------------------------------------------------------------------
// formatDuration
// ---------------------------------------------------------------------------

describe("formatDuration", () => {
    it("formats seconds under 60 as 'Xs'", () => {
        expect(formatDuration(0)).toBe("0s");
        expect(formatDuration(30)).toBe("30s");
        expect(formatDuration(59)).toBe("59s");
    });

    it("formats 60s as '1m'", () => {
        expect(formatDuration(60)).toBe("1m");
    });

    it("formats minutes under 3600 as 'Xm'", () => {
        expect(formatDuration(3540)).toBe("59m");
    });

    it("formats exactly 1 hour as '1h 0m'", () => {
        expect(formatDuration(3600)).toBe("1h 0m");
    });

    it("formats 90 minutes as '1h 30m'", () => {
        expect(formatDuration(5400)).toBe("1h 30m");
    });

    it("formats 25 hours correctly", () => {
        expect(formatDuration(90000)).toBe("25h 0m");
    });
});
