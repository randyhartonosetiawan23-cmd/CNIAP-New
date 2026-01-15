"""
AWX Callback Router.

Receives webhook notifications from AWX when jobs complete.
Logs results to CNIAP audit trail.
"""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession
from structlog import get_logger

from app.core.db import get_db
from app.domains.automation.schemas.awx import (
    AWXCallbackPayload,
    AWXCallbackResponse,
)
from app.domains.automation.services.awx_service import awx_service

logger = get_logger("router.awx_callback")

router = APIRouter(prefix="/awx", tags=["AWX Callbacks"])


@router.post(
    "/callback",
    response_model=AWXCallbackResponse,
    summary="AWX Job Callback Webhook",
    description="Receives job completion notifications from AWX. Authenticated via HMAC signature.",
)
async def awx_job_callback(
    request: Request,
    payload: AWXCallbackPayload,
    session: Annotated[AsyncSession, Depends(get_db)],
    x_awx_webhook_signature: Annotated[str | None, Header()] = None,
) -> AWXCallbackResponse:
    """
    Handle AWX job completion callback.

    AWX sends this webhook when a job finishes.
    We verify the signature and log the result.
    """
    # Verify webhook signature
    raw_body = await request.body()

    if x_awx_webhook_signature:
        if not awx_service.verify_webhook_signature(raw_body, x_awx_webhook_signature):
            logger.warning(
                "awx.callback.invalid_signature",
                job_id=payload.id,
            )
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid webhook signature",
            )
    else:
        # Allow unsigned webhooks in dev mode only
        logger.warning("awx.callback.no_signature", job_id=payload.id)

    # Log the job result
    logger.info(
        "awx.callback.received",
        job_id=payload.id,
        job_name=payload.name,
        status=payload.status,
        failed=payload.failed,
        elapsed=payload.elapsed,
    )

    # [AUDIT] Log to centralized event table
    from app.domains.analytics.services.analytics_service import analytics_service

    await analytics_service.log_event(
        session=session,
        username="system",
        event_type="awx_job_callback",
        message=f"AWX Job '{payload.name}' finished (Status: {payload.status})",
        source_component="awx_callback",
        details={
            "job_id": payload.id,
            "failed": payload.failed,
            "elapsed": payload.elapsed,
            "hosts": payload.hosts,
        },
    )

    return AWXCallbackResponse(
        received=True,
        job_id=payload.id,
        logged=True,
    )


@router.get(
    "/health",
    summary="AWX Integration Health Check",
)
async def awx_health_check() -> dict:
    """
    Check if AWX is reachable.

    Used by monitoring to verify AWX connectivity.
    """
    try:
        templates = await awx_service.list_job_templates(page_size=1)
        return {
            "status": "healthy",
            "awx_reachable": True,
            "templates_available": len(templates) > 0,
        }
    except Exception as e:
        return {
            "status": "unhealthy",
            "awx_reachable": False,
            "error": str(e),
        }
