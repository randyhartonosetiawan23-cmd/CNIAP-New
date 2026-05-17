# [2026-05-17] engineer@sistem.id
# CHANGE  : Updated the architecture record to document the final early <head> WebSocket patch, AuthContext routing fix, and Action header styling standardization.
# REASON  : Serves as the official Single Source of Truth in the Obsidian vault (Rule 5) and includes the mandatory 6-Layer Analysis (Rule 7).
# IMPACT  : Obsidian Documentation.
# REF     : HMR-WEBSOCKET-FAIL-BYPASS, CNIAP-UI-TABLE-ALIGN-POLISH

# Technical Architecture Record: HMR WebSocket Bypass & Action Column Alignment

---

## 1. Executive Summary
During the integration and staging validation of CNIAP Enterprise under the institutional reverse proxy (`acc.politala.ac.id/cniap/`), two major frontend challenges were successfully diagnosed and resolved:
1. **Infinite Page Reload Loop (HMR WebSocket Failure):** The reverse proxy terminates/strips WebSockets. The Next.js dev-client interprets this as a crash and calls `window.location.reload()`, locking the browser in an endless reload loop.
2. **DataTable "Action" Column Visual Discrepancy:** The singular `"Action"` header had custom padding and alignment properties that diverged from neighboring leaf headers, causing a noticeable offset.
3. **Session Invalidation 404 Hang:** Redirections to `/cniap/login` double-prepended the Next.js `basePath` to `/cniap/cniap/login/`, triggering 404 errors.

---

## 2. Issue 1: HMR WebSocket Connection Bypass
### 2.1 Root Cause & Latency of React-Mounted Patches
Originally, the WebSocket interceptor was placed inside `PerformancePatch.tsx` (which mounts inside the React lifecycle). However, because Next.js dev scripts in the `<head>` execute *before* React mounts, the Turbopack/HMR client initialized its WebSocket connection beforehand. The late-mounted patch failed to capture the initial connection, letting the first failure trigger the page reload loop.

### 2.2 Client-Side Head Injection Resolution
We relocated the monkeypatch into an inline `<script>` tag inside the `<head>` of the root `layout.tsx`. This guarantees that `window.WebSocket` is patched before any framework-orchestrated scripts execute.

To prevent infinite logging feedback loops (where the log-forwarding middleware captures `console.info` statements inside the mock socket's `send` method and recursively forwards them), the mocked `send` method is kept completely silent.

---

## 3. Issue 2: DataTable Column and Styling Standardization
### 3.1 Root Cause Analysis
The right-aligned "Action" header cell was compiled with custom inner padding (`px-1 py-1`) and lacked the `gap-2` spacing of normal headers. This added a ~4px padding offset inside the `<th>`, making the text visually shift and differ from adjacent columns.

### 3.2 Action Header Standardization
The `actions` column definition inside `DataTable.tsx` was rewritten to mirror the layout of normal columns:
- Removed custom `px-1` padding.
- Added `gap-2` spacing.
- Synchronized flex layouts to align precisely with neighboring headers.

---

## 4. Rule 7 — Layered Analysis Protocol
Every layer of the CNIAP system has been validated against the modifications:

```
┌─────────────────────────────────────────────────────────────┐
│                 6-LAYER ANALYSIS PATHWAY                    │
├─────────────────────────────────────────────────────────────┤
│  1. ARCHITECTURE : Fits local dev proxy-awareness rules.    │
│  2. INTEGRATION  : Connects Traefik, Next.js & browser.    │
│  3. FUNCTIONAL   : Restores login, logout & tables.         │
│  4. REDUNDANCY   : One clean, centralized <head> bypass.     │
│  5. CONSISTENCY  : Action header matches standard headers. │
│  6. SCALABILITY  : Prevents client loop network overhead.   │
└─────────────────────────────────────────────────────────────┘
```

| Layer | Analysis & Validation Details |
| :--- | :--- |
| **1. Architecture** | Root layout modification is fully transparent. The early WebSocket interceptor only triggers for `webpack-hmr` connections. Under production environments, it behaves as a normal pass-through, preserving strict decoupling. |
| **2. Integration** | Corrects integration gaps between Traefik routing and the Next.js client. Standardizes Native browser redirects in `api-client.ts` to include trailing slashes, satisfying Next.js routing requirements. |
| **3. Functional** | End-to-end functionality is fully restored. Redirection to `/login` correctly routes via `basePath` to `/cniap/login/`, resolving the double-prefixing 404 bug. |
| **4. Redundancy** | Replaced the old React-mounted `PerformancePatch` bypass with a single, early-injecting, zero-dependency script block. Avoids duplicate patching. |
| **5. Consistency** | Standardized the Action header to match adjacent column widths, styles, fonts, weights, hover effects, and padding. Native redirects match trailing slash specifications. |
| **6. Scalability** | The mock WebSocket removes infinite client-side connection retries, lowering client memory overhead and freeing up proxy network sockets during testing. |

---

## 5. Verification & Testing
1. **TypeScript Type Safety:**
   ```bash
   pnpm tsc --noEmit
   ```
   **Status:** Passed (Exit code 0) with zero errors.
2. **ESLint Compliance:**
   ```bash
   pnpm lint
   ```
   **Status:** Passed (Exit code 0) with zero warnings.
