"""Global Exception Handlers & Domain Exceptions.

Standardizes error responses across the API.
Features:
- JSON formatted errors
- Production detail masking
- Request ID correlation
- Domain-specific exceptions (no HTTP coupling in service layer)
"""

from typing import TYPE_CHECKING

import structlog
from fastapi import HTTPException, Request, status

from app.core.config import settings
from app.core.responses import StandardJSONResponse

if TYPE_CHECKING:
    from fastapi.exceptions import RequestValidationError
    from fastapi.responses import JSONResponse

logger = structlog.get_logger()


# =============================================================================
# DOMAIN EXCEPTIONS (service layer — no HTTP dependency)
# =============================================================================


class DomainError(Exception):
    """Base exception for all domain/business logic errors."""

    def __init__(self, message: str = "An error occurred") -> None:
        self.message = message
        super().__init__(message)


class AuthenticationError(DomainError):
    """Raised when authentication fails (bad credentials, inactive user, etc.)."""

    def __init__(self, message: str = "Invalid credentials") -> None:
        super().__init__(message)


class RateLimitExceeded(DomainError):
    """Raised when a client exceeds the allowed request rate."""

    def __init__(self, retry_after_seconds: int) -> None:
        self.retry_after_seconds = retry_after_seconds
        super().__init__(
            f"Too many failed login attempts. Try again in {retry_after_seconds} seconds.",
        )


class IPAccessDenied(DomainError):
    """Raised when an IP address is blacklisted or not whitelisted."""

    def __init__(self, message: str = "Access denied from this IP address.") -> None:
        super().__init__(message)


class EntityNotFoundError(DomainError):
    """Raised when a requested entity does not exist."""

    def __init__(self, entity: str = "Resource", entity_id: str = "") -> None:
        detail = (
            f"{entity} not found"
            if not entity_id
            else f"{entity} {entity_id} not found"
        )
        super().__init__(detail)


async def http_exception_handler(request: Request, exc: HTTPException) -> JSONResponse:
    """Standardize HTTP exceptions for the API.
    """
    return StandardJSONResponse(
        status_code=exc.status_code,
        message=str(exc.detail),
        meta={
            "code": exc.status_code,
            "type": "http_error",
        },
    )


async def validation_exception_handler(
    request: Request,
    exc: RequestValidationError,
) -> JSONResponse:
    """Standardize validation errors (422) for the API.
    """
    # [DIAGNOSTIC] Log validation errors to backend for debugging 422 issues
    logger.warning(
        "validation_error",
        path=request.url.path,
        method=request.method,
        errors=exc.errors(),
    )
    return StandardJSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        message="Validation Error",
        meta={
            "code": 422,
            "type": "validation_error",
            "details": exc.errors(),
        },
    )


async def domain_error_handler(request: Request, exc: DomainError) -> JSONResponse:
    """Map domain exceptions to HTTP responses."""
    if isinstance(exc, RateLimitExceeded):
        return StandardJSONResponse(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            message=exc.message,
            meta={
                "code": 429,
                "type": "rate_limit",
                "retry_after_seconds": exc.retry_after_seconds,
            },
        )
    if isinstance(exc, IPAccessDenied):
        return StandardJSONResponse(
            status_code=status.HTTP_403_FORBIDDEN,
            message=exc.message,
            meta={"code": 403, "type": "ip_blocked"},
        )
    if isinstance(exc, AuthenticationError):
        return StandardJSONResponse(
            status_code=status.HTTP_401_UNAUTHORIZED,
            message=exc.message,
            meta={"code": 401, "type": "authentication_error"},
        )
    if isinstance(exc, EntityNotFoundError):
        return StandardJSONResponse(
            status_code=status.HTTP_404_NOT_FOUND,
            message=exc.message,
            meta={"code": 404, "type": "not_found"},
        )
    # Fallback for any DomainError subclass
    return StandardJSONResponse(
        status_code=status.HTTP_400_BAD_REQUEST,
        message=exc.message,
        meta={"code": 400, "type": "domain_error"},
    )


async def global_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Catch-all for unhandled exceptions (500).
    Masks details in production to prevent information leakage.
    """
    # Unique ID for correlation (if request_id middleware adds it, use it)
    request_id = getattr(request.state, "request_id", "unknown")

    logger.exception(
        "global.exception.unhandled",
        path=request.url.path,
        method=request.method,
        request_id=request_id,
        error=str(exc),
    )

    if settings.is_dev or settings.is_prod is False:
        # Dev/Test: Return details
        message = str(exc)
        meta = {"type": "internal_server_error", "code": 500, "request_id": request_id}
    else:
        # Prod: Mask details
        message = "Internal Server Error"
        meta = {"type": "internal_server_error", "code": 500, "request_id": request_id}

    return StandardJSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        message=message,
        meta=meta,
    )
