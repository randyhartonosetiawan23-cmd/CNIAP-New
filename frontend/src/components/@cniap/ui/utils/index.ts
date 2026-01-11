/**
 * @cniap/ui - Utils Index
 * Central export for all utilities
 */

export {
    // XSS Prevention
    escapeHtml,
    escapeAttribute,
    sanitizeUrl,

    // Input Validation
    validateInput,
    type ValidationResult,
    PATTERNS,

    // Security Helpers
    isSecureContext,
    securityWarning,
    getCspNonce,
} from './security';
