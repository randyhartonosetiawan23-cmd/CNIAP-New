"""
Global Exception Handlers.

Standardizes error responses across the API.
Features:
- JSON formatted errors
- Production detail masking
- Request ID correlation
"""

import structlog
from fastapi import HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.core.config import settings
from app.core.responses import StandardJSONResponse

logger = structlog.get_logger()


async def http_exception_handler(request: Request, exc: HTTPException) -> JSONResponse:
    """
    Standardize HTTP exceptions for the API.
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
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    """
    Standardize validation errors (422) for the API.
    """
    return StandardJSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        message="Validation Error",
        meta={
            "code": 422,
            "type": "validation_error",
            "details": exc.errors(),
        },
    )


async def global_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """
    Catch-all for unhandled exceptions (500).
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
