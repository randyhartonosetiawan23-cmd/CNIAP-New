/**
 * [SECURITY] Input Sanitization Utilities - CNIAP Enterprise
 * [OWASP] XSS Prevention
 *
 * Usage: sanitize(userInput) before rendering or storing
 */

/**
 * Escape HTML special characters to prevent XSS
 */
export function escapeHtml(unsafe: string): string {
    return unsafe
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

/**
 * Sanitize string input - removes potentially dangerous content
 * Use for user-generated content before display
 */
export function sanitize(input: string): string {
    if (!input || typeof input !== "string") return "";

    // Remove script tags and event handlers
    const clean = input
        .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
        .replace(/on\w+\s*=/gi, "");

    // Escape remaining HTML
    return escapeHtml(clean);
}

/**
 * Sanitize object values recursively
 * Use for form data before sending to API
 */
export function sanitizeObject<T extends Record<string, unknown>>(obj: T): T {
    const result = { ...obj };

    for (const key in result) {
        const value = result[key];
        if (typeof value === "string") {
            (result as Record<string, unknown>)[key] = sanitize(value);
        } else if (typeof value === "object" && value !== null) {
            (result as Record<string, unknown>)[key] = sanitizeObject(
                value as Record<string, unknown>
            );
        }
    }

    return result;
}

/**
 * Validate and sanitize URL to prevent javascript: protocol attacks
 */
export function sanitizeUrl(url: string): string {
    if (!url) return "";

    const trimmed = url.trim().toLowerCase();

    // Block dangerous protocols
    if (
        trimmed.startsWith("javascript:") ||
        trimmed.startsWith("data:") ||
        trimmed.startsWith("vbscript:")
    ) {
        return "#";
    }

    return url;
}
