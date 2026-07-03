/**
 * Unit tests for NAS Outage Audit & SLA utility functions
 * Covers: formatDuration, deriveOutageBadge, deriveSlaBadge, formatCauseConfidence
 */

import { describe, it, expect } from "vitest";
import {
    formatDuration,
    deriveOutageBadge,
    deriveSlaBadge,
    formatCauseConfidence,
} from "./nas-inventory.utils";

// ---------------------------------------------------------------------------
// formatDuration
// ---------------------------------------------------------------------------

describe("formatDuration", () => {
    it("returns '---' for null", () => {
        expect(formatDuration(null)).toBe("---");
    });

    it("returns '---' for undefined", () => {
        expect(formatDuration(undefined)).toBe("---");
    });

    it("returns '---' for negative values", () => {
        expect(formatDuration(-5)).toBe("---");
    });

    it("returns '< 1m' for zero", () => {
        expect(formatDuration(0)).toBe("< 1m");
    });

    it("formats seconds only", () => {
        expect(formatDuration(45)).toBe("45s");
    });

    it("formats minutes and seconds", () => {
        expect(formatDuration(90)).toBe("1m 30s");
    });

    it("formats hours and minutes", () => {
        expect(formatDuration(3660)).toBe("1h 1m");
    });

    it("formats days and hours", () => {
        expect(formatDuration(90000)).toBe("1d 1h");
    });

    it("formats large durations with days", () => {
        // 2 days = 172800 seconds, h=0 so omitted
        expect(formatDuration(172800)).toBe("2d");
    });

    it("formats exact hours", () => {
        // 7200 = 2h exactly, m=0 so omitted
        expect(formatDuration(7200)).toBe("2h");
    });

    it("formats exact minutes", () => {
        // 120 = 2m exactly, s=0 so omitted
        expect(formatDuration(120)).toBe("2m");
    });

    it("does not show seconds when hours present", () => {
        // 3661 = 1h 1m 1s -> should show "1h 1m" (no seconds when d or h present)
        expect(formatDuration(3661)).toBe("1h 1m");
    });
});

// ---------------------------------------------------------------------------
// deriveOutageBadge
// ---------------------------------------------------------------------------

describe("deriveOutageBadge", () => {
    it("returns 'No Outage' for null", () => {
        const badge = deriveOutageBadge(null);
        expect(badge.label).toBe("No Outage");
        expect(badge.bg).toContain("zinc");
    });

    it("returns 'No Outage' for undefined", () => {
        const badge = deriveOutageBadge(undefined);
        expect(badge.label).toBe("No Outage");
    });

    it("returns 'No Outage' for empty string", () => {
        const badge = deriveOutageBadge("");
        expect(badge.label).toBe("No Outage");
    });

    it("returns 'Outage' for active status", () => {
        const badge = deriveOutageBadge("active");
        expect(badge.label).toBe("Outage");
        expect(badge.text).toContain("rose");
        expect(badge.dot).toContain("animate-pulse");
    });

    it("returns 'Acknowledged' for acknowledged status", () => {
        const badge = deriveOutageBadge("acknowledged");
        expect(badge.label).toBe("Acknowledged");
        expect(badge.text).toContain("amber");
    });

    it("returns 'Resolved' for resolved status", () => {
        const badge = deriveOutageBadge("resolved");
        expect(badge.label).toBe("Resolved");
        expect(badge.text).toContain("emerald");
    });

    it("returns 'Closed' for closed status", () => {
        const badge = deriveOutageBadge("closed");
        expect(badge.label).toBe("Closed");
        expect(badge.text).toContain("zinc");
    });

    it("returns 'No Outage' for unknown status", () => {
        const badge = deriveOutageBadge("bogus");
        expect(badge.label).toBe("No Outage");
    });
});

// ---------------------------------------------------------------------------
// deriveSlaBadge
// ---------------------------------------------------------------------------

describe("deriveSlaBadge", () => {
    it("returns 'N/A' for null percentage", () => {
        const badge = deriveSlaBadge(null);
        expect(badge.label).toBe("N/A");
        expect(badge.color).toBe("neutral");
    });

    it("returns 'N/A' for undefined percentage", () => {
        const badge = deriveSlaBadge(undefined);
        expect(badge.label).toBe("N/A");
        expect(badge.color).toBe("neutral");
    });

    it("returns 'Met' when uptime >= 99.9%", () => {
        const badge = deriveSlaBadge(99.95);
        expect(badge.label).toBe("Met");
        expect(badge.color).toBe("success");
    });

    it("returns 'Met' when uptime exactly equals target", () => {
        const badge = deriveSlaBadge(99.9);
        expect(badge.label).toBe("Met");
        expect(badge.color).toBe("success");
    });

    it("returns 'At Risk' when uptime is between 98.9% and 99.9%", () => {
        const badge = deriveSlaBadge(99.0);
        expect(badge.label).toBe("At Risk");
        expect(badge.color).toBe("warning");
    });

    it("returns 'Violated' when uptime < 98.9%", () => {
        const badge = deriveSlaBadge(95.0);
        expect(badge.label).toBe("Violated");
        expect(badge.color).toBe("danger");
    });

    it("supports custom SLA target", () => {
        // 99.99% target, 99.98% -> At Risk
        const badge = deriveSlaBadge(99.98, 99.99);
        expect(badge.label).toBe("At Risk");
        expect(badge.color).toBe("warning");
    });

    it("supports custom SLA target - met", () => {
        const badge = deriveSlaBadge(99.99, 99.99);
        expect(badge.label).toBe("Met");
        expect(badge.color).toBe("success");
    });

    it("supports custom SLA target - violated", () => {
        const badge = deriveSlaBadge(98.0, 99.99);
        expect(badge.label).toBe("Violated");
        expect(badge.color).toBe("danger");
    });

    it("returns 'Met' for 100% uptime", () => {
        const badge = deriveSlaBadge(100);
        expect(badge.label).toBe("Met");
        expect(badge.color).toBe("success");
    });
});

// ---------------------------------------------------------------------------
// formatCauseConfidence
// ---------------------------------------------------------------------------

describe("formatCauseConfidence", () => {
    it("returns '--' for null", () => {
        expect(formatCauseConfidence(null)).toBe("--");
    });

    it("returns '--' for undefined", () => {
        expect(formatCauseConfidence(undefined)).toBe("--");
    });

    it("formats 0.85 as '85%'", () => {
        expect(formatCauseConfidence(0.85)).toBe("85%");
    });

    it("formats 1.0 as '100%'", () => {
        expect(formatCauseConfidence(1.0)).toBe("100%");
    });

    it("formats 0.0 as '0%'", () => {
        expect(formatCauseConfidence(0.0)).toBe("0%");
    });

    it("formats 0.75 as '75%'", () => {
        expect(formatCauseConfidence(0.75)).toBe("75%");
    });

    it("rounds to nearest integer percent", () => {
        expect(formatCauseConfidence(0.856)).toBe("86%");
    });

    it("formats 0.5 as '50%'", () => {
        expect(formatCauseConfidence(0.5)).toBe("50%");
    });
});
