/**
 * [SECURITY] Secure Utilities - CNIAP Enterprise
 * [OWASP A7] XSS Prevention Helpers
 * [OWASP A3] Injection Prevention
 */

// =============================================================================
// HTML Encoding (XSS Prevention)
// =============================================================================

/**
 * Encode HTML entities to prevent XSS attacks.
 * Use when displaying user-generated content.
 */
export function encodeHTML(str: string): string {
    const map: Record<string, string> = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#x27;',
        '/': '&#x2F;',
    };
    return str.replace(/[&<>"'/]/g, (char) => map[char]);
}

/**
 * Decode HTML entities.
 */
export function decodeHTML(str: string): string {
    const map: Record<string, string> = {
        '&amp;': '&',
        '&lt;': '<',
        '&gt;': '>',
        '&quot;': '"',
        '&#x27;': "'",
        '&#x2F;': '/',
    };
    return str.replace(/&(amp|lt|gt|quot|#x27|#x2F);/g, (entity) => map[entity] || entity);
}

// =============================================================================
// Input Sanitization
// =============================================================================

/**
 * Remove potentially dangerous characters from user input.
 * For basic text fields only - not for rich text.
 */
export function sanitizeInput(input: string): string {
    return input
        .replace(/<[^>]*>/g, '') // Remove HTML tags
        .replace(/javascript:/gi, '') // Remove javascript: URIs
        .replace(/on\w+\s*=/gi, '') // Remove event handlers
        .trim();
}

/**
 * Validate email format with strict regex.
 */
export function isValidEmail(email: string): boolean {
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    return emailRegex.test(email);
}

/**
 * Validate username (alphanumeric + underscore only).
 */
export function isValidUsername(username: string): boolean {
    const usernameRegex = /^[a-zA-Z0-9_]{3,50}$/;
    return usernameRegex.test(username);
}

// =============================================================================
// URL Safety
// =============================================================================

/**
 * Check if URL is safe (same-origin or allowed external).
 */
export function isSafeUrl(url: string): boolean {
    try {
        const parsed = new URL(url, window.location.origin);
        // Only allow http/https protocols
        if (!['http:', 'https:'].includes(parsed.protocol)) {
            return false;
        }
        // Block javascript: and data: URIs
        if (url.toLowerCase().startsWith('javascript:') || url.toLowerCase().startsWith('data:')) {
            return false;
        }
        return true;
    } catch {
        return false;
    }
}

/**
 * Sanitize URL for safe redirect.
 * Returns fallback if URL is not safe.
 */
export function sanitizeRedirectUrl(url: string, fallback: string = '/'): string {
    if (!url || !isSafeUrl(url)) {
        return fallback;
    }
    return url;
}

// ============================================================
// CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Add strict same-origin path validation for notification redirects.
// REASON      : API-provided notification links must not navigate the browser to external or executable URL schemes.
// RISK        : Incorrect validation could allow external navigation or block valid application routes.
// MITIGATION  : Fail closed for non-root-relative paths and cover accepted and rejected schemes with regression tests.
// TESTING     : secure-utils unit tests; full type-check, lint, and unit suite remain required.
// APPROVAL    : Pending repository review.
// REF         : UI-NOTIFICATION-REDIRECT-2026-09-17
// ============================================================

/**
 * Check whether a value is a single-slash, same-origin application path.
 * Protocol-relative paths, absolute URLs, and executable schemes are rejected.
 */
export function isSafeInternalPath(url: string): boolean {
    if (!url || !url.startsWith('/') || url.startsWith('//') || url.includes('\\')) {
        return false;
    }

    try {
        const origin = typeof window === 'undefined' ? 'http://localhost' : window.location.origin;
        const parsed = new URL(url, origin);
        return parsed.origin === origin && ['http:', 'https:'].includes(parsed.protocol);
    } catch {
        return false;
    }
}

// =============================================================================
// Password Strength
// =============================================================================

export interface PasswordStrength {
    score: number; // 0-4
    label: 'weak' | 'fair' | 'good' | 'strong' | 'excellent';
    feedback: string[];
}

/**
 * Check password strength (OWASP ASVS compliant).
 */
export function checkPasswordStrength(password: string): PasswordStrength {
    const feedback: string[] = [];
    let score = 0;

    // Length check (OWASP: minimum 12)
    if (password.length >= 12) score++;
    else feedback.push('Use at least 12 characters');

    if (password.length >= 16) score++;

    // Complexity checks
    if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
    else feedback.push('Mix uppercase and lowercase');

    if (/\d/.test(password)) score++;
    else feedback.push('Include at least one number');

    if (/[!@#$%^&*(),.?":{}|<>]/.test(password)) score++;
    else feedback.push('Add a special character');

    // Common patterns to avoid
    if (/(.)\1{2,}/.test(password)) feedback.push('Avoid repeated characters');
    if (/^(123|abc|password|qwerty)/i.test(password)) feedback.push('Avoid common patterns');

    const labels: PasswordStrength['label'][] = ['weak', 'fair', 'good', 'strong', 'excellent'];

    return {
        score: Math.min(score, 4),
        label: labels[Math.min(score, 4)],
        feedback,
    };
}

// =============================================================================
// Rate Limiting (Client-side)
// =============================================================================

const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

/**
 * Simple client-side rate limiter for UI actions.
 */
export function checkRateLimit(key: string, maxAttempts: number = 5, windowMs: number = 60000): boolean {
    const now = Date.now();
    const entry = rateLimitMap.get(key);

    if (!entry || now > entry.resetAt) {
        rateLimitMap.set(key, { count: 1, resetAt: now + windowMs });
        return true;
    }

    if (entry.count >= maxAttempts) {
        return false;
    }

    entry.count++;
    return true;
}
