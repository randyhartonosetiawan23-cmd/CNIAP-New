"""
Grafana API Endpoints - CNIAP
Purpose: Backend API proxy for Grafana dashboard embedding and queries
Security: Authenticated, scope-guarded, audit logged
"""

from __future__ import annotations

from typing import Annotated, Any

import structlog
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from app.api.deps import CurrentUserDep
from app.core.config import settings
from app.domains.observability.services.grafana_client import grafana_client

logger = structlog.get_logger(__name__)

router = APIRouter(prefix="/grafana", tags=["Grafana Dashboards"])


# =============================================================================
# SCHEMAS
# =============================================================================


class GrafanaHealthResponse(BaseModel):
    status: str
    version: str | None = None
    database: str | None = None
    error: str | None = None


class DashboardInfo(BaseModel):
    uid: str
    title: str
    url: str | None = None
    folder_title: str | None = None
    tags: list[str] = []


class EmbedUrlResponse(BaseModel):
    url: str
    dashboard_uid: str
    kiosk_mode: bool = True


class AnnotationCreate(BaseModel):
    text: str
    tags: list[str] = ["cniap"]
    dashboard_uid: str | None = None
    panel_id: int | None = None


class AnnotationResponse(BaseModel):
    id: int | None = None
    message: str
    success: bool


# =============================================================================
# ENDPOINTS
# =============================================================================


@router.get(
    "/health",
    response_model=GrafanaHealthResponse,
    summary="Check Grafana API Health",
)
async def check_grafana_health(
    current_user: CurrentUserDep,
) -> GrafanaHealthResponse:
    """
    Check Grafana API connectivity and status.

    Returns server version and database status.
    """
    logger.info("grafana.health.check", user=current_user.username)
    result = await grafana_client.health_check()
    return GrafanaHealthResponse(**result)


@router.get(
    "/dashboards",
    response_model=list[DashboardInfo],
    summary="List Available Dashboards",
)
async def list_dashboards(
    current_user: CurrentUserDep,
    folder_id: Annotated[int | None, Query(description="Filter by folder ID")] = None,
) -> list[DashboardInfo]:
    """
    List all available Grafana dashboards.

    Optionally filter by folder.
    """
    logger.info("grafana.dashboards.list", user=current_user.username)

    dashboards = await grafana_client.get_dashboards(folder_id=folder_id)

    return [
        DashboardInfo(
            uid=d.get("uid", ""),
            title=d.get("title", "Unknown"),
            url=d.get("url"),
            folder_title=d.get("folderTitle"),
            tags=d.get("tags", []),
        )
        for d in dashboards
    ]


@router.get(
    "/dashboards/{uid}",
    summary="Get Dashboard Details",
)
async def get_dashboard(
    uid: str,
    current_user: CurrentUserDep,
) -> dict[str, Any]:
    """
    Get detailed dashboard information by UID.
    """
    logger.info("grafana.dashboard.get", uid=uid, user=current_user.username)

    dashboard = await grafana_client.get_dashboard_by_uid(uid)
    if not dashboard:
        raise HTTPException(status_code=404, detail="Dashboard not found")

    return dashboard


@router.get(
    "/embed",
    response_model=EmbedUrlResponse,
    summary="Get Embeddable Dashboard URL",
)
async def get_embed_url(
    current_user: CurrentUserDep,
    dashboard_uid: Annotated[
        str | None, Query(description="Dashboard UID (defaults to campus-overview)")
    ] = None,
    panel_id: Annotated[
        int | None, Query(description="Specific panel to embed")
    ] = None,
    from_ts: Annotated[int | None, Query(description="Start timestamp (ms)")] = None,
    to_ts: Annotated[int | None, Query(description="End timestamp (ms)")] = None,
) -> EmbedUrlResponse:
    """
    Generate embeddable dashboard URL with kiosk mode.

    Use this for iframe embedding in CNIAP frontend.
    """
    if not settings.GRAFANA_EMBED_ENABLED:
        raise HTTPException(
            status_code=403,
            detail="Dashboard embedding is disabled",
        )

    uid = dashboard_uid or settings.GRAFANA_DEFAULT_DASHBOARD_UID

    logger.info(
        "grafana.embed.generate",
        uid=uid,
        user=current_user.username,
    )

    url = grafana_client.get_embed_url(
        dashboard_uid=uid,
        panel_id=panel_id,
        from_ts=from_ts,
        to_ts=to_ts,
        kiosk=True,
    )

    return EmbedUrlResponse(
        url=url,
        dashboard_uid=uid,
        kiosk_mode=True,
    )


@router.post(
    "/annotations",
    response_model=AnnotationResponse,
    summary="Create Dashboard Annotation",
)
async def create_annotation(
    data: AnnotationCreate,
    current_user: CurrentUserDep,
) -> AnnotationResponse:
    """
    Create annotation on Grafana dashboard.

    Useful for marking events like:
    - Policy changes
    - RADIUS failures
    - Security incidents
    """
    logger.info(
        "grafana.annotation.create",
        text=data.text[:50],
        user=current_user.username,
    )

    result = await grafana_client.create_annotation(
        text=data.text,
        tags=data.tags,
        dashboard_uid=data.dashboard_uid,
        panel_id=data.panel_id,
    )

    if result and result.get("id"):
        return AnnotationResponse(
            id=result["id"],
            message="Annotation created successfully",
            success=True,
        )

    return AnnotationResponse(
        message="Failed to create annotation",
        success=False,
    )


@router.get(
    "/datasources",
    summary="List Data Sources",
)
async def list_datasources(
    current_user: CurrentUserDep,
) -> list[dict[str, Any]]:
    """
    List configured Grafana data sources.

    Returns datasource name, type, and UID.
    """
    logger.info("grafana.datasources.list", user=current_user.username)

    datasources = await grafana_client.get_datasources()

    return [
        {
            "uid": ds.get("uid"),
            "name": ds.get("name"),
            "type": ds.get("type"),
            "database": ds.get("database"),
        }
        for ds in datasources
    ]
