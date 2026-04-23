"""
Dashboard Configuration API Endpoints.

Allows users to create, read, update, delete their dashboard configurations.
"""

from datetime import UTC, datetime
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
        session,
        int(current_user.id or 0),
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
        session,
        dashboard_id,
        current_user.id,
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
    "/configs",
    summary="Create Dashboard",
    status_code=status.HTTP_201_CREATED,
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
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User ID not found",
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
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User ID not found",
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
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User ID not found",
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


@router.get("/data/sessions-summary", summary="Sessions Summary Widget")
async def get_sessions_summary(
    session: SessionDep,
) -> dict[str, Any]:
    """
    Get sessions summary with distribution breakdown.
    [PERF] Cached for 15 seconds.
    """
    try:
        from app.core.cache import cache
        from app.domains.analytics.services.widget_data_service import (
            widget_data_service,
        )

        cache_key = "dashboard:sessions_summary"
        cached_data = await cache.get(cache_key)
        if cached_data:
            return {"status": "success", "data": cached_data}

        data = await widget_data_service.get_sessions_summary(session)
        await cache.set(cache_key, data, ttl=15)
        return {"status": "success", "data": data}
    except Exception as e:
        logger.exception("dashboard.sessions_summary.failed", error=str(e))
        return {
            "status": "success",
            "data": {
                "total_active": 0,
                "peak_today": 0,
                "avg_duration_minutes": 0,
                "trend_percentage": 0,
                "by_type": {"wifi": 0, "wired": 0, "vpn": 0},
                "by_location": [],
            },
        }


@router.get("/data/quick-stats", summary="Quick Stats Widget")
async def get_quick_stats(
    session: SessionDep,
) -> dict[str, Any]:
    """
    Get quick stats with sparklines.
    [PERF] Cached for 30 seconds.
    """
    try:
        from app.core.cache import cache
        from app.domains.analytics.services.widget_data_service import (
            widget_data_service,
        )

        cache_key = "dashboard:quick_stats"
        cached_data = await cache.get(cache_key)
        if cached_data:
            return {"status": "success", "data": cached_data}

        data = await widget_data_service.get_quick_stats(session)
        await cache.set(cache_key, data, ttl=30)
        return {"status": "success", "data": data}
    except Exception as e:
        logger.exception("dashboard.quick_stats.failed", error=str(e))
        return {
            "status": "success",
            "data": {
                "stats": [
                    {
                        "id": "users",
                        "label": "Active Users",
                        "value": "0",
                        "trend": 0,
                        "icon": "users",
                        "color": "primary",
                    },
                    {
                        "id": "bandwidth",
                        "label": "Bandwidth",
                        "value": "0 MB",
                        "trend": 0,
                        "icon": "network",
                        "color": "info",
                    },
                    {
                        "id": "threats",
                        "label": "Threats",
                        "value": "0",
                        "trend": 0,
                        "icon": "shield",
                        "color": "danger",
                    },
                    {
                        "id": "uptime",
                        "label": "Uptime",
                        "value": "100%",
                        "trend": 0,
                        "icon": "server",
                        "color": "success",
                    },
                ],
                "last_updated": "",
            },
        }


@router.get("/data/alerts-feed", summary="Alerts Feed Widget")
async def get_alerts_feed(
    session: SessionDep,
) -> dict[str, Any]:
    """
    Get real-time alerts feed.
    [PERF] Cached for 10 seconds.
    """
    try:
        from app.core.cache import cache
        from app.domains.analytics.services.widget_data_service import (
            widget_data_service,
        )

        cache_key = "dashboard:alerts_feed"
        cached_data = await cache.get(cache_key)
        if cached_data:
            return {"status": "success", "data": cached_data}

        data = await widget_data_service.get_alerts_feed(session)
        await cache.set(cache_key, data, ttl=10)
        return {"status": "success", "data": data}
    except Exception as e:
        logger.exception("dashboard.alerts_feed.failed", error=str(e))
        return {
            "status": "success",
            "data": {
                "alerts": [],
                "summary": {"critical": 0, "warning": 0, "info": 0},
            },
        }


@router.get("/data/system-health", summary="System Health Widget")
async def get_system_health(
    session: SessionDep,
) -> dict[str, Any]:
    """
    Get consolidated system health status.
    [PERF] Cached for 30 seconds.
    """
    try:
        from app.core.cache import cache
        from app.domains.analytics.services.widget_data_service import (
            widget_data_service,
        )

        cache_key = "dashboard:system_health"
        cached_data = await cache.get(cache_key)
        if cached_data:
            return {"status": "success", "data": cached_data}

        data = await widget_data_service.get_system_health(session)
        await cache.set(cache_key, data, ttl=30)
        return {"status": "success", "data": data}
    except Exception as e:
        logger.exception("dashboard.system_health.failed", error=str(e))
        return {
            "status": "success",
            "data": {
                "overallHealth": "unknown",
                "healthScore": 0,
                "systems": [],
                "lastCheck": "",
                "alerts": {"critical": 0, "warning": 0},
            },
        }


@router.get("/data/radius-accounting", summary="RADIUS Accounting Widget")
async def get_radius_accounting(
    session: SessionDep,
) -> dict[str, Any]:
    """
    Get RADIUS accounting metrics.
    [PERF] Cached for 15 seconds.
    """
    try:
        from app.core.cache import cache
        from app.domains.analytics.services.widget_data_service import (
            widget_data_service,
        )

        cache_key = "dashboard:radius_accounting"
        cached_data = await cache.get(cache_key)
        if cached_data:
            return {"status": "success", "data": cached_data}

        data = await widget_data_service.get_radius_accounting(session)
        await cache.set(cache_key, data, ttl=15)
        return {"status": "success", "data": data}
    except Exception as e:
        logger.exception("dashboard.radius_accounting.failed", error=str(e))
        return {
            "status": "success",
            "data": {
                "totalSessions24h": 0,
                "activeSessions": 0,
                "authSuccess": 0,
                "authFailed": 0,
                "avgSessionDuration": 0,
                "totalDataTransferred": "0 GB",
                "peakConcurrentUsers": 0,
                "recentActivity": [],
            },
        }


@router.get("/data/policy-compliance", summary="Policy Compliance Widget")
async def get_policy_compliance(
    session: SessionDep,
) -> dict[str, Any]:
    """
    Get policy compliance status.
    [PERF] Cached for 60 seconds.
    """
    try:
        from app.core.cache import cache
        from app.domains.analytics.services.widget_data_service import (
            widget_data_service,
        )

        cache_key = "dashboard:policy_compliance"
        cached_data = await cache.get(cache_key)
        if cached_data:
            return {"status": "success", "data": cached_data}

        data = await widget_data_service.get_policy_compliance(session)
        await cache.set(cache_key, data, ttl=60)
        return {"status": "success", "data": data}
    except Exception as e:
        logger.exception("dashboard.policy_compliance.failed", error=str(e))
        return {
            "status": "success",
            "data": {
                "overallScore": 0,
                "totalPolicies": 0,
                "compliant": 0,
                "nonCompliant": 0,
                "categories": [],
            },
        }


# =============================================================================
# WIDGET MANAGER COMPAT ENDPOINTS (/dashboard/default, /dashboard/{id})
# These mirror /dashboard/configs/* but return DashboardLayout-shaped JSON
# that matches the frontend WidgetManager interface.
# =============================================================================


class DashboardLayoutSave(BaseModel):
    """Dashboard layout body sent by WidgetManager on save."""

    name: str | None = None
    description: str | None = None
    widgets: list[dict[str, Any]] = Field(default_factory=list)
    gridSize: dict[str, int] | None = None
    updatedAt: str | None = None


def _config_to_layout(d: Any) -> dict[str, Any]:
    """Convert a DashboardConfig DB object to frontend DashboardLayout shape."""
    return {
        "id": str(d.id),
        "name": d.name,
        "description": d.description,
        "widgets": d.widgets or [],
        "gridSize": (d.layout or {}).get("gridSize", {"cols": 12, "rows": 8}),
        "createdAt": d.created_at.isoformat(),
        "updatedAt": (d.updated_at or d.created_at).isoformat(),
    }


@router.get("/default", summary="Get Default Dashboard Layout (WidgetManager)")
async def get_default_dashboard_layout(
    session: SessionDep,
    current_user: CurrentUserDep,
) -> dict[str, Any]:
    """
    Return the user's default dashboard in DashboardLayout format.
    Falls back to an empty scaffold if no default is configured.
    Compatible with frontend WidgetManager's loadDefaultLayout().
    """
    dashboards = await dashboard_service.get_user_dashboards(
        session,
        int(current_user.id or 0),
    )
    # Prefer is_default=True; otherwise use the first available dashboard
    default = next(
        (d for d in dashboards if d.is_default),
        dashboards[0] if dashboards else None,
    )
    if default:
        return _config_to_layout(default)
    # No dashboard saved yet - return empty scaffold
    now = datetime.now(UTC).isoformat()
    return {
        "id": "default",
        "name": "Default Dashboard",
        "description": None,
        "widgets": [],
        "gridSize": {"cols": 12, "rows": 8},
        "createdAt": now,
        "updatedAt": now,
    }


@router.get("/{dashboard_id}", summary="Get Dashboard Layout by ID (WidgetManager)")
async def get_dashboard_layout_by_id(
    dashboard_id: str,
    session: SessionDep,
    current_user: CurrentUserDep,
) -> dict[str, Any]:
    """
    Return a specific dashboard in DashboardLayout format by integer ID.
    Compatible with frontend WidgetManager's loadLayoutData(id).
    """
    try:
        did = int(dashboard_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Invalid dashboard ID - must be a numeric integer",
        ) from None

    dashboard = await dashboard_service.get_dashboard(
        session,
        did,
        int(current_user.id or 0),
    )
    if not dashboard:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Dashboard {dashboard_id} not found",
        )
    return _config_to_layout(dashboard)


@router.put("/{dashboard_id}", summary="Save Dashboard Layout (WidgetManager)")
async def save_dashboard_layout(
    dashboard_id: str,
    data: DashboardLayoutSave,
    session: SessionDep,
    current_user: CurrentUserDep,
) -> dict[str, Any]:
    """
    Persist a DashboardLayout from the frontend WidgetManager.
    - Numeric IDs update the existing dashboard config.
    - ID "default" or non-numeric creates a new default dashboard (upsert).
    """
    user_id = int(current_user.id or 0)
    layout_blob = {"gridSize": data.gridSize or {"cols": 12, "rows": 8}}

    # Try to resolve numeric dashboard ID
    try:
        did = int(dashboard_id)
    except ValueError:
        did = None

    if did is not None:
        existing = await dashboard_service.get_dashboard(session, did, user_id)
        if existing:
            updated = await dashboard_service.update_dashboard(
                session=session,
                dashboard_id=did,
                user_id=user_id,
                name=data.name,
                widgets=data.widgets,
                layout=layout_blob,
            )
            return _config_to_layout(updated) if updated else {"status": "saved"}

    # Upsert: find existing default or create new one
    dashboards = await dashboard_service.get_user_dashboards(session, user_id)
    existing_default = next((d for d in dashboards if d.is_default), None)
    if existing_default:
        updated = await dashboard_service.update_dashboard(
            session=session,
            dashboard_id=existing_default.id,
            user_id=user_id,
            name=data.name or existing_default.name,
            widgets=data.widgets,
            layout=layout_blob,
        )
        return _config_to_layout(updated) if updated else {"status": "saved"}

    # Create brand-new default dashboard
    new_dashboard = await dashboard_service.create_dashboard(
        session=session,
        user_id=user_id,
        name=data.name or "Default Dashboard",
        description=data.description,
        widgets=data.widgets,
        layout=layout_blob,
        is_default=True,
    )
    return _config_to_layout(new_dashboard)


@router.get("/data/threat-intelligence", summary="Threat Intelligence Widget")
async def get_threat_intelligence(
    session: SessionDep,
) -> dict[str, Any]:
    """
    Get threat intelligence data from security logs.
    [PERF] Cached for 30 seconds for real-time updates.
    """
    try:
        from app.core.cache import cache
        from app.domains.analytics.services.widget_data_service import (
            widget_data_service,
        )

        cache_key = "dashboard:threat_intelligence"
        cached_data = await cache.get(cache_key)
        if cached_data:
            return {"status": "success", "data": cached_data}

        data = await widget_data_service.get_threat_intelligence(session)
        await cache.set(cache_key, data, ttl=30)
        return {"status": "success", "data": data}
    except Exception as e:
        logger.exception("dashboard.threat_intelligence.failed", error=str(e))
        return {
            "status": "success",
            "data": {
                "riskScore": 0,
                "totalThreats24h": 0,
                "blocked24h": 0,
                "activeIncidents": 0,
                "topCountries": [],
                "recentThreats": [],
                "threatsByType": [],
            },
        }
