# Zero Trust Implementation & Internal API Security

> [!IMPORTANT]
> **Status**: Implemented (Phase 3)
> **Enforcement**: Strict (Production) / Permissive (Development if key missing)
> **Key Mechanism**: `X-API-Key` Header + Environment Variable `INTERNAL_API_KEY`

## Overview

The **CNIAP Enterprise** platform adopts a **Zero Trust Architecture (ZTA)** principles for all internal service-to-service communications. Unlike traditional castle-and-moat security where internal traffic is implicitly trusted, our architecture assumes **no trust** by default. Every request between the Backend, Rust Engine, and Go Engine is authenticated and validated.

## Core Components

### 1. Internal API Key (`INTERNAL_API_KEY`)
A high-entropy secret key is generated and shared securely across all internal services via environment variables (`.env`). This key is **never** exposed to the public internet or client-side code.

- **Storage**: `backend/.env`, `rust_engine/.env`, `go_engine/.env` (orchestrated via Docker Compose secrets in production).
- **Validation**:
    - **Minimum Length**: 32 characters (enforced by Pydantic in Backend).
    - **Complexity**: High entropy (random hex/base64).

### 2. Backend (FastAPI) Implementation
The backend acts as both a consumer (calling engines) and a provider (receiving callbacks).

*   **Location**: `app/core/security_internal.py`
*   **Dependency**: `verify_internal_api_key`
*   **Usage**: Applied to sensitive system endpoints like `/health/engines` and `/health/deep`.

```python
from app.core.security_internal import verify_internal_api_key

@app.get("/system/protected", dependencies=[Depends(verify_internal_api_key)])
async def sensitive_action():
    ...
```

### 3. Rust Engine Implementation
The Rust Engine (High-Performance Data Plane) enforces checks on its HTTP API.

*   **Middleware**: Custom `wrap_fn` in `main.rs`.
*   **Logic**: `rust_engine/src/security.rs`.
*   **Key Check**: Constant-time comparison (to prevent timing attacks).
*   **Response**: `403 Forbidden` if key is missing or invalid.

### 4. Go Engine Implementation
The Go Engine (Automation & Polling) enforces checks on its HTTP endpoints.

*   **Middleware**: `authMiddleware` in `main.go`.
*   **Health Check**: Secured on port `8091`.

## Future Roadmap: mTLS

While the Shared Secret (API Key) provides robust application-layer authentication, the next phase (Phase 5) will introduce **Mutual TLS (mTLS)** for:
1.  **Transport Encryption**: Ensuring no data is visible on the internal network.
2.  **Identity Verification**: Using x509 certificates to cryptographically prove service identity at the connection level.

This will replace or augment the API Key mechanism, providing "Defense in Depth".
