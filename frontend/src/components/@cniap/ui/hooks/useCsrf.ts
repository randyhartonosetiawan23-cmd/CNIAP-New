/**
 * @cniap/ui - useCsrf Hook
 * CSRF Token Management for API Requests
 * 
 * @security OWASP-A05:2021 Security Misconfiguration
 */

'use client';

import { useState, useEffect, useCallback } from 'react';

// =============================================================================
// TYPES
// =============================================================================

interface CsrfState {
    token: string | null;
    isLoading: boolean;
    error: string | null;
}

// =============================================================================
// CONSTANTS
// =============================================================================

const CSRF_HEADER_NAME = 'X-CSRF-Token';
const CSRF_COOKIE_NAME = 'csrf_token';
const CSRF_ENDPOINT = '/api/v1/auth/csrf';

// =============================================================================
// UTILITIES
// =============================================================================

/**
 * Get CSRF token from cookie
 */
function getCsrfFromCookie(): string | null {
    if (typeof document === 'undefined') return null;

    const cookies = document.cookie.split(';');
    for (const cookie of cookies) {
        const [name, value] = cookie.trim().split('=');
        if (name === CSRF_COOKIE_NAME) {
            return decodeURIComponent(value);
        }
    }
    return null;
}

/**
 * Get CSRF token from meta tag (SSR injection)
 */
function getCsrfFromMeta(): string | null {
    if (typeof document === 'undefined') return null;

    const meta = document.querySelector('meta[name="csrf-token"]');
    return meta?.getAttribute('content') ?? null;
}

// =============================================================================
// HOOK
// =============================================================================

export function useCsrf(): CsrfState & {
    getToken: () => string | null;
    refresh: () => Promise<void>;
    getHeaders: () => Record<string, string>;
} {
    const [state, setState] = useState<CsrfState>({
        token: null,
        isLoading: true,
        error: null,
    });

    const fetchCsrfToken = useCallback(async () => {
        setState(prev => ({ ...prev, isLoading: true, error: null }));

        try {
            const response = await fetch(CSRF_ENDPOINT, {
                method: 'GET',
                credentials: 'include',
            });

            if (!response.ok) {
                throw new Error('Failed to fetch CSRF token');
            }

            const data = await response.json();
            const token = data.csrf_token ?? data.token ?? null;

            setState({ token, isLoading: false, error: null });
        } catch (err) {
            const message = err instanceof Error ? err.message : 'Unknown error';
            setState({ token: null, isLoading: false, error: message });
            console.warn('[CSRF] Failed to fetch token:', message);
        }
    }, []);

    // Initialize token from available sources
    useEffect(() => {
        const cookieToken = getCsrfFromCookie();
        const metaToken = getCsrfFromMeta();

        const token = cookieToken ?? metaToken;

        if (token) {
            setState({ token, isLoading: false, error: null });
        } else {
            // Fetch from API if not available
            fetchCsrfToken();
        }
    }, [fetchCsrfToken]);

    const getToken = useCallback((): string | null => {
        // Priority: state > cookie > meta
        if (state.token) return state.token;

        const cookieToken = getCsrfFromCookie();
        if (cookieToken) return cookieToken;

        return getCsrfFromMeta();
    }, [state.token]);

    const getHeaders = useCallback((): Record<string, string> => {
        const token = getToken();
        if (!token) return {};

        return { [CSRF_HEADER_NAME]: token };
    }, [getToken]);

    return {
        ...state,
        getToken,
        refresh: fetchCsrfToken,
        getHeaders,
    };
}

// =============================================================================
// FETCH WRAPPER WITH CSRF
// =============================================================================

/**
 * Secure fetch wrapper that includes CSRF token
 * Use this for all mutating requests (POST, PUT, DELETE, PATCH)
 */
export async function secureFetch(
    url: string,
    options: RequestInit = {}
): Promise<Response> {
    const method = (options.method ?? 'GET').toUpperCase();
    const mutatingMethods = ['POST', 'PUT', 'DELETE', 'PATCH'];

    // Only add CSRF for mutating requests
    if (mutatingMethods.includes(method)) {
        const csrfToken = getCsrfFromCookie() ?? getCsrfFromMeta();

        if (csrfToken) {
            options.headers = {
                ...options.headers,
                [CSRF_HEADER_NAME]: csrfToken,
            };
        }
    }

    // Always include credentials for cookie-based auth
    options.credentials = options.credentials ?? 'include';

    return fetch(url, options);
}

export { CSRF_HEADER_NAME, CSRF_COOKIE_NAME };
