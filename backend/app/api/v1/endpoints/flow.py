"""
Flow Analytics API Endpoints.

[OWASP A09] All requests logged for audit.
Provides cached flow stats from Rust Engine for dashboard widgets.
"""

from typing import Any

from fastapi import APIRouter
from structlog import get_logger

from app.domains.analytics.services.flow_service import flow_service

logger = get_logger("app.api.flow")

router = APIRouter(prefix="/flow", tags=["Flow Analytics"])


@router.get("/stats")
async def get_flow_stats() -> dict[str, Any]:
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
async def get_top_talkers() -> dict[str, Any]:
    """
    Get cached top talkers from Rust Engine.

    Returns top N IP addresses by traffic volume.
    """
    logger.info("flow.toptalkers.request")
    return await flow_service.get_top_talkers()


@router.post("/control/start")
async def start_collectors(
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
        # [SECURITY] Return graceful error instead of 500
        return {"status": "error", "message": "Service unavailable"}


@router.post("/control/stop")
async def stop_collectors(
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
        # [SECURITY] Return graceful error instead of 500
        return {"status": "error", "message": "Service unavailable"}
