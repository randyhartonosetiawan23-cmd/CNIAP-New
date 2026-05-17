/**
 * [SECURITY] Enhanced API Client - CNIAP
 * [OWASP ASVS V3] Session Management
 * [OWASP A7] XSS Prevention
 */

// Build API URL - ensure it always ends with /api/v1 and respects the app base path.
const APP_BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "/cniap";
const baseUrl = process.env.NEXT_PUBLIC_API_URL || "";

function normalizeApiBaseUrl(rawBaseUrl: string): string {
  const trimmedBaseUrl = rawBaseUrl.replace(/\/+$/, "");

  if (!trimmedBaseUrl) {
    return `${APP_BASE_PATH}/api/v1`;
  }

  if (/^https?:\/\//i.test(trimmedBaseUrl)) {
    return trimmedBaseUrl.endsWith("/api/v1")
      ? trimmedBaseUrl
      : `${trimmedBaseUrl}/api/v1`;
  }

  if (trimmedBaseUrl.startsWith("/")) {
    if (trimmedBaseUrl.startsWith("/api/v1")) {
      return `${APP_BASE_PATH}${trimmedBaseUrl}`;
    }

    return trimmedBaseUrl.endsWith("/api/v1")
      ? trimmedBaseUrl
      : `${trimmedBaseUrl}/api/v1`;
  }

  return trimmedBaseUrl.endsWith("/api/v1")
    ? `/${trimmedBaseUrl}`
    : `/${trimmedBaseUrl}/api/v1`;
}

// [2026-05-17] engineer@sistem.id
// CHANGE  : Added dynamic, client-side proxy-aware API URL resolution.
// REASON  : Prevents client browsers from leaking API requests to localhost:8000 when accessed via public URL, routing them through the Traefik reverse proxy instead.
// IMPACT  : Client API requests, proxy stability.
// REF     : none
const getDynamicApiUrl = (): string => {
  if (typeof window !== "undefined") {
    const isLocalhost =
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1" ||
      window.location.hostname.startsWith("192.168.") ||
      window.location.hostname.startsWith("10.") ||
      window.location.hostname.startsWith("172.");

    if (!isLocalhost) {
      // Public environment behind a reverse proxy -> MUST use relative path to route through proxy
      return `${APP_BASE_PATH}/api/v1`;
    }
  }

  return normalizeApiBaseUrl(baseUrl);
};

const API_URL = getDynamicApiUrl();
const TOKEN_KEY = "campus_nms_token";

// ============================================================================
// Token Management
// ============================================================================

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  if (typeof window !== "undefined") {
    localStorage.setItem(TOKEN_KEY, token);
    // [FIX 2026] Cross-Domain SSO for IAP (Infrastructure VPN)
    // Synchronize token to cookie so Traefik ForwardAuth can read it on *.vpn.politala.ac.id subdomains.
    document.cookie = `access_token=${token}; path=/; domain=.politala.ac.id; secure; samesite=lax; max-age=86400`;
  }
}

export function removeToken(): void {
  if (typeof window !== "undefined") {
    localStorage.removeItem(TOKEN_KEY);
    // Clear the cross-domain SSO cookie
    document.cookie = `access_token=; path=/; domain=.politala.ac.id; secure; samesite=lax; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
  }
}

/**
 * [OWASP A7] Parse JWT payload (client-side checks only)
 */
export function parseJwtPayload(
  token: string
): { exp?: number; sub?: string } | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    return JSON.parse(atob(parts[1]));
  } catch {
    return null;
  }
}

/**
 * [OWASP ASVS V3.3] Check if token is expired
 */
export function isTokenExpired(token: string): boolean {
  const payload = parseJwtPayload(token);
  if (!payload?.exp) return true;
  const now = Math.floor(Date.now() / 1000);
  return payload.exp < now + 10; // 10s buffer
}

// ============================================================================
// API Error
// ============================================================================

export class ApiError extends Error {
  status: number;
  detail: string;
  requestId?: string;
  meta?: unknown;

  constructor(status: number, detail: string, requestId?: string, meta?: unknown) {
    super(detail);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
    this.requestId = requestId;
    this.meta = meta;
  }
}

// ============================================================================
// Enhanced Fetch
// ============================================================================

/**
 * [SECURITY] Enhanced API fetch with:
 * - CSRF protection header
 * - Request timeout (30s)
 * - Token expiry check
 * - Sanitized error handling
 * - [OBSERVABILITY] Request ID tracing
 */
interface ApiFetchOptions extends RequestInit {
  skipUnwrap?: boolean;
  responseType?: 'json' | 'blob' | 'text';
}

export async function apiFetch<T>(
  endpoint: string,
  options: ApiFetchOptions = {},
  timeoutMs: number = 30000
): Promise<T> {
  const token = getToken();

  // [OWASP ASVS V3.3] Check token expiry
  if (token && isTokenExpired(token)) {
    removeToken();
    if (typeof window !== "undefined") {
      // [2026-05-17] engineer@sistem.id
      // CHANGE  : Appended trailing slash to window.location.href redirect path.
      // REASON  : Comply with Next.js trailingSlash: true configuration to prevent extra redirect cycles.
      // IMPACT  : Session expiry native redirection path.
      // REF     : none
      window.location.href = "/cniap/login/?expired=true";
    }
    throw new ApiError(401, "Session expired. Please login again.");
  }

  // [OWASP A8] CSRF protection header
  const isFormData = options.body instanceof FormData;
  const headers: HeadersInit = {
    ...(!isFormData && { "Content-Type": "application/json" }),
    "X-Requested-With": "XMLHttpRequest",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  // [DoS Prevention] Request timeout
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const finalUrl = `${API_URL}${endpoint}`;
    if (endpoint.includes('/nas/health')) {
      console.info(`[API-DEBUG] Fetching NAS Health: ${finalUrl}`);
    }
    const response = await fetch(finalUrl, {
      ...options,
      headers,
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    // Handle errors
    if (!response.ok) {
      let errorDetail = "An error occurred";
      let requestId: string | undefined;
      let errorMeta: unknown = undefined;

      try {
        const errorData = await response.json();
        errorDetail = errorData.detail || errorData.message || errorDetail;

        // [OBSERVABILITY] Extract Request ID and Meta
        if (errorData.meta) {
          errorMeta = errorData.meta;
          if (errorData.meta.request_id) {
            requestId = errorData.meta.request_id;
          }
        }
      } catch {
        errorDetail = response.statusText || errorDetail;
      }

      // Special handling for 401 Unauthorized
      if (response.status === 401) {
        removeToken();
        // [SECURITY] Redirect to login on unauthorized API calls,
        // EXCEPT when we are already on the login page (prevents wiping error state on failed login).
        if (typeof window !== "undefined" && !window.location.pathname.includes("/login")) {
          // [2026-05-17] engineer@sistem.id
          // CHANGE  : Appended trailing slash to window.location.href redirect path.
          // REASON  : Comply with Next.js trailingSlash: true configuration to prevent extra redirect cycles.
          // IMPACT  : Unauthorized native redirection path.
          // REF     : none
          window.location.href = "/cniap/login/?unauthorized=true";
        }
      }

      throw new ApiError(response.status, errorDetail, requestId, errorMeta);
    }

    if (response.status === 204) return {} as T;
    
    // Handle different response types
    if (options.responseType === 'blob') {
      return (await response.blob()) as unknown as T;
    }
    if (options.responseType === 'text') {
      return (await response.text()) as unknown as T;
    }

    const json = await response.json();

    // [COMPATIBILITY] Unwrap 'data' envelope if present, unless skipped
    if (!options.skipUnwrap && json && typeof json === "object" && "data" in json) {
      return json.data as T;
    }
    return json;
  } catch (error) {
    clearTimeout(timeoutId);

    if (error instanceof ApiError) throw error;

    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiError(408, "Request timed out.");
    }

    throw new ApiError(0, "Network error. Please check your connection.");
  }
}

// Convenience helpers
export const apiPost = <T>(endpoint: string, data: unknown): Promise<T> =>
  apiFetch<T>(endpoint, { method: "POST", body: JSON.stringify(data) });

export const apiPut = <T>(endpoint: string, data: unknown): Promise<T> =>
  apiFetch<T>(endpoint, { method: "PUT", body: JSON.stringify(data) });

export const apiPatch = <T>(endpoint: string, data: unknown): Promise<T> =>
  apiFetch<T>(endpoint, { method: "PATCH", body: JSON.stringify(data) });

export const apiDelete = <T>(endpoint: string): Promise<T> =>
  apiFetch<T>(endpoint, { method: "DELETE" });

// ============================================================================
// Collection Helpers
// ============================================================================

export type ApiCollectionEnvelope<T> = {
  items?: T[];
  data?: T[];
  results?: T[];
};

/**
 * Standard utility to extract a list of items from various API envelope formats.
 * Supports: Array, { items: [] }, { data: [] }, { results: [] }
 */
export function extractCollection<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) {
    return payload as T[];
  }

  if (payload && typeof payload === 'object') {
    const envelope = payload as ApiCollectionEnvelope<T>;
    return envelope.items || envelope.data || envelope.results || [];
  }

  return [];
}
