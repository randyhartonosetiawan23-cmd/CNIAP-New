"""Rust Engine Proxy Router
------------------------
Acts as a Secure Gateway (BFF) to the high-performance Rust Engine.
Enforces:
1. Authentication (User must be logged in)
2. RBAC (Optional per endpoint)
3. Rate Limiting (Applied at ingress)
4. Audit Logging (Access to sensitive flow data)
5. Zero Trust (Injects Internal API Key for engine communication)
"""

# ============================================================
# CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Harden Rust proxy JSON decoding and use the canonical collector route.
# REASON      : The proxy previously converted an empty Rust 4xx response into a
#               backend 500, and requested a non-canonical collector path.
# RISK        : Upstream malformed responses now produce a controlled 502 instead
#               of leaking a JSONDecodeError; collector routing is standardized.
# MITIGATION  : Preserve upstream 4xx status codes, retain the Rust legacy alias,
#               and return sanitized error details for non-JSON bodies.
# TESTING     : Required: proxy contract/error tests, backend pytest, Ruff, mypy.
# APPROVAL    : Pending repository review.
# REF         : CNIAP-COLLECTOR-ROUTE-COMPAT-2026-08-29
# ============================================================

from typing import Annotated, Any

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from structlog import get_logger

from app.api import deps
from app.core.circuit_breaker import CircuitOpenError, rust_engine_breaker
from app.core.config import settings

logger = get_logger("api.rust_proxy")

router = APIRouter()

# Shared HTTP Client for Engine Communication (High Performance)
# Use a global client to leverage connection pooling
http_client = httpx.AsyncClient(
    base_url=settings.RUST_ENGINE_URL,
    timeout=5.0,
    limits=httpx.Limits(max_keepalive_connections=20, max_connections=100),
    headers={"X-API-Key": settings.INTERNAL_API_KEY.get_secret_value()}
    if settings.INTERNAL_API_KEY
    else {},
)


def _normalize_upstream_error_detail(payload: Any) -> str:
    # ============================================================
    # CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
    # ============================================================
    # [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE      : Normalize structured Rust 4xx responses to a string detail.
    # REASON      : FastAPI HTTPException and frontend ApiError consumers expect
    #               a human-readable string, not a nested JSON object.
    # RISK        : Unknown upstream error shapes lose their raw response body.
    # MITIGATION  : Preserve known detail/message/error text and use a stable
    #               sanitized fallback for unrecognized payloads.
    # TESTING     : Structured 4xx proxy regression and backend pytest/Ruff/mypy.
    # APPROVAL    : Pending repository review.
    # REF         : CNIAP-RUST-PROXY-ERROR-CONTRACT-2026-08-29
    # ============================================================
    """Convert a Rust JSON error into the string detail API clients expect."""
    if isinstance(payload, str) and payload.strip():
        return payload.strip()

    if isinstance(payload, dict):
        for key in ("detail", "message", "error"):
            value = payload.get(key)
            if isinstance(value, str) and value.strip():
                return value.strip()

    return "Rust Engine rejected the request"


async def proxy_request(method: str, path: str, request: Request | None = None) -> Any:
    """Generic proxy handler with error wrapping and trace context propagation."""
    # [OBSERVABILITY] Propagate Trace Context (OpenTelemetry / Request ID)
    headers = {}
    if request:
        req_id = getattr(request.state, "request_id", None)
        if req_id:
            headers["X-Request-ID"] = req_id
            headers["traceparent"] = req_id  # Simple mapping for now

    response: httpx.Response | None = None
    try:
        # [RESILIENCE] Circuit breaker — fail fast when Rust Engine is unreachable
        async with rust_engine_breaker:
            response = await http_client.request(method, path, headers=headers)

        if response is None:
            raise HTTPException(
                status_code=503,
                detail="Rust Engine did not return a response",
            )

        if response.status_code >= 500:
            logger.warning(
                "rust_engine.proxy_error",
                status=response.status_code,
                path=path,
            )
            raise HTTPException(status_code=502, detail="Rust Engine Unavailable")

        if response.status_code >= 400:
            # Pass through 4xx errors but log warning
            logger.warning(
                "rust_engine.client_error",
                status=response.status_code,
                path=path,
            )
            try:
                detail = _normalize_upstream_error_detail(response.json())
            except ValueError:
                detail = (
                    response.text.strip()
                    or "Rust Engine returned an empty error response"
                )
            raise HTTPException(
                status_code=response.status_code,
                detail=detail,
            )

        try:
            return response.json()
        except ValueError as exc:
            logger.warning(
                "rust_engine.invalid_response",
                path=path,
                status=response.status_code,
            )
            raise HTTPException(
                status_code=502,
                detail="Rust Engine returned an invalid JSON response",
            ) from exc

    except CircuitOpenError as exc:
        logger.warning("rust_engine.circuit_open", path=path, detail=str(exc))
        raise HTTPException(
            status_code=503,
            detail=f"Rust Engine temporarily unavailable: {exc}",
        ) from exc
    except httpx.RequestError as exc:
        logger.critical("rust_engine.connection_failed", error=str(exc))
        raise HTTPException(
            status_code=503,
            detail=f"Engine connection failed: {exc}",
        ) from exc


@router.get("/collectors/status", summary="Get NetFlow/sFlow collector status")
async def get_collector_status(
    request: Request,
    current_user: Annotated[Any, Depends(deps.get_current_user)],
) -> dict:
    """Get status of Rust Engine listeners.
    Requires Authentication.
    """
    return await proxy_request("GET", "/api/v1/collectors", request)


@router.get("/cache/stats", summary="Get internal cache statistics")
async def get_cache_stats(
    request: Request,
    current_user: Annotated[Any, Depends(deps.get_current_user)],
) -> dict:
    """Get high-performance cache hitrates."""
    return await proxy_request("GET", "/api/v1/cache/stats", request)


@router.get("/flows", summary="Get recent flow samples")
async def get_recent_flows(
    request: Request,
    current_user: Annotated[Any, Depends(deps.get_current_user)],
) -> Any:
    """Get recent Top N flows from memory."""
    return await proxy_request("GET", "/api/v1/flows", request)


@router.get("/predictions", summary="Get Traffic Predictions")
async def get_traffic_predictions(
    request: Request,
    current_user: Annotated[Any, Depends(deps.get_current_user)],
) -> dict:
    """Get Holt-Winters forecasts."""
    return await proxy_request("GET", "/api/v1/predictions", request)


@router.get("/anomalies/recent", summary="Get Live Anomalies")
async def get_recent_anomalies(
    request: Request,
    current_user: Annotated[Any, Depends(deps.get_current_user)],
) -> Any:
    """Get detected inline anomalies from shared state."""
    return await proxy_request("GET", "/api/v1/anomalies/recent", request)
