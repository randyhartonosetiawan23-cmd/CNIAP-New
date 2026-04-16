/**
 * Unit tests for src/utils/sanitize.ts
 * [SECURITY] OWASP XSS prevention validation
 * Covers: escapeHtml, sanitize, sanitizeObject, sanitizeUrl
 */

import { describe, it, expect } from "vitest";
import { escapeHtml, sanitize, sanitizeObject, sanitizeUrl } from "./sanitize";

// ---------------------------------------------------------------------------
// escapeHtml
// ---------------------------------------------------------------------------

describe("escapeHtml", () => {
    it("escapes ampersand", () => {
        expect(escapeHtml("A & B")).toBe("A &amp; B");
    });

    it("escapes less-than and greater-than", () => {
        expect(escapeHtml("<script>")).toBe("&lt;script&gt;");
    });

    it("escapes double quotes", () => {
        expect(escapeHtml('"hello"')).toBe("&quot;hello&quot;");
    });

    it("escapes single quotes", () => {
        expect(escapeHtml("it's")).toBe("it&#039;s");
    });

    it("leaves safe strings unchanged", () => {
        expect(escapeHtml("hello world")).toBe("hello world");
    });

    it("handles empty string", () => {
        expect(escapeHtml("")).toBe("");
    });

    it("escapes multiple occurrences", () => {
        expect(escapeHtml("a < b && c > d")).toBe("a &lt; b &amp;&amp; c &gt; d");
    });
});

// ---------------------------------------------------------------------------
// sanitize
// ---------------------------------------------------------------------------

describe("sanitize", () => {
    it("returns empty string for empty input", () => {
        expect(sanitize("")).toBe("");
    });

    it("returns empty string for non-string input", () => {
        // @ts-expect-error intentional type violation
        expect(sanitize(null)).toBe("");
        // @ts-expect-error intentional type violation
        expect(sanitize(undefined)).toBe("");
    });

    it("removes <script> tags", () => {
        const input = '<script>alert("xss")</script>Hello';
        const result = sanitize(input);
        expect(result).not.toContain("<script>");
        expect(result).toContain("Hello");
    });

    it("removes event handler attributes", () => {
        const input = '<img onerror="alert(1)" src="x.png">';
        const result = sanitize(input);
        expect(result).not.toMatch(/onerror\s*=/i);
    });

    it("removes onclick handlers", () => {
        const input = '<button onclick="evil()">Click</button>';
        const result = sanitize(input);
        expect(result).not.toMatch(/onclick\s*=/i);
    });

    it("escapes remaining HTML after stripping scripts", () => {
        const input = "Hello <b>world</b>";
        const result = sanitize(input);
        // <b> is not a script but gets escaped
        expect(result).toContain("&lt;b&gt;");
    });

    it("passes safe text through unchanged", () => {
        const safe = "Hello, my name is Alice. I am 30 years old.";
        expect(sanitize(safe)).toBe(safe);
    });
});

// ---------------------------------------------------------------------------
// sanitizeObject
// ---------------------------------------------------------------------------

describe("sanitizeObject", () => {
    it("sanitizes string values", () => {
        const obj = { name: '<script>alert(1)</script>Alice', age: 30 };
        const result = sanitizeObject(obj as Record<string, unknown>);
        expect(result.name).not.toContain("<script>");
    });

    it("recursively sanitizes nested objects", () => {
        const obj = {
            user: {
                name: '<img onerror="evil()">Bob',
                bio: "safe text",
            },
        };
        const result = sanitizeObject(obj as Record<string, unknown>);
        const user = result.user as Record<string, unknown>;
        expect(user.name as string).not.toMatch(/onerror/i);
    });

    it("preserves non-string values", () => {
        const obj = { count: 42, flag: true, arr: [1, 2] };
        const result = sanitizeObject(obj as Record<string, unknown>);
        expect(result.count).toBe(42);
        expect(result.flag).toBe(true);
    });

    it("returns a new object (doesn't mutate)", () => {
        const original = { text: "<b>test</b>" };
        const result = sanitizeObject(original);
        expect(result).not.toBe(original);
    });
});

// ---------------------------------------------------------------------------
// sanitizeUrl
// ---------------------------------------------------------------------------

describe("sanitizeUrl", () => {
    it("blocks javascript: protocol", () => {
        expect(sanitizeUrl("javascript:alert(1)")).toBe("#");
    });

    it("blocks data: protocol", () => {
        expect(sanitizeUrl("data:text/html,<h1>xss</h1>")).toBe("#");
    });

    it("blocks vbscript: protocol", () => {
        expect(sanitizeUrl("vbscript:msgbox(1)")).toBe("#");
    });

    it("allows http URLs", () => {
        expect(sanitizeUrl("http://example.com")).toBe("http://example.com");
    });

    it("allows https URLs", () => {
        expect(sanitizeUrl("https://example.com/path")).toBe("https://example.com/path");
    });

    it("allows relative paths", () => {
        expect(sanitizeUrl("/dashboard")).toBe("/dashboard");
    });

    it("returns empty string for empty input", () => {
        expect(sanitizeUrl("")).toBe("");
    });

    it("blocks JavaScript: with mixed case", () => {
        expect(sanitizeUrl("JavaScript:alert('XSS')")).toBe("#");
    });
});
