"""
Dashboard Configuration API Endpoints.

Allows users to create, read, update, delete their dashboard configurations.
"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field
from structlog import get_logger

from app.api.deps import CurrentUserDep, SessionDep
from app.domains.analytics.services.dashboard_service import dashboard_service

router = APIRouter()
logger = get_logger("api.dashboard")


# =============================================================================
# SCHEMAS
# =============================================================================


class WidgetConfig(BaseModel):
    """Widget configuration schema."""

    id: str
    type: str
    title: str
    x: int = 0
    y: int = 0
    w: int = 4
    h: int = 4
    config: dict[str, Any] = Field(default_factory=dict)


class DashboardCreate(BaseModel):
    """Create dashboard request."""

    name: str = Field(max_length=100)
    description: str | None = Field(default=None, max_length=255)
    widgets: list[WidgetConfig] | None = None
    layout: dict[str, Any] | None = None
    is_default: bool = False


class DashboardUpdate(BaseModel):
    """Update dashboard request."""

    name: str | None = Field(default=None, max_length=100)
    description: str | None = Field(default=None, max_length=255)
    widgets: list[WidgetConfig] | None = None
    layout: dict[str, Any] | None = None
    is_default: bool | None = None


class DashboardResponse(BaseModel):
    """Dashboard response."""

    id: int
    name: str
    description: str | None
    widgets: list[dict[str, Any]]
    layout: dict[str, Any]
    is_default: bool
    is_shared: bool
    version: int


# =============================================================================
# ENDPOINTS
# =============================================================================


@router.get("/configs", summary="List User Dashboards")
async def list_dashboards(
    session: SessionDep,
    current_user: CurrentUserDep,
) -> dict[str, Any]:
    """
    Get all dashboard configurations for the current user.
    """
    dashboards = await dashboard_service.get_user_dashboards(
        session, int(current_user.id or 0)
    )
    return {
        "status": "success",
        "data": [
            DashboardResponse(
                id=d.id,
                name=d.name,
                description=d.description,
                widgets=d.widgets,
                layout=d.layout,
                is_default=d.is_default,
                is_shared=d.is_shared,
                version=d.version,
            )
            for d in dashboards
        ],
    }


@router.get("/configs/{dashboard_id}", summary="Get Dashboard by ID")
async def get_dashboard(
    session: SessionDep,
    current_user: CurrentUserDep,
    dashboard_id: int,
) -> dict[str, Any]:
    """
    Get a specific dashboard configuration.
    """
    dashboard = await dashboard_service.get_dashboard(
        session, dashboard_id, current_user.id
    )
    if not dashboard:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Dashboard not found",
        )
    return {
        "status": "success",
        "data": DashboardResponse(
            id=dashboard.id,
            name=dashboard.name,
            description=dashboard.description,
            widgets=dashboard.widgets,
            layout=dashboard.layout,
            is_default=dashboard.is_default,
            is_shared=dashboard.is_shared,
            version=dashboard.version,
        ),
    }


@router.post(
    "/configs", summary="Create Dashboard", status_code=status.HTTP_201_CREATED
)
async def create_dashboard(
    session: SessionDep,
    current_user: CurrentUserDep,
    data: DashboardCreate,
) -> dict[str, Any]:
    """
    Create a new dashboard configuration.
    """
    widgets_data = None
    if data.widgets:
        widgets_data = [w.model_dump() for w in data.widgets]

    if not current_user.id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="User ID not found"
        )
    dashboard = await dashboard_service.create_dashboard(
        session,
        user_id=current_user.id,
        name=data.name,
        description=data.description,
        widgets=widgets_data,
        layout=data.layout,
        is_default=data.is_default,
    )
    return {
        "status": "success",
        "message": "Dashboard created successfully",
        "data": {"id": dashboard.id, "name": dashboard.name},
    }


@router.put("/configs/{dashboard_id}", summary="Update Dashboard")
async def update_dashboard(
    session: SessionDep,
    current_user: CurrentUserDep,
    dashboard_id: int,
    data: DashboardUpdate,
) -> dict[str, Any]:
    """
    Update an existing dashboard configuration.
    """
    widgets_data = None
    if data.widgets is not None:
        widgets_data = [w.model_dump() for w in data.widgets]

    if not current_user.id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="User ID not found"
        )
    dashboard = await dashboard_service.update_dashboard(
        session,
        dashboard_id=dashboard_id,
        user_id=current_user.id,
        name=data.name,
        description=data.description,
        widgets=widgets_data,
        layout=data.layout,
        is_default=data.is_default,
    )
    if not dashboard:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Dashboard not found",
        )
    return {
        "status": "success",
        "message": "Dashboard updated successfully",
        "data": {"id": dashboard.id, "version": dashboard.version},
    }


@router.delete("/configs/{dashboard_id}", summary="Delete Dashboard")
async def delete_dashboard(
    session: SessionDep,
    current_user: CurrentUserDep,
    dashboard_id: int,
) -> dict[str, Any]:
    """
    Delete a dashboard configuration.
    """
    if not current_user.id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="User ID not found"
        )
    success = await dashboard_service.delete_dashboard(
        session,
        dashboard_id,
        current_user.id,  # type: ignore[arg-type]
    )
    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Dashboard not found",
        )
    return {
        "status": "success",
        "message": "Dashboard deleted successfully",
    }


@router.get("/widgets", summary="Get Available Widget Types")
async def get_widget_types() -> dict[str, Any]:
    """
    Get list of available widget types that can be added to dashboards.
    """
    return {
        "status": "success",
        "data": dashboard_service.get_available_widgets(),
    }


# =============================================================================
# WIDGET DATA ENDPOINTS
# =============================================================================


# =============================================================================
# WIDGET DATA ENDPOINTS
# =============================================================================


@router.get("/data/summary", summary="Executive Summary")
async def get_executive_summary(
    session: SessionDep,
) -> dict[str, Any]:
    """
    Get executive dashboard summary with key metrics.
    [PERF] Cached for 60 seconds.
    """
    try:
        from app.core.cache import cache
        from app.domains.analytics.services.widget_data_service import (
            widget_data_service,
        )

        cache_key = "dashboard:summary"
        cached_data = await cache.get(cache_key)
        if cached_data:
            return {"status": "success", "data": cached_data}

        data = await widget_data_service.get_executive_summary(session)
        result = data.model_dump()

        await cache.set(cache_key, result, ttl=60)
        return {"status": "success", "data": result}
    except Exception as e:
        # [SECURITY] Return empty data instead of 500 error
        logger.exception("dashboard.executive_summary.failed", error=str(e))
        return {"status": "success", "data": {}}


@router.get("/data/active-users", summary="Active Users Widget")
async def get_active_users_widget(
    session: SessionDep,
) -> dict[str, Any]:
    """
    Get active users widget data.
    [PERF] Cached for 60 seconds.
    """
    try:
        from app.core.cache import cache
        from app.domains.analytics.services.widget_data_service import (
            widget_data_service,
        )

        cache_key = "dashboard:active_users"
        cached_data = await cache.get(cache_key)
        if cached_data:
            return {"status": "success", "data": cached_data}

        data = await widget_data_service.get_active_users_widget(session)
        result = data.model_dump()

        await cache.set(cache_key, result, ttl=60)
        return {"status": "success", "data": result}
    except Exception as e:
        # [SECURITY] Return empty data instead of 500 error
        logger.exception("dashboard.active_users.failed", error=str(e))
        return {"status": "success", "data": {}}


@router.get("/data/sessions", summary="Sessions Widget")
async def get_sessions_widget(
    session: SessionDep,
) -> dict[str, Any]:
    """
    Get sessions widget data.
    [PERF] Cached for 60 seconds.
    """
    try:
        from app.core.cache import cache
        from app.domains.analytics.services.widget_data_service import (
            widget_data_service,
        )

        cache_key = "dashboard:sessions"
        cached_data = await cache.get(cache_key)
        if cached_data:
            return {"status": "success", "data": cached_data}

        data = await widget_data_service.get_sessions_widget(session)
        result = data.model_dump()

        await cache.set(cache_key, result, ttl=60)
        return {"status": "success", "data": result}
    except Exception as e:
        # [SECURITY] Return empty data instead of 500 error
        logger.exception("dashboard.sessions.failed", error=str(e))
        return {"status": "success", "data": {}}


@router.get("/data/bandwidth", summary="Bandwidth Widget")
async def get_bandwidth_widget(
    session: SessionDep,
) -> dict[str, Any]:
    """
    Get bandwidth usage widget data.
    [PERF] Cached for 60 seconds.
    """
    try:
        from app.core.cache import cache
        from app.domains.analytics.services.widget_data_service import (
            widget_data_service,
        )

        cache_key = "dashboard:bandwidth"
        cached_data = await cache.get(cache_key)
        if cached_data:
            return {"status": "success", "data": cached_data}

        data = await widget_data_service.get_bandwidth_widget(session)
        result = data.model_dump()

        await cache.set(cache_key, result, ttl=60)
        return {"status": "success", "data": result}
    except Exception as e:
        # [SECURITY] Return empty data instead of 500 error
        logger.exception("dashboard.bandwidth.failed", error=str(e))
        return {"status": "success", "data": {}}


@router.get("/data/auth-stats", summary="Authentication Stats Widget")
async def get_auth_stats_widget(
    session: SessionDep,
) -> dict[str, Any]:
    """
    Get authentication statistics widget data.
    [PERF] Cached for 60 seconds.
    """
    try:
        from app.core.cache import cache
        from app.domains.analytics.services.widget_data_service import (
            widget_data_service,
        )

        cache_key = "dashboard:auth_stats"
        cached_data = await cache.get(cache_key)
        if cached_data:
            return {"status": "success", "data": cached_data}

        data = await widget_data_service.get_auth_stats_widget(session)
        result = data.model_dump()

        await cache.set(cache_key, result, ttl=60)
        return {"status": "success", "data": result}
    except Exception as e:
        # [SECURITY] Return empty data instead of 500 error
        logger.exception("dashboard.auth_stats.failed", error=str(e))
        return {"status": "success", "data": {}}


@router.get("/data/resource-trends", summary="Resource Trends Widget")
async def get_resource_trends(
    session: SessionDep,
) -> dict[str, Any]:
    """
    Get global resource trends (CPU/Memory).
    [PERF] Cached for 60 seconds.
    """
    try:
        from app.core.cache import cache
        from app.domains.analytics.services.widget_data_service import (
            widget_data_service,
        )

        cache_key = "dashboard:resource_trends_final"
        cached_data = await cache.get(cache_key)
        if cached_data:
            return {"status": "success", "data": cached_data}

        data = await widget_data_service.get_global_resource_trends(session)
        await cache.set(cache_key, data, ttl=60)
        return {"status": "success", "data": data}
    except Exception as e:
        logger.exception("dashboard.resource_trends.failed", error=str(e))
        return {"status": "success", "data": {"cpu": [], "memory": []}}


@router.get("/data/traffic", summary="Traffic Series Widget")
async def get_traffic_widget(
    session: SessionDep,
) -> dict[str, Any]:
    """
    Get traffic time series widget data.
    [PERF] Cached for 60 seconds.
    """
    try:
        from app.core.cache import cache
        from app.domains.analytics.services.widget_data_service import (
            widget_data_service,
        )

        cache_key = "dashboard:traffic"
        cached_data = await cache.get(cache_key)
        if cached_data:
            return {"status": "success", "data": cached_data}

        data = await widget_data_service.get_traffic_series_widget(session)
        result = data.model_dump()

        await cache.set(cache_key, result, ttl=60)
        return {"status": "success", "data": result}
    except Exception as e:
        logger.exception("dashboard.traffic_widget.failed", error=str(e))
        return {"status": "success", "data": {}}
