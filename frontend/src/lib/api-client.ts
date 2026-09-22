// ============================================================
// CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Normalize pagination metadata after unwrapping standard API responses.
// REASON      : Paginated RADIUS responses placed meta.total inside data, leaving route totals undefined.
// RISK        : Shared response normalization changes the shape consumed by paginated frontend services.
// MITIGATION  : Revert this file; the API client regression test covers envelope and pagination behavior.
// TESTING     : api-client unit tests, frontend type-check, lint, and full unit suite.
// APPROVAL    : Pending repository review.
// REF         : RADIUS-SESSION-PAGINATION-2026-09-19
// ============================================================

/**
 * [SECURITY] Enhanced API Client - CNIAP
 * [OWASP ASVS V3] Session Management
 * [OWASP A7] XSS Prevention
 */

// Build API URL - ensure it always ends with /api/v1 and respects the app base path.
const APP_BASE_PATH = import.meta.env.VITE_BASE_PATH || "/cniap";
const baseUrl = import.meta.env.VITE_API_URL || "";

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

const API_URL = normalizeApiBaseUrl(baseUrl);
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
// [2026-07-06] OpenCode
// CHANGE  : Added optional iat claim typing to the client-side JWT payload parser.
// REASON  : The credentials page derives issuedAt from token.iat, and type-checking failed because the parser type omitted that claim.
// IMPACT  : Frontend API client typings, credentials page token metadata, and type-check stability.
// REF     : FRONTEND-TYPE-CHECK-FIX-2026-07-06
export function parseJwtPayload(
  token: string
): { exp?: number; sub?: string; iat?: number } | null {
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
      window.location.href = "/cniap/login?expired=true";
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

  // [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
  // CHANGE  : Compose caller cancellation with the API timeout controller.
  // REASON  : Replacing RequestInit.signal let superseded NAS requests continue and overwrite newer state.
  // IMPACT  : Shared API cancellation semantics; caller aborts remain distinct from timeout failures.
  // REF     : NAS-FRONTEND-STABILITY-AUDIT-2026-08-22
  const controller = new AbortController();
  const callerSignal = options.signal;
  let didTimeout = false;
  const abortFromCaller = () => controller.abort();
  if (callerSignal?.aborted) abortFromCaller();
  else callerSignal?.addEventListener("abort", abortFromCaller, { once: true });
  const timeoutId = setTimeout(() => {
    didTimeout = true;
    controller.abort();
  }, timeoutMs);

  try {
    const finalUrl = `${API_URL}${endpoint}`;
    if (endpoint.includes('/nas/health')) {
    }
    const response = await fetch(finalUrl, {
      ...options,
      headers,
      signal: controller.signal,
    });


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

        // [2026-06-08] Codex
        // CHANGE  : Normalise CNIAP 422 validation errors into errorMeta.errors so
        //           callers can surface per-field error messages to the user.
        // REASON  : CNIAP backend wraps validation details in meta.details[] (not root
        //           errors[]). Without this, forms only see the generic "Validation Error".
        // IMPACT  : NAS registration modal and any form that handles 422 responses.
        // REF     : validation_exception_handler, NasBase validators in backend
        if (response.status === 422) {
          const metaObj = errorData?.meta as Record<string, unknown> | undefined;
          const validationItems: unknown =
            metaObj?.details ??      // CNIAP format: { meta: { details: [...] } }
            errorData?.errors ??     // FastAPI default: { errors: [...] }
            errorData?.detail;       // FastAPI simple array: { detail: [...] }
          if (Array.isArray(validationItems) && validationItems.length > 0) {
            const base = (typeof errorMeta === 'object' && errorMeta !== null)
              ? (errorMeta as object)
              : {};
            errorMeta = { ...base, errors: validationItems };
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
          window.location.href = "/cniap/login?unauthorized=true";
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

    // [COMPATIBILITY] Unwrap 'data' envelope before normalizing its payload.
    const payload = !options.skipUnwrap && json && typeof json === "object" && "data" in json
      ? json.data
      : json;

    // [COMPAT] Normalize { items, meta: { total } } -> flatten total to top level.
    if (payload && typeof payload === "object" && "meta" in payload && !("total" in payload)) {
      const meta = payload.meta as { total?: number } | undefined;
      if (meta?.total !== undefined) {
        return { ...payload, total: meta.total } as T;
      }
    }

    return payload as T;
  } catch (error) {

    if (callerSignal?.aborted && !didTimeout) throw error;

    if (error instanceof ApiError) throw error;

    if ((error instanceof DOMException && error.name === "AbortError") || (didTimeout && controller.signal.aborted)) {
      throw new ApiError(408, "Request timed out.");
    }

    throw new ApiError(0, "Network error. Please check your connection.");
  } finally {
    clearTimeout(timeoutId);
    callerSignal?.removeEventListener("abort", abortFromCaller);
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

// [2026-06-02] antigravity@cniap-project
// CHANGE  : Added and exported extractCollection utility function
// REASON  : Fix compile/runtime errors in users, profiles, and guests pages caused by missing import
// IMPACT  : All pages importing extractCollection from '@/lib/api-client'
// REF     : none
export function extractCollection<T>(payload: unknown): T[] {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload;
  if (typeof payload === 'object' && payload !== null) {
    const dict = payload as Record<string, unknown>;
    if (Array.isArray(dict.items)) return dict.items as T[];
    if (Array.isArray(dict.data)) return dict.data as T[];
  }
  return [];
}
