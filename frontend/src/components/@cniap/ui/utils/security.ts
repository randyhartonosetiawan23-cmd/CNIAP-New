/**
 * @cniap/ui - Security Utilities
 * OWASP Compliant XSS Prevention & Sanitization
 * 
 * @security OWASP-A03:2021 Injection Prevention
 */

// =============================================================================
// XSS PREVENTION
// =============================================================================

/**
 * Escape HTML special characters to prevent XSS
 * Use this when inserting untrusted data into HTML content
 */
export function escapeHtml(unsafe: string): string {
    if (typeof unsafe !== 'string') return '';

    return unsafe
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

/**
 * Escape for use in HTML attributes
 * More aggressive than content escaping
 */
export function escapeAttribute(unsafe: string): string {
    if (typeof unsafe !== 'string') return '';

    return unsafe
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;')
        .replace(/`/g, '&#x60;')
        .replace(/=/g, '&#x3D;');
}

/**
 * Sanitize URL to prevent javascript: protocol attacks
 * Only allows http, https, mailto, tel protocols
 */
export function sanitizeUrl(url: string): string {
    if (typeof url !== 'string') return '';

    const trimmed = url.trim().toLowerCase();

    // Block dangerous protocols
    if (
        trimmed.startsWith('javascript:') ||
        trimmed.startsWith('data:') ||
        trimmed.startsWith('vbscript:')
    ) {
        console.warn('[Security] Blocked dangerous URL protocol:', trimmed.slice(0, 20));
        return '';
    }

    // Allow safe protocols
    if (
        trimmed.startsWith('http://') ||
        trimmed.startsWith('https://') ||
        trimmed.startsWith('mailto:') ||
        trimmed.startsWith('tel:') ||
        trimmed.startsWith('/') ||    // Relative paths
        trimmed.startsWith('#')        // Anchor links
    ) {
        return url;
    }

    // Assume relative path if no protocol
    if (!trimmed.includes(':')) {
        return url;
    }

    // Block unknown protocols
    console.warn('[Security] Blocked unknown URL protocol:', trimmed.slice(0, 20));
    return '';
}

// =============================================================================
// INPUT VALIDATION
// =============================================================================

/**
 * Validate and sanitize user input
 * Returns null if validation fails
 */
export interface ValidationResult {
    valid: boolean;
    value: string;
    error?: string;
}

export function validateInput(
    value: string,
    options: {
        maxLength?: number;
        minLength?: number;
        pattern?: RegExp;
        required?: boolean;
        trim?: boolean;
        allowHtml?: boolean;
    } = {}
): ValidationResult {
    const {
        maxLength = 10000,
        minLength = 0,
        pattern,
        required = false,
        trim = true,
        allowHtml = false
    } = options;

    let sanitized = value ?? '';

    // Trim whitespace
    if (trim) {
        sanitized = sanitized.trim();
    }

    // Required check
    if (required && !sanitized) {
        return { valid: false, value: '', error: 'This field is required' };
    }

    // Length checks
    if (sanitized.length < minLength) {
        return { valid: false, value: sanitized, error: `Minimum ${minLength} characters required` };
    }

    if (sanitized.length > maxLength) {
        return { valid: false, value: sanitized, error: `Maximum ${maxLength} characters allowed` };
    }

    // Pattern check
    if (pattern && !pattern.test(sanitized)) {
        return { valid: false, value: sanitized, error: 'Invalid format' };
    }

    // HTML sanitization
    if (!allowHtml) {
        sanitized = escapeHtml(sanitized);
    }

    return { valid: true, value: sanitized };
}

// =============================================================================
// COMMON PATTERNS (OWASP Validated)
// =============================================================================

export const PATTERNS = {
    // Basic alphanumeric (username style)
    ALPHANUMERIC: /^[a-zA-Z0-9_-]+$/,

    // Email (RFC 5322 simplified)
    EMAIL: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,

    // IPv4 Address
    IPV4: /^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/,

    // IPv6 Address (simplified)
    IPV6: /^([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}$/,

    // MAC Address
    MAC: /^([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})$/,

    // CIDR Notation
    CIDR: /^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\/(?:3[0-2]|[12]?[0-9])$/,

    // VLAN ID (1-4094)
    VLAN: /^([1-9]|[1-9][0-9]{1,2}|[1-3][0-9]{3}|40[0-8][0-9]|409[0-4])$/,

    // Safe filename (no path traversal)
    SAFE_FILENAME: /^[a-zA-Z0-9_.-]+$/,

    // UUID v4
    UUID: /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
} as const;

// =============================================================================
// SECURITY HEADERS CHECK
// =============================================================================

/**
 * Check if running in secure context
 */
export function isSecureContext(): boolean {
    if (typeof window === 'undefined') return true; // SSR assumed secure
    return window.isSecureContext ?? window.location.protocol === 'https:';
}

/**
 * Log security warning in development
 */
export function securityWarning(message: string, data?: unknown): void {
    if (process.env.NODE_ENV === 'development') {
        console.warn(`[CNIAP Security] ${message}`, data ?? '');
    }
}

// =============================================================================
// CONTENT SECURITY POLICY NONCE
// =============================================================================

let _cspNonce: string | null = null;

/**
 * Get CSP nonce for inline scripts (if configured)
 */
export function getCspNonce(): string | null {
    if (_cspNonce) return _cspNonce;

    if (typeof document !== 'undefined') {
        const meta = document.querySelector('meta[name="csp-nonce"]');
        if (meta) {
            _cspNonce = meta.getAttribute('content');
        }
    }

    return _cspNonce;
}
