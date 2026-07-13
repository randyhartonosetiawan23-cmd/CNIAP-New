from datetime import UTC, datetime, timedelta
import hmac
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Header, HTTPException, status
from pydantic import BaseModel, Field
from structlog import get_logger

from app.api.deps import CurrentUserDep, SessionDep
from app.core.config import settings
from app.core.rate_limit import get_rate_limit_dependencies
from app.core.upstream import require_service
from app.domains.observability.models.monitoring_model import (
    AlertSeverity,
    AlertStatus,
)
from app.domains.observability.services.monitoring_service import monitoring_service
from app.domains.observability.services.zabbix_service import (
    ZabbixAPIError,
    zabbix_service,
)

"""
Monitoring & Webhook Endpoints.

Handles Zabbix webhook alerts and device monitoring.
"""

logger = get_logger("api.monitoring")

router = APIRouter()


# =============================================================================
# SCHEMAS
# =============================================================================


class ZabbixWebhookPayload(BaseModel):
    """Zabbix webhook payload."""

    event_id: str
    trigger_id: str
    trigger_name: str
    host: str
    host_ip: str | None = None
    severity: str = "Information"  # Disaster, High, Average, Warning, Information
    status: str = "PROBLEM"  # PROBLEM or OK
    event_time: str
    recovery_time: str | None = None


class AlertResponse(BaseModel):
    """Alert response model."""

    id: int
    source: str
    external_id: str | None
    host: str
    host_ip: str | None
    severity: str
    title: str
    description: str | None
    status: str
    triggered_at: datetime
    acknowledged_at: datetime | None
    acknowledged_by: str | None
    resolved_at: datetime | None


class AcknowledgeRequest(BaseModel):
    """Acknowledge request."""

    acknowledged_by: str = Field(max_length=100)


# =============================================================================
# WEBHOOK ENDPOINTS
# =============================================================================


@router.post(
    "/webhooks/zabbix",
    summary="Receive Zabbix Alert Webhook",
    dependencies=get_rate_limit_dependencies("webhook"),
)
async def receive_zabbix_webhook(
    session: SessionDep,
    payload: ZabbixWebhookPayload,
    x_webhook_secret: Annotated[str | None, Header(alias="X-Webhook-Secret")] = None,
) -> dict[str, Any]:
    """Receive and process Zabbix webhook alert.

    [2026-07-11] [randyhartonosetiawan23@mhs.politala.ac.id]
    CHANGE  : Require configured shared-secret authentication on legacy Zabbix webhook endpoint.
    REASON  : Prevent unauthenticated alert injection; generic webhook endpoint already supports the same header.
    IMPACT  : Legacy monitoring webhook callers must send X-Webhook-Secret when a secret is configured.
    REF     : none
    """
    configured_secret = settings.ZABBIX_WEBHOOK_SECRET or settings.WEBHOOK_SECRET
    if configured_secret:
        expected = configured_secret.get_secret_value()
        if not x_webhook_secret or not hmac.compare_digest(x_webhook_secret, expected):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid webhook secret")

    try:
        alert = await monitoring_service.handle_zabbix_webhook(
            session,
            event_id=payload.event_id,
            trigger_id=payload.trigger_id,
            trigger_name=payload.trigger_name,
            host=payload.host,
            host_ip=payload.host_ip,
            severity=payload.severity,
            status=payload.status,
            event_time=payload.event_time,
            recovery_time=payload.recovery_time,
        )

        action = "created" if payload.status == "PROBLEM" else "resolved"
        return {
            "status": "success",
            "message": f"Alert {action}",
            "alert_id": alert.id if alert.id else None,
        }
    except Exception as e:
        logger.debug("monitoring.webhook.zabbix.failed", error=str(e))
        logger.exception("monitoring.webhook.zabbix.error", event_id=payload.event_id)
        return {"status": "error", "message": "Webhook processing failed"}


# =============================================================================
# ALERT ENDPOINTS
# =============================================================================


@router.get("/alerts", summary="List Monitoring Alerts")
async def list_alerts(
    session: SessionDep,
    current_user: CurrentUserDep,
    status: AlertStatus | None = None,
    severity: AlertSeverity | None = None,
    host: str | None = None,
    limit: int = 100,
) -> dict[str, Any]:
    """List monitoring alerts with optional filters.
    """
    alerts = await monitoring_service.get_alerts(
        session,
        status=status,
        severity=severity,
        host=host,
        limit=limit,
    )

    return {
        "status": "success",
        "data": [
            AlertResponse(
                id=a.id,
                source=a.source.value,
                external_id=a.external_id,
                host=a.host,
                host_ip=a.host_ip,
                severity=a.severity.value,
                title=a.title,
                description=a.description,
                status=a.status.value,
                triggered_at=a.triggered_at,
                acknowledged_at=a.acknowledged_at,
                acknowledged_by=a.acknowledged_by,
                resolved_at=a.resolved_at,
            )
            for a in alerts
        ],
        "count": len(alerts),
    }


@router.get("/alerts/active", summary="Get Active Alerts")
async def get_active_alerts(
    session: SessionDep,
    current_user: CurrentUserDep,
    limit: int = 50,
) -> dict[str, Any]:
    """Get only active (unresolved) alerts for dashboard.
    """
    alerts = await monitoring_service.get_active_alerts(session, limit=limit)

    return {
        "status": "success",
        "data": [
            AlertResponse(
                id=a.id,
                source=a.source.value,
                external_id=a.external_id,
                host=a.host,
                host_ip=a.host_ip,
                severity=a.severity.value,
                title=a.title,
                description=a.description,
                status=a.status.value,
                triggered_at=a.triggered_at,
                acknowledged_at=a.acknowledged_at,
                acknowledged_by=a.acknowledged_by,
                resolved_at=a.resolved_at,
            )
            for a in alerts
        ],
        "count": len(alerts),
    }


@router.get("/alerts/{alert_id}", summary="Get Alert by ID")
async def get_alert(
    session: SessionDep,
    current_user: CurrentUserDep,
    alert_id: int,
) -> dict[str, Any]:
    """Get a specific alert by ID.
    """
    alert = await monitoring_service.get_alert_by_id(session, alert_id)

    if not alert:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Alert not found",
        )

    return {
        "status": "success",
        "data": AlertResponse(
            id=alert.id,
            source=alert.source.value,
            external_id=alert.external_id,
            host=alert.host,
            host_ip=alert.host_ip,
            severity=alert.severity.value,
            title=alert.title,
            description=alert.description,
            status=alert.status.value,
            triggered_at=alert.triggered_at,
            acknowledged_at=alert.acknowledged_at,
            acknowledged_by=alert.acknowledged_by,
            resolved_at=alert.resolved_at,
        ),
    }


@router.post("/alerts/{alert_id}/acknowledge", summary="Acknowledge Alert")
async def acknowledge_alert(
    session: SessionDep,
    current_user: CurrentUserDep,
    alert_id: int,
    request: AcknowledgeRequest,
) -> dict[str, Any]:
    """Acknowledge an alert.
    """
    alert = await monitoring_service.acknowledge_alert(
        session,
        alert_id,
        request.acknowledged_by,
    )

    if not alert:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Alert not found",
        )

    return {
        "status": "success",
        "message": "Alert acknowledged",
        "data": {"id": alert.id, "status": alert.status.value},
    }


@router.post("/alerts/{alert_id}/resolve", summary="Resolve Alert")
async def resolve_alert(
    session: SessionDep,
    current_user: CurrentUserDep,
    alert_id: int,
) -> dict[str, Any]:
    """Manually resolve an alert.
    """
    alert = await monitoring_service.resolve_alert(session, alert_id)

    if not alert:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Alert not found",
        )

    return {
        "status": "success",
        "message": "Alert resolved",
        "data": {"id": alert.id, "status": alert.status.value},
    }


# =============================================================================
# SUMMARY ENDPOINTS
# =============================================================================


@router.get("/summary", summary="Get Monitoring Summary")
async def get_monitoring_summary(
    session: SessionDep,
    current_user: CurrentUserDep,
) -> dict[str, Any]:
    """Get monitoring summary for dashboard widgets.
    """
    alert_summary = await monitoring_service.get_alert_summary(session)
    device_summary = await monitoring_service.get_device_status_summary(session)

    return {
        "status": "success",
        "data": {
            "alerts": alert_summary,
            "devices": device_summary,
        },
    }


# =============================================================================
# NETWORK CORRELATION ENDPOINTS
# =============================================================================


@router.get("/network/health", summary="Get Network Health Assessment")
async def get_network_health(
    current_user: CurrentUserDep,
) -> dict[str, Any]:
    """Get comprehensive network health assessment.

    Returns:
        - Overall health status (healthy, degraded, critical)
        - Health score (0-100)
        - Active incident count
        - Degraded services list
        - Top issues with recommendations

    """
    from app.domains.observability.services.correlation_service import (
        correlation_service,
    )

    health = await correlation_service.get_network_health()

    return {
        "status": "success",
        "data": {
            "status": health.status,
            "score": health.score,
            "active_incidents": health.active_incidents,
            "critical_issues": health.critical_issues,
            "degraded_services": health.degraded_services,
            "recommendations": health.recommendations,
            "last_updated": health.last_updated.isoformat(),
        },
    }


@router.get("/network/correlations", summary="Get Correlated Events")
async def get_correlated_events(
    current_user: CurrentUserDep,
    severity: str | None = None,
    correlation_type: str | None = None,
    include_resolved: bool = False,
) -> dict[str, Any]:
    """Get correlated network events with actionable insights.

    Correlations group related events from multiple sources:
    - Zabbix infrastructure alerts
    - FreeRADIUS authentication events
    - Flow anomalies from Rust engine
    - SNMP/CoA events from Go engine
    """
    from app.domains.observability.services.correlation_service import (
        CorrelationSeverity,
        CorrelationType,
        correlation_service,
    )

    # Parse filters
    sev = CorrelationSeverity(severity) if severity else None
    ctype = CorrelationType(correlation_type) if correlation_type else None

    events = await correlation_service.get_correlated_events(
        severity=sev,
        correlation_type=ctype,
        include_resolved=include_resolved,
    )

    return {
        "status": "success",
        "data": [e.to_dict() for e in events],
        "total": len(events),
    }


@router.post("/network/correlations/sync", summary="Sync with Zabbix")
async def sync_correlations(
    current_user: CurrentUserDep,
) -> dict[str, Any]:
    """Trigger sync of Zabbix problems into correlation engine.

    This ingests current Zabbix problems and runs correlation analysis.
    """
    from app.domains.observability.services.correlation_service import (
        correlation_service,
    )

    events_synced = await correlation_service.sync_with_zabbix()
    correlations = await correlation_service.correlate_events()
    corr_count = len(correlations)

    return {
        "status": "success",
        "message": f"Synced {events_synced} events, found {corr_count} correlations",
        "correlations_found": corr_count,
    }


@router.post(
    "/network/correlations/{event_id}/acknowledge",
    summary="Acknowledge Correlated Event",
)
async def acknowledge_correlation(
    current_user: CurrentUserDep,
    event_id: str,
) -> dict[str, Any]:
    """Acknowledge a correlated event group."""
    from app.domains.observability.services.correlation_service import (
        correlation_service,
    )

    try:
        uid = UUID(event_id)
    except ValueError as err:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid event ID format",
        ) from err

    success = await correlation_service.acknowledge_event(
        uid,
        by_user=current_user.email,
    )

    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Correlated event not found",
        )

    return {"status": "success", "message": "Event acknowledged"}


# =============================================================================
# SYSTEM METRICS ENDPOINT (Infrastructure Gauges)
# =============================================================================


@router.get("/system/metrics", summary="Get System Metrics (CPU, Memory, Network)")
async def get_system_metrics(
    session: SessionDep,
    current_user: CurrentUserDep,
) -> dict[str, Any]:
    """[INFRASTRUCTURE] Get real-time system performance metrics for the Gauge charts.

    Returns:
    - cpu: Proxy from active session load (0-100)
    - memory: Proxy from active data volume (0-100)
    - network: Proxy from bandwidth utilization last hour (0-100)

    Note: Actual server CPU/RAM metrics sourced via Zabbix (see /zabbix/hosts).
    This endpoint provides NMS-level network metrics derived from RADIUS data.

    """
    from sqlalchemy import text
    from sqlalchemy.exc import SQLAlchemyError as SAError

    now = datetime.now(UTC)
    cutoff_1h = now - timedelta(hours=1)
    cutoff_24h = now - timedelta(hours=24)

    try:
        # Sessions and bandwidth from last hour vs last 24h
        query = text(
            """
            SELECT
                COUNT(*) FILTER (WHERE acctstoptime IS NULL) AS active_sessions,
                COUNT(*) FILTER (WHERE acctstarttime >= :cutoff_1h) AS sessions_1h,
                COALESCE(SUM(acctinputoctets + acctoutputoctets) FILTER (
                    WHERE acctstarttime >= :cutoff_1h), 0) AS bytes_1h,
                COALESCE(SUM(acctinputoctets + acctoutputoctets) FILTER (
                    WHERE acctstarttime >= :cutoff_24h), 0) AS bytes_24h
            FROM radacct
            WHERE acctstarttime >= :cutoff_24h
            """,
        )
        result = await session.execute(
            query,
            {"cutoff_1h": cutoff_1h, "cutoff_24h": cutoff_24h},
        )
        row = result.fetchone()

        if row:
            active_sessions = int(row[0] or 0)
            bytes_1h = int(row[2] or 0)
            bytes_24h = int(row[3] or 1)

            # CPU proxy: normalized active session count (0-100)
            # Assuming >500 active sessions = 100% load
            cpu = min(100, int((active_sessions / 500.0) * 100))

            # Memory proxy: hourly session spike ratio
            # Sessions in last hour vs expected hourly avg (bytes_24h / 24)
            expected_hourly_bytes = bytes_24h / 24
            memory = min(100, int((bytes_1h / max(expected_hourly_bytes, 1)) * 70))

            # Network: recent throughput vs 24h average
            network = min(100, int((bytes_1h / max(bytes_24h / 24, 1)) * 100))

            return {"cpu": cpu, "memory": memory, "network": network}

    except SAError:
        logger.warning("monitoring.load_metrics.db_error", exc_info=True)

    # Return zeros if no data
    return {"cpu": 0, "memory": 0, "network": 0}


@router.get("/problems/active", summary="Active Problems (Zabbix Alias)")
async def get_active_problems(
    current_user: CurrentUserDep,
) -> list[dict[str, Any]]:
    """Alias for /zabbix/problems — returns currently active problems with
    severity >= Warning (2).  Used by dashboard widgets.
    """
    logger.info("monitoring.problems.active", user=current_user.username)
    await require_service("zabbix")
    try:
        return await zabbix_service.get_problems(severity_min=2, limit=100)
    except ZabbixAPIError as e:
        raise HTTPException(
            status_code=502,
            detail=f"Zabbix API error: {e.message}",
        ) from e


@router.get(
    "/health/nas",
    summary="Check Real-Time NAS Health",
    dependencies=get_rate_limit_dependencies("default"),
)
async def check_nas_health(
    session: SessionDep,
    current_user: CurrentUserDep,
    ip: str,
) -> dict[str, Any]:
    """[HARDWARE] Validate real-time NAS connectivity (MikroTik/Radius).
    Checks REST API and triggers SNMP discovery.
    """
    try:
        return await monitoring_service.check_nas_health(session, ip=ip)
    except Exception as e:
        logger.exception("monitoring.nas_health.api_failed", ip=ip)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Health check failed: {e}",
        ) from e
