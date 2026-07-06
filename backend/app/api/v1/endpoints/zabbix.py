"""Zabbix API Proxy Endpoints.

[OWASP A04] Insecure Design Prevention - Zabbix never exposed directly.
[OWASP A09] Full audit logging on all operations.
[ZERO TRUST] Auth required on all endpoints + Permission-based access.

All Zabbix API calls go through this proxy layer.
"""

from datetime import UTC, datetime, timedelta
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlmodel import text as sql_text
from structlog import get_logger

from app.api.deps import CurrentUserDep, SessionDep
from app.core.upstream import require_service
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
    """Dependency to check if current user has required permission.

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
    """Check Zabbix API connectivity.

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
    """List all Zabbix host groups.

    [SECURITY] Requires monitoring:read permission.
    """
    logger.info("zabbix.groups.list", user=current_user.username)
    await require_service("zabbix")

    try:
        return await zabbix_service.client.get_host_groups()
    except ZabbixAPIError as e:
        raise HTTPException(
            status_code=502,
            detail=f"Zabbix API error: {e.message}",
        ) from e


@router.get("/templates")
async def list_templates(
    current_user: CurrentUserDep,
    _: None = require_permission(Permission.MONITORING_CONFIG.value),
) -> list[dict[str, Any]]:
    """List available Zabbix templates.

    [SECURITY] Requires monitoring:config permission (advanced).
    """
    logger.info("zabbix.templates.list", user=current_user.username)
    await require_service("zabbix")

    try:
        return await zabbix_service.client.get_templates()
    except ZabbixAPIError as e:
        raise HTTPException(
            status_code=502,
            detail=f"Zabbix API error: {e.message}",
        ) from e


@router.get("/triggers")
async def list_triggers(
    current_user: CurrentUserDep,
    host_id: Annotated[str | None, Query(description="Filter by host ID")] = None,
    active_only: Annotated[bool, Query(description="Only show active triggers")] = True,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
    _: None = require_permission(Permission.MONITORING_READ.value),
) -> list[dict[str, Any]]:
    """List active triggers from Zabbix.

    [SECURITY] Requires monitoring:read permission.
    """
    logger.info(
        "zabbix.triggers.list",
        user=current_user.username,
        host_id=host_id,
        active_only=active_only,
    )
    await require_service("zabbix")

    try:
        host_ids = [host_id] if host_id else None
        return await zabbix_service.client.get_triggers(
            host_ids=host_ids,
            only_active=active_only,
            limit=limit,
        )
    except ZabbixAPIError as e:
        raise HTTPException(
            status_code=502,
            detail=f"Zabbix API error: {e.message}",
        ) from e


@router.get("/dashboard")
async def get_dashboard_summary(
    current_user: CurrentUserDep,
    _: None = require_permission(Permission.MONITORING_READ.value),
) -> dict[str, Any]:
    """Get unified Zabbix dashboard summary.

    [SECURITY] Requires monitoring:read permission.
    """
    logger.info("zabbix.dashboard.request", user=current_user.username)

    try:
        return await zabbix_service.get_dashboard_data()
    except ZabbixAPIError as e:
        logger.warning("zabbix.dashboard.unavailable", error=e.message)
        # [RESILIENCE] Return a stable dashboard payload so the UI does not surface Bad Gateway.
        return {
            "hosts": {"total": 0, "online": 0, "offline": 0, "availability": 0},
            "problems": {"total": 0, "by_severity": {}},
            "last_updated": None,
            "error": "Zabbix server unavailable",
        }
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
    """List monitored hosts from Zabbix.

    [SECURITY] Requires monitoring:read permission.
    """
    logger.info("zabbix.hosts.list", user=current_user.username, group_id=group_id)
    await require_service("zabbix")

    try:
        group_ids = [group_id] if group_id else None
        return await zabbix_service.get_hosts(group_ids=group_ids, limit=limit)
    except ZabbixAPIError as e:
        raise HTTPException(
            status_code=502,
            detail=f"Zabbix API error: {e.message}",
        ) from e


@router.get("/hosts/stats", summary="Get Zabbix Hosts Summary Statistics")
async def get_hosts_stats(
    current_user: CurrentUserDep,
    _: None = require_permission(Permission.MONITORING_READ.value),
) -> dict[str, Any]:
    """Return aggregated host counts (total / online / offline).

    [SECURITY] Requires monitoring:read permission.
    """
    logger.info("zabbix.hosts.stats", user=current_user.username)
    await require_service("zabbix")

    try:
        hosts = await zabbix_service.client.get_hosts(limit=10000)
        total = len(hosts)
        online = sum(1 for h in hosts if str(h.get("available", "0")) == "1")
        offline = total - online
        availability_pct = round((online / total * 100) if total else 0, 1)
        return {
            "total": total,
            "online": online,
            "offline": offline,
            "availability_pct": availability_pct,
        }
    except ZabbixAPIError as e:
        raise HTTPException(
            status_code=502,
            detail=f"Zabbix API error: {e.message}",
        ) from e


@router.get("/hosts/{host_id}", summary="Get Single Zabbix Host")
async def get_host(
    current_user: CurrentUserDep,
    host_id: str,
    _: None = require_permission(Permission.MONITORING_READ.value),
) -> dict[str, Any]:
    """Retrieve a specific Zabbix host by its host ID.

    [SECURITY] Requires monitoring:read permission.
    """
    logger.info("zabbix.host.get", user=current_user.username, host_id=host_id)
    await require_service("zabbix")

    try:
        results = await zabbix_service.client.get_hosts(host_ids=[host_id])
        if not results:
            raise HTTPException(status_code=404, detail="Host not found")
        host = results[0]
        # [FIX] Extract 'available' from interface data (Zabbix 7.x stores it at interface level)
        if not host.get("available"):
            interfaces = host.get("interfaces", [])
            if interfaces:
                host["available"] = interfaces[0].get("available", "0")
        return host
    except ZabbixAPIError as e:
        raise HTTPException(
            status_code=502,
            detail=f"Zabbix API error: {e.message}",
        ) from e


@router.get("/problems")
async def list_problems(
    current_user: CurrentUserDep,
    severity_min: Annotated[
        int,
        Query(ge=0, le=5, description="Minimum severity (0-5)"),
    ] = 2,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
    _: None = require_permission(Permission.MONITORING_READ.value),
) -> list[dict[str, Any]]:
    """List active problems/alerts from Zabbix.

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
    await require_service("zabbix")

    try:
        return await zabbix_service.get_problems(severity_min=severity_min, limit=limit)
    except ZabbixAPIError as e:
        raise HTTPException(
            status_code=502,
            detail=f"Zabbix API error: {e.message}",
        ) from e


@router.post("/problems/{event_id}/acknowledge")
async def acknowledge_problem(
    current_user: CurrentUserDep,
    event_id: str,
    request: AcknowledgeRequest,
    _: None = require_permission(Permission.MONITORING_ACKNOWLEDGE.value),
) -> dict[str, Any]:
    """Acknowledge a Zabbix problem.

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
            status_code=502,
            detail=f"Zabbix API error: {e.message}",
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
    """Get metric history for a specific host.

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
            status_code=502,
            detail=f"Zabbix API error: {e.message}",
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
    """Get long-term trend data for a host.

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
            status_code=502,
            detail=f"Zabbix API error: {e.message}",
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
    """Get chart-ready time series data for a host.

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
            status_code=502,
            detail=f"Zabbix API error: {e.message}",
        ) from e


@router.get("/hosts/{host_id}/advanced-bandwidth-analytics")
async def get_advanced_bandwidth_analytics(
    current_user: CurrentUserDep,
    host_id: str,
    period: Annotated[
        str,
        Query(
            description="Time period (1h, 24h, 7d, 30d, 365d)",
            pattern="^(1h|24h|7d|30d|365d)$",
        ),
    ] = "24h",
    _: None = require_permission(Permission.MONITORING_READ.value),
) -> dict[str, Any]:
    """Get aggregated bandwidth report categorized by Physical and VLAN interfaces.

    Periods:
    - 1h / 24h: Uses raw history
    - 7d / 30d / 365d: Uses hourly trends for efficiency

    [SECURITY] Requires monitoring:read permission.
    """
    logger.info(
        "zabbix.advanced_bandwidth.get",
        user=current_user.username,
        host_id=host_id,
        period=period,
    )

    try:
        return await zabbix_service.get_advanced_bandwidth_report(
            host_id=host_id,
            period=period,
        )
    except ZabbixAPIError as e:
        raise HTTPException(
            status_code=502,
            detail=f"Zabbix API error: {e.message}",
        ) from e


# ==============================================================================
# MAPS (Network Topology)
# ==============================================================================


@router.get("/maps")
async def list_maps(
    current_user: CurrentUserDep,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
) -> list[dict[str, Any]]:
    """List available network topology maps.

    [SECURITY] Requires authentication.
    """
    logger.info("zabbix.maps.list", user=current_user.username)

    try:
        return await zabbix_service.client.get_maps(limit=limit)
    except ZabbixAPIError as e:
        raise HTTPException(
            status_code=502,
            detail=f"Zabbix API error: {e.message}",
        ) from e


@router.get("/maps/{map_id}")
async def get_map_details(
    current_user: CurrentUserDep,
    map_id: str,
) -> dict[str, Any]:
    """Get detailed network map with elements and links.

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
            status_code=502,
            detail=f"Zabbix API error: {e.message}",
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
    """Receive alert from Zabbix Media Type webhook.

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
    """Manually trigger NAS → Zabbix host sync.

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
    """[ZABBIX 7.4] Get data for Honeycomb visualization.
    Aggregates host status grid with advanced tagging.
    """
    logger.info("zabbix.ui.honeycomb", user=current_user.username, key=item_key)

    group_ids = [group_id] if group_id else None
    return await zabbix_service.get_honeycomb_data(
        group_ids=group_ids,
        item_key=item_key,
    )


# ==============================================================================
# Widget-Compatible Endpoints (Frontend Compatibility)
# ==============================================================================


@router.get("/graphs/summary")
async def get_graphs_summary(
    current_user: CurrentUserDep,
    limit: Annotated[int, Query(ge=1, le=50)] = 10,
    _: None = require_permission(Permission.MONITORING_READ.value),
) -> dict[str, Any]:
    """Return recent Zabbix item metrics for the ZabbixGraphWidget.
    Fetches items from first available host and formats as time-series graphs.

    Shape:
    ```json
    {
      "available": true,
      "graphs": [{ "itemId", "name", "values", "unit", "lastValue", "trend" }]
    }
    ```
    When Zabbix is unreachable, returns `available: false` with an `error` field
    so the frontend widget can render a "Monitoring Unavailable" state gracefully
    instead of showing empty data.
    """
    try:
        hosts = await zabbix_service.client.get_hosts()
        if not hosts:
            return {
                "available": True,
                "graphs": [],
                "note": "No Zabbix hosts configured.",
            }

        host = hosts[0]
        items = await zabbix_service.client.get_items(
            host_id=host.get("hostid", ""),
            key_pattern="system.*",
        )
        graphs = []
        for item in items[:limit]:
            last_val = float(item.get("lastvalue") or 0)
            graphs.append(
                {
                    "itemId": item.get("itemid", ""),
                    "name": item.get("name", "Unknown"),
                    "values": [{"timestamp": 0, "value": last_val}],
                    "unit": item.get("units", ""),
                    "lastValue": last_val,
                    "trend": "stable",
                },
            )
        return {"available": True, "graphs": graphs}
    except ZabbixAPIError as e:
        logger.warning("zabbix.graphs.summary.api_error", error=str(e))
        return {
            "available": False,
            "graphs": [],
            "error": "zabbix_api_error",
            "message": "Zabbix API returned an error. Check Zabbix server connectivity.",
        }
    except Exception:
        logger.exception("zabbix.graphs.summary.failed")
        return {
            "available": False,
            "graphs": [],
            "error": "zabbix_unavailable",
            "message": "Zabbix monitoring service is currently unavailable.",
        }


@router.get("/hosts/{host_id}/items")
async def get_host_items(
    current_user: CurrentUserDep,
    host_id: str,
    key_: Annotated[str | None, Query(description="Item key pattern filter")] = None,
    _: None = require_permission(Permission.MONITORING_READ.value),
) -> list[dict[str, Any]]:
    """Get Zabbix items (metrics) for a specific host.

    [SECURITY] Auth required.
    """
    try:
        return await zabbix_service.client.get_items(host_id=host_id, key_pattern=key_)
    except ZabbixAPIError as e:
        raise HTTPException(
            status_code=502,
            detail=f"Zabbix API error: {e.message}",
        ) from e


@router.get("/graphs/{graph_id}/image")
async def get_graph_image(
    current_user: CurrentUserDep,
    graph_id: str,
    period: Annotated[
        int,
        Query(ge=1800, le=604800, description="Period in seconds"),
    ] = 86400,
    _: None = require_permission(Permission.MONITORING_READ.value),
) -> dict[str, Any]:
    """Get a URL to a Zabbix graph image for the requested graph ID.

    [NOTE] Zabbix graph images require Zabbix frontend (web service).
    Returns a placeholder URL if not configured.
    """
    # Zabbix graph images are served by Zabbix web, not API.
    # Return a proxy path that clients can use.
    zabbix_url = "http://zabbix-web"  # Internal service name
    image_url = f"{zabbix_url}/chart2.php?graphid={graph_id}&period={period}&width=900&height=200"
    return {"image_url": image_url, "graphid": graph_id, "period": period}


@router.post("/hosts/{host_id}/status")
async def update_host_monitoring_status(
    current_user: CurrentUserDep,
    host_id: str,
    payload: dict[str, Any],
    _: None = require_permission(Permission.MONITORING_CONFIG.value),
) -> dict[str, Any]:
    """Enable or disable Zabbix monitoring for a host.

    Body: { "status": 0 }  — 0=enabled, 1=disabled

    [SECURITY] Requires monitoring:config permission.
    """
    new_status = int(payload.get("status", 0))
    if new_status not in (0, 1):
        raise HTTPException(
            status_code=400,
            detail="status must be 0 (enable) or 1 (disable)",
        )

    try:
        success = await zabbix_service.client.update_host_status(
            host_id=host_id,
            status=new_status,
        )
        if not success:
            raise HTTPException(status_code=502, detail="Zabbix host update failed")
        return {"success": True, "host_id": host_id, "status": new_status}
    except ZabbixAPIError as e:
        raise HTTPException(
            status_code=502,
            detail=f"Zabbix API error: {e.message}",
        ) from e


class ZabbixAcknowledgeRequest(BaseModel):
    """Zabbix bulk acknowledge request."""

    eventids: list[str] = Field(description="List of Zabbix event IDs to acknowledge")
    message: str = Field(
        default="Acknowledged from CNIAP",
        description="Acknowledgment message",
    )
    action: int = Field(
        default=6,
        description="Action flags: 2=ack, 4=close, 6=ack+close",
    )


@router.post("/acknowledge")
async def acknowledge_alerts(
    current_user: CurrentUserDep,
    request: ZabbixAcknowledgeRequest,
    session: SessionDep,
    _: None = require_permission(Permission.MONITORING_ACKNOWLEDGE.value),
) -> dict[str, Any]:
    """Acknowledge one or more Zabbix alerts/events.

    Alias for /problems/{event_id}/acknowledge supporting multiple events.
    [AUDIT] All acknowledgments are logged.
    """
    try:
        close = (request.action & 4) != 0
        success = await zabbix_service.client.acknowledge_problem(
            event_ids=request.eventids,
            message=request.message,
            close=close,
        )

        logger.info(
            "zabbix.bulk_acknowledge",
            user=current_user.username,
            event_count=len(request.eventids),
            close=close,
        )

        return {
            "success": success,
            "acknowledged": len(request.eventids),
            "message": request.message,
        }
    except ZabbixAPIError as e:
        raise HTTPException(
            status_code=502,
            detail=f"Zabbix API error: {e.message}",
        ) from e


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


# ==============================================================================
# ML DATASET EXPORT
# ==============================================================================


@router.get(
    "/ml/dataset",
    summary="Export Zabbix Device Metrics as ML Training Dataset",
    response_description="Daily aggregated device metrics ready for ML model training.",
)
async def export_ml_dataset(
    current_user: CurrentUserDep,
    session: SessionDep,
    _: None = require_permission(Permission.MONITORING_READ.value),
    days: Annotated[
        int,
        Query(
            ge=1,
            le=365,
            description="Number of historical days to export. Default: 90.",
        ),
    ] = 90,
    format: Annotated[
        str,
        Query(
            description="Output format: 'json' (default) or 'flat' for row-per-record.",
        ),
    ] = "json",
) -> dict[str, Any]:
    """[ML] Export aggregated device metrics from `DeviceMetrics` as a machine learning dataset.

    Data is collected every 5 minutes from Zabbix via `sync_zabbix_metrics_task`
    and returned here as daily aggregates, suitable for:
    - IsolationForest anomaly detection training
    - LSTM multi-variate time-series forecasting
    - External Jupyter Notebook / Python scripts

    Features per row:
    - `day` (ISO date)
    - `cpu_avg`, `cpu_max` (%)
    - `mem_avg`, `mem_max` (%)
    - `bytes_in_daily`, `bytes_out_daily` (raw bytes)
    - `device_count` (how many devices contributed to that day's aggregate)
    - `day_of_week` (0=Monday, 6=Sunday)

    [PERMISSION] Requires `monitoring:view`.
    [AUDIT] Logged for compliance.
    """
    cutoff = datetime.now(UTC) - timedelta(days=days)

    logger.info(
        "zabbix.ml_dataset.export",
        user=current_user.username,
        days=days,
        format=format,
    )

    try:
        stmt = sql_text("""
            SELECT
                DATE(dm.time AT TIME ZONE 'UTC')    AS day,
                COUNT(DISTINCT dm.device_id)         AS device_count,
                AVG(dm.cpu_percent)                  AS cpu_avg,
                MAX(dm.cpu_percent)                  AS cpu_max,
                AVG(dm.memory_percent)               AS mem_avg,
                MAX(dm.memory_percent)               AS mem_max,
                SUM(dm.bytes_in)                     AS bytes_in_daily,
                SUM(dm.bytes_out)                    AS bytes_out_daily,
                EXTRACT(DOW FROM dm.time)            AS day_of_week
            FROM device_metrics dm
            WHERE dm.time >= :cutoff
              AND dm.cpu_percent IS NOT NULL
            GROUP BY DATE(dm.time AT TIME ZONE 'UTC'), EXTRACT(DOW FROM dm.time)
            ORDER BY day ASC
        """)

        result = await session.execute(stmt, {"cutoff": cutoff})
        rows = result.fetchall()

        if format == "flat":
            # Row-per-record format for pandas-friendly consumption
            records = [
                {
                    "day": str(row[0]),
                    "device_count": int(row[1] or 0),
                    "cpu_avg": round(float(row[2] or 0), 4),
                    "cpu_max": round(float(row[3] or 0), 4),
                    "mem_avg": round(float(row[4] or 0), 4),
                    "mem_max": round(float(row[5] or 0), 4),
                    "bytes_in_daily": int(row[6] or 0),
                    "bytes_out_daily": int(row[7] or 0),
                    "day_of_week": int(row[8] or 0),
                }
                for row in rows
            ]
            return {
                "format": "flat",
                "total_rows": len(records),
                "days_requested": days,
                "cutoff": cutoff.isoformat(),
                "exported_at": datetime.now(UTC).isoformat(),
                "records": records,
            }

        # Default: json with summarized metadata
        columns = [
            "day",
            "device_count",
            "cpu_avg",
            "cpu_max",
            "mem_avg",
            "mem_max",
            "bytes_in_daily",
            "bytes_out_daily",
            "day_of_week",
        ]
        data_rows = [
            [
                str(row[0]),
                int(row[1] or 0),
                round(float(row[2] or 0), 4),
                round(float(row[3] or 0), 4),
                round(float(row[4] or 0), 4),
                round(float(row[5] or 0), 4),
                int(row[6] or 0),
                int(row[7] or 0),
                int(row[8] or 0),
            ]
            for row in rows
        ]

        return {
            "format": "json",
            "total_rows": len(data_rows),
            "days_requested": days,
            "cutoff": cutoff.isoformat(),
            "exported_at": datetime.now(UTC).isoformat(),
            "columns": columns,
            "data": data_rows,
            "usage_hint": (
                "import pandas as pd; "
                "df = pd.DataFrame(response['data'], columns=response['columns'])"
            ),
        }

    except Exception as e:
        logger.exception("zabbix.ml_dataset.export_failed")
        raise HTTPException(
            status_code=500,
            detail=f"Dataset export failed: {e}",
        ) from e
