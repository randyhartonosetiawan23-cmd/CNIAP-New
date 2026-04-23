"""
Flow Analytics API Endpoints.

[OWASP A09] All requests logged for audit.
Provides cached flow stats from Rust Engine for dashboard widgets.
"""

from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from structlog import get_logger

from app.api.deps import CurrentUserDep, PermissionChecker
from app.domains.analytics.services.flow_service import flow_service
from app.domains.identity.models.auth_types_model import Permission

logger = get_logger("app.api.flow")

router = APIRouter(prefix="/flow", tags=["Flow Analytics"])


@router.get("/stats")
async def get_flow_stats(current_user: CurrentUserDep) -> dict[str, Any]:
    """
    Get cached flow statistics from Rust Engine.

    Returns real-time metrics cached in Redis:
    - flows_per_second
    - bytes_per_second
    - active_exporters
    - dropped_packets
    """
    logger.info("flow.stats.request")
    return await flow_service.get_collector_status()


@router.get("/toptalkers")
async def get_top_talkers(current_user: CurrentUserDep) -> dict[str, Any]:
    """
    Get cached top talkers from Rust Engine.

    Returns top N IP addresses by traffic volume.
    """
    logger.info("flow.toptalkers.request")
    return await flow_service.get_top_talkers()


@router.post(
    "/control/start",
    dependencies=[Depends(PermissionChecker(Permission.ANALYTICS_WRITE))],
)
async def start_collectors(
    current_user: CurrentUserDep,
    collector: str = "all",
) -> dict[str, Any]:
    """
    Send start command to Rust Engine collectors.

    Args:
        collector: "netflow", "sflow", "ipfix", or "all"
    """
    try:
        logger.info("flow.control.start", collector=collector)
        message_id = await flow_service.start_collector(collector=collector)
        return {"status": "sent", "message_id": message_id}
    except Exception:
        logger.exception("flow.control.start.error", collector=collector)
        raise HTTPException(
            status_code=503,
            detail="Flow collector service unavailable",
        ) from None


@router.post(
    "/control/stop",
    dependencies=[Depends(PermissionChecker(Permission.ANALYTICS_WRITE))],
)
async def stop_collectors(
    current_user: CurrentUserDep,
    collector: str = "all",
) -> dict[str, Any]:
    """
    Send stop command to Rust Engine collectors.
    """
    try:
        logger.info("flow.control.stop", collector=collector)
        message_id = await flow_service.stop_collector(collector=collector)
        return {"status": "sent", "message_id": message_id}
    except Exception:
        logger.exception("flow.control.stop.error", collector=collector)
        raise HTTPException(
            status_code=503,
            detail="Flow collector service unavailable",
        ) from None
