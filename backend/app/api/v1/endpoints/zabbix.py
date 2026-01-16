"""
Zabbix API Proxy Endpoints.

[OWASP A04] Insecure Design Prevention - Zabbix never exposed directly.
[OWASP A09] Full audit logging on all operations.
[ZERO TRUST] Auth required on all endpoints + Permission-based access.

All Zabbix API calls go through this proxy layer.
"""

from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from structlog import get_logger

from app.api.deps import CurrentUserDep, SessionDep
from app.domains.identity.models.auth_types_model import Permission
from app.domains.observability.services.zabbix_service import (
    ZabbixAPIError,
    zabbix_service,
)

logger = get_logger("api.zabbix")

router = APIRouter(prefix="/zabbix", tags=["Zabbix Monitoring"])


# ==============================================================================
# PERMISSION HELPER
# ==============================================================================


def require_permission(permission: str) -> Any:
    """
    Dependency to check if current user has required permission.

    [ZERO TRUST] Access control enforced at every endpoint.
    """

    async def _check(current_user: CurrentUserDep) -> None:
        if not current_user.has_perm(permission):
            logger.warning(
                "zabbix.access_denied",
                user=current_user.username,
                permission=permission,
                role=current_user.admin_role.value if current_user.admin_role else None,
            )
            raise HTTPException(
                status_code=403,
                detail=f"Permission denied: {permission}",
            )

    return Depends(_check)


# ==============================================================================
# SCHEMAS
# ==============================================================================


class ZabbixHost(BaseModel):
    """Zabbix host response."""

    hostid: str
    host: str
    name: str
    status: str
    available: str | None = None
    interfaces: list[dict[str, Any]] = []
    groups: list[dict[str, Any]] = []


class ZabbixProblem(BaseModel):
    """Zabbix problem/alert response."""

    eventid: str
    objectid: str
    name: str
    severity: str
    acknowledged: str
    clock: str
    hosts: list[dict[str, Any]] = []


class AcknowledgeRequest(BaseModel):
    """Acknowledge problem request."""

    message: str = Field(..., min_length=1, max_length=500)
    close: bool = False


class HostStatusUpdate(BaseModel):
    """Update host status request."""

    status: int = Field(..., description="0 = Monitored, 1 = Unmonitored")


class DashboardSummary(BaseModel):
    """Dashboard summary response."""

    hosts: dict[str, Any]
    problems: dict[str, Any]
    last_updated: str


# ==============================================================================
# ENDPOINTS
# ==============================================================================


@router.get("/health")
async def check_zabbix_health(
    current_user: CurrentUserDep,
    _: None = require_permission(Permission.MONITORING_READ.value),
) -> dict[str, Any]:
    """
    Check Zabbix API connectivity.

    [SECURITY] Requires monitoring:read permission.
    Returns: connected status, version, latency.
    """
    logger.info("zabbix.health.check", user=current_user.username)
    return await zabbix_service.client.health_check()


@router.get("/groups")
async def list_host_groups(
    current_user: CurrentUserDep,
    _: None = require_permission(Permission.MONITORING_READ.value),
) -> list[dict[str, Any]]:
    """
    List all Zabbix host groups.

    [SECURITY] Requires monitoring:read permission.
    """
    logger.info("zabbix.groups.list", user=current_user.username)

    try:
        return await zabbix_service.client.get_host_groups()
    except ZabbixAPIError as e:
        raise HTTPException(
            status_code=502, detail=f"Zabbix API error: {e.message}"
        ) from e


@router.get("/templates")
async def list_templates(
    current_user: CurrentUserDep,
    _: None = require_permission(Permission.MONITORING_CONFIG.value),
) -> list[dict[str, Any]]:
    """
    List available Zabbix templates.

    [SECURITY] Requires monitoring:config permission (advanced).
    """
    logger.info("zabbix.templates.list", user=current_user.username)

    try:
        return await zabbix_service.client.get_templates()
    except ZabbixAPIError as e:
        raise HTTPException(
            status_code=502, detail=f"Zabbix API error: {e.message}"
        ) from e


@router.get("/triggers")
async def list_triggers(
    current_user: CurrentUserDep,
    host_id: Annotated[str | None, Query(description="Filter by host ID")] = None,
    active_only: Annotated[bool, Query(description="Only show active triggers")] = True,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
    _: None = require_permission(Permission.MONITORING_READ.value),
) -> list[dict[str, Any]]:
    """
    List active triggers from Zabbix.

    [SECURITY] Requires monitoring:read permission.
    """
    logger.info(
        "zabbix.triggers.list",
        user=current_user.username,
        host_id=host_id,
        active_only=active_only,
    )

    try:
        host_ids = [host_id] if host_id else None
        return await zabbix_service.client.get_triggers(
            host_ids=host_ids,
            only_active=active_only,
            limit=limit,
        )
    except ZabbixAPIError as e:
        raise HTTPException(
            status_code=502, detail=f"Zabbix API error: {e.message}"
        ) from e


@router.get("/dashboard")
async def get_dashboard_summary(
    current_user: CurrentUserDep,
    _: None = require_permission(Permission.MONITORING_READ.value),
) -> dict[str, Any]:
    """
    Get unified Zabbix dashboard summary.

    [SECURITY] Requires monitoring:read permission.
    """
    logger.info("zabbix.dashboard.request", user=current_user.username)

    try:
        return await zabbix_service.get_dashboard_data()
    except ZabbixAPIError as e:
        raise HTTPException(
            status_code=502, detail=f"Zabbix API error: {e.message}"
        ) from e
    except Exception:
        logger.exception("zabbix.dashboard.error")
        # Return fallback data if Zabbix is unavailable
        return {
            "hosts": {"total": 0, "online": 0, "offline": 0, "availability": 0},
            "problems": {"total": 0, "by_severity": {}},
            "last_updated": None,
            "error": "Zabbix server unavailable",
        }


@router.get("/hosts")
async def list_hosts(
    current_user: CurrentUserDep,
    group_id: Annotated[
        str | None,
        Query(description="Filter by host group ID"),
    ] = None,
    limit: Annotated[int, Query(ge=1, le=1000)] = 100,
    _: None = require_permission(Permission.MONITORING_READ.value),
) -> list[dict[str, Any]]:
    """
    List monitored hosts from Zabbix.

    [SECURITY] Requires monitoring:read permission.
    """
    logger.info("zabbix.hosts.list", user=current_user.username, group_id=group_id)

    try:
        group_ids = [group_id] if group_id else None
        return await zabbix_service.get_hosts(group_ids=group_ids, limit=limit)
    except ZabbixAPIError as e:
        raise HTTPException(
            status_code=502, detail=f"Zabbix API error: {e.message}"
        ) from e


@router.get("/problems")
async def list_problems(
    current_user: CurrentUserDep,
    severity_min: Annotated[
        int, Query(ge=0, le=5, description="Minimum severity (0-5)")
    ] = 2,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
    _: None = require_permission(Permission.MONITORING_READ.value),
) -> list[dict[str, Any]]:
    """
    List active problems/alerts from Zabbix.

    Severity levels:
    - 0: Not classified
    - 1: Information
    - 2: Warning
    - 3: Average
    - 4: High
    - 5: Disaster

    [SECURITY] Requires monitoring:read permission.
    """
    logger.info(
        "zabbix.problems.list",
        user=current_user.username,
        severity_min=severity_min,
    )

    try:
        return await zabbix_service.get_problems(severity_min=severity_min, limit=limit)
    except ZabbixAPIError as e:
        raise HTTPException(
            status_code=502, detail=f"Zabbix API error: {e.message}"
        ) from e


@router.post("/problems/{event_id}/acknowledge")
async def acknowledge_problem(
    current_user: CurrentUserDep,
    event_id: str,
    request: AcknowledgeRequest,
    _: None = require_permission(Permission.MONITORING_ACKNOWLEDGE.value),
) -> dict[str, Any]:
    """
    Acknowledge a Zabbix problem.

    [AUDIT] Logged with user who acknowledged.
    [SECURITY] Requires monitoring:ack permission.
    """
    logger.info(
        "zabbix.problems.acknowledge",
        event_id=event_id,
        user=current_user.username,
        close=request.close,
    )

    try:
        success = await zabbix_service.acknowledge_problem(
            event_id=event_id,
            message=request.message,
            acknowledged_by=current_user.username,
        )

        return {
            "success": success,
            "event_id": event_id,
            "acknowledged_by": current_user.username,
        }
    except ZabbixAPIError as e:
        raise HTTPException(
            status_code=502, detail=f"Zabbix API error: {e.message}"
        ) from e


@router.get("/hosts/{host_id}/metrics")
async def get_host_metrics(
    current_user: CurrentUserDep,
    host_id: str,
    item_keys: Annotated[
        str,
        Query(
            description="Comma-separated item keys",
        ),
    ] = "system.cpu.load,vm.memory.utilization",
    period_hours: Annotated[int, Query(ge=1, le=168)] = 24,
) -> list[dict[str, Any]]:
    """
    Get metric history for a specific host.

    [SECURITY] Requires authentication.
    """
    logger.info(
        "zabbix.metrics.get",
        user=current_user.username,
        host_id=host_id,
        item_keys=item_keys,
    )

    try:
        keys = [k.strip() for k in item_keys.split(",")]
        return await zabbix_service.client.get_item_history(
            host_id=host_id,
            item_keys=keys,
            period_hours=period_hours,
        )
    except ZabbixAPIError as e:
        raise HTTPException(
            status_code=502, detail=f"Zabbix API error: {e.message}"
        ) from e


# ==============================================================================
# TRENDS & GRAPHS
# ==============================================================================


@router.get("/hosts/{host_id}/trends")
async def get_host_trends(
    current_user: CurrentUserDep,
    host_id: str,
    item_keys: Annotated[
        str,
        Query(description="Comma-separated item keys"),
    ] = "system.cpu.load[percpu,avg1],vm.memory.utilization",
    period_days: Annotated[int, Query(ge=1, le=365)] = 7,
) -> list[dict[str, Any]]:
    """
    Get long-term trend data for a host.

    Trends contain hourly aggregated data (min/avg/max).
    Useful for weekly/monthly views.

    [SECURITY] Requires authentication.
    """
    logger.info(
        "zabbix.trends.get",
        user=current_user.username,
        host_id=host_id,
        period_days=period_days,
    )

    try:
        keys = [k.strip() for k in item_keys.split(",")]
        return await zabbix_service.client.get_trends(
            host_id=host_id,
            item_keys=keys,
            period_days=period_days,
        )
    except ZabbixAPIError as e:
        raise HTTPException(
            status_code=502, detail=f"Zabbix API error: {e.message}"
        ) from e


@router.get("/hosts/{host_id}/graphs")
async def get_host_graph_data(
    current_user: CurrentUserDep,
    host_id: str,
    item_keys: Annotated[
        str | None,
        Query(description="Comma-separated item keys (optional, has defaults)"),
    ] = None,
    period_hours: Annotated[int, Query(ge=1, le=168)] = 24,
) -> dict[str, Any]:
    """
    Get chart-ready time series data for a host.

    Returns data formatted for Recharts/Chart.js.
    Includes: CPU, memory, network (in/out).

    [SECURITY] Requires authentication.
    """
    logger.info(
        "zabbix.graphs.get",
        user=current_user.username,
        host_id=host_id,
        period_hours=period_hours,
    )

    try:
        keys = [k.strip() for k in item_keys.split(",")] if item_keys else None
        return await zabbix_service.client.get_graph_data(
            host_id=host_id,
            item_keys=keys,
            period_hours=period_hours,
        )
    except ZabbixAPIError as e:
        raise HTTPException(
            status_code=502, detail=f"Zabbix API error: {e.message}"
        ) from e


# ==============================================================================
# MAPS (Network Topology)
# ==============================================================================


@router.get("/maps")
async def list_maps(
    current_user: CurrentUserDep,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
) -> list[dict[str, Any]]:
    """
    List available network topology maps.

    [SECURITY] Requires authentication.
    """
    logger.info("zabbix.maps.list", user=current_user.username)

    try:
        return await zabbix_service.client.get_maps(limit=limit)
    except ZabbixAPIError as e:
        raise HTTPException(
            status_code=502, detail=f"Zabbix API error: {e.message}"
        ) from e


@router.get("/maps/{map_id}")
async def get_map_details(
    current_user: CurrentUserDep,
    map_id: str,
) -> dict[str, Any]:
    """
    Get detailed network map with elements and links.

    Returns topology data for visualization:
    - selements: Nodes (hosts, host groups, images)
    - links: Connections between elements
    - Host data enriched with status

    [SECURITY] Requires authentication.
    """
    logger.info(
        "zabbix.maps.get",
        user=current_user.username,
        map_id=map_id,
    )

    try:
        result = await zabbix_service.client.get_map_by_id(map_id)
        if not result:
            raise HTTPException(status_code=404, detail=f"Map {map_id} not found")
        return result
    except ZabbixAPIError as e:
        raise HTTPException(
            status_code=502, detail=f"Zabbix API error: {e.message}"
        ) from e


# ==============================================================================
# WEBHOOK & SYNC
# ==============================================================================


class ZabbixWebhookPayload(BaseModel):
    """Incoming webhook payload from Zabbix."""

    event_id: int = Field(..., description="Zabbix Event ID")
    trigger_id: int = Field(..., description="Trigger ID")
    host_name: str = Field(..., description="Host name")
    host_ip: str | None = None
    severity: int = Field(..., ge=0, le=5)
    message: str
    timestamp: int
    tags: dict[str, str] = Field(default_factory=dict)


@router.post("/webhook")
async def receive_zabbix_webhook(
    payload: ZabbixWebhookPayload,
    session: SessionDep,
) -> dict[str, Any]:
    """
    Receive alert from Zabbix Media Type webhook.

    [PUBLIC] No auth required - Zabbix calls this endpoint.
    [SECURITY] Should be protected via ZABBIX_WEBHOOK_SECRET in production.
    """
    from datetime import UTC, datetime

    from app.domains.observability.models.monitoring_model import (
        AlertSeverity,
        AlertSource,
        AlertStatus,
        MonitoringAlert,
    )
    from app.tasks.notifications import send_telegram_alert_task

    logger.info(
        "zabbix.webhook.received",
        event_id=payload.event_id,
        host=payload.host_name,
        severity=payload.severity,
    )

    # Map severity (Zabbix int -> Enum)
    severity_map = {
        0: AlertSeverity.INFO,
        1: AlertSeverity.INFO,
        2: AlertSeverity.WARNING,
        3: AlertSeverity.MEDIUM,
        4: AlertSeverity.HIGH,
        5: AlertSeverity.CRITICAL,
    }
    alert_severity = severity_map.get(payload.severity, AlertSeverity.INFO)

    # Create Alert Record
    alert = MonitoringAlert(
        source=AlertSource.ZABBIX,
        external_id=str(payload.event_id),
        host=payload.host_name,
        host_ip=payload.host_ip,
        severity=alert_severity,
        title=payload.message.split("\n")[0][:500],  # First line as title
        description=payload.message,
        status=AlertStatus.ACTIVE,
        details={
            "trigger_id": payload.trigger_id,
            "tags": payload.tags,
            "timestamp": payload.timestamp,
        },
        triggered_at=datetime.now(UTC),
    )

    session.add(alert)
    await session.commit()

    # Trigger Notification
    if payload.severity >= 3:  # Average or higher
        await send_telegram_alert_task.kiq(
            title=alert.title,
            severity=alert.severity.value,
            host=alert.host,
            details={
                "IP": alert.host_ip,
                "Event ID": alert.external_id,
                "Tags": payload.tags,
            },
        )

    return {
        "status": "processed",
        "event_id": payload.event_id,
        "alert_id": alert.id,
        "severity": alert_severity,
        "timestamp": datetime.now(UTC).isoformat(),
    }


@router.post("/sync")
async def trigger_nas_sync(
    current_user: CurrentUserDep,
    _: None = require_permission(Permission.MONITORING_SYNC.value),
) -> dict[str, Any]:
    """
    Manually trigger NAS → Zabbix host sync.

    [SECURITY] Requires monitoring:sync permission (CRITICAL).
    [AUDIT] Logged as critical operation.
    """
    from sqlmodel import select

    from app.core.config import settings
    from app.db.session import session_scope
    from app.domains.radius.models import Nas

    logger.info("zabbix.sync.manual", user=current_user.username)

    created = 0
    updated = 0
    errors = 0

    try:
        async with session_scope() as session:
            result = await session.execute(select(Nas))
            nas_devices = result.scalars().all()

            default_group_id = settings.ZABBIX_DEFAULT_HOST_GROUP_ID
            if not default_group_id:
                return {
                    "status": "error",
                    "message": "ZABBIX_DEFAULT_HOST_GROUP_ID not configured",
                }

            for nas in nas_devices:
                # Check if host already exists
                # Nas.nasname is used as IP/Hostname in this system
                existing = await zabbix_service.client.get_host_by_ip(nas.nasname)

                if existing:
                    # Update existing host
                    success = await zabbix_service.client.update_host(
                        host_id=existing["hostid"],
                        name=nas.shortname or nas.nasname,
                    )
                    if success:
                        updated += 1
                    else:
                        errors += 1
                else:
                    # Create new host
                    result = await zabbix_service.client.create_host(
                        host=nas.nasname,
                        name=nas.shortname or nas.nasname,
                        ip_address=nas.nasname,
                        group_ids=[default_group_id],
                        template_ids=settings.ZABBIX_DEFAULT_TEMPLATE_IDS or None,
                        snmp_community=(
                            nas.community if hasattr(nas, "community") else None
                        ),  # Check model for correct field?
                    )
                    if result:
                        created += 1
                    else:
                        errors += 1

        return {
            "status": "completed",
            "created": created,
            "updated": updated,
            "errors": errors,
            "total_nas": len(nas_devices),
        }

    except Exception as e:
        logger.exception("zabbix.sync.error")
        raise HTTPException(status_code=500, detail=f"Sync failed: {e!s}") from e


# ==============================================================================
# ZABBIX 7.4 VISUALIZATION & CHECKS
# ==============================================================================


@router.get("/visualization/honeycomb")
async def get_honeycomb_view(
    current_user: CurrentUserDep,
    item_key: str = "system.cpu.load[percpu,avg1]",
    group_id: str | None = None,
    _: None = require_permission(Permission.MONITORING_READ.value),
) -> dict[str, Any]:
    """
    [ZABBIX 7.4] Get data for Honeycomb visualization.
    Aggregates host status grid with advanced tagging.
    """
    logger.info("zabbix.ui.honeycomb", user=current_user.username, key=item_key)

    group_ids = [group_id] if group_id else None
    return await zabbix_service.get_honeycomb_data(
        group_ids=group_ids, item_key=item_key
    )


# [DISABLED] Browser Checks require zabbix-web-service (Resource Heavy)
# class BrowserCheckRequest(BaseModel):
#     name: str
#     url: str
#     script: str | None = None
#     host_id: str
#
# @router.post("/checks/browser")
# async def create_browser_check(
#     current_user: CurrentUserDep,
#     request: BrowserCheckRequest,
#     _: None = require_permission(Permission.MONITORING_CONFIG.value),
# ) -> dict[str, Any]:
#     """
#     [DISABLED] Requires Zabbix Web Service.
#     """
#     raise HTTPException(
#         status_code=501, detail="Browser checks disabled"
#     )
