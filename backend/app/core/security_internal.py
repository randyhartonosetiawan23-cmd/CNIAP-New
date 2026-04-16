"""
Internal Security Utilities - CNIAP Enterprise
Zero Trust & Service-to-Service Authentication Helpers.

SECURITY BEHAVIOR:
- If INTERNAL_API_KEY is set: strict verification required.
- If INTERNAL_API_KEY is not set: all requests blocked (security misconfiguration).
"""

from fastapi import HTTPException, Security, status
from fastapi.security import APIKeyHeader
from structlog import get_logger

from app.core.config import settings

logger = get_logger("security.internal")

# Define the API Key Header scheme
api_key_header = APIKeyHeader(name=settings.API_KEY_HEADER, auto_error=False)


async def verify_internal_api_key(
    api_key: str = Security(api_key_header),
) -> str:
    """
    Dependency to verify the Internal API Key for service-to-service communication.

    Usage:
        @app.get("/sensitive", dependencies=[Depends(verify_internal_api_key)])
        def sensitive_route(): ...

    Raises:
        HTTPException: If key is missing, invalid, or not configured.
    """
    if not settings.INTERNAL_API_KEY:
        # INTERNAL_API_KEY must be configured for secure operation
        logger.error(
            "security.internal_key_missing",
            msg="INTERNAL_API_KEY not configured! Set it in environment.",
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Server configuration error: INTERNAL_API_KEY not set.",
        )

    if not api_key:
        logger.warning("security.internal_access_denied", reason="missing_key")
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Internal authentication credentials missing.",
        )

    # Constant time comparison to prevent timing attacks
    from secrets import compare_digest

    if not compare_digest(api_key, settings.INTERNAL_API_KEY.get_secret_value()):
        logger.warning("security.internal_access_denied", reason="invalid_key")
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid authentication credentials.",
        )

    return api_key
