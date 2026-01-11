"""
Monitoring & Webhook Endpoints.

Handles Zabbix webhook alerts and device monitoring.
"""

from datetime import datetime
from typing import Any

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field

from app.api.deps import CurrentUserDep, SessionDep
from app.domains.observability.models.monitoring_model import AlertSeverity, AlertStatus
from app.domains.observability.services.monitoring_service import monitoring_service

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


@router.post("/webhooks/zabbix", summary="Receive Zabbix Alert Webhook")
async def receive_zabbix_webhook(
    session: SessionDep,
    payload: ZabbixWebhookPayload,
) -> dict[str, Any]:
    """
    Receive and process Zabbix webhook alert.

    This endpoint is called by Zabbix when a trigger fires or recovers.
    No authentication required for webhook (should be IP-restricted in production).
    """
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

        return {
            "status": "success",
            "message": f"Alert {'created' if payload.status == 'PROBLEM' else 'resolved'}",
            "alert_id": alert.id if alert.id else None,
        }
    except Exception:
        # [SECURITY] Return graceful error instead of 500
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
    """
    List monitoring alerts with optional filters.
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
    """
    Get only active (unresolved) alerts for dashboard.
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
    """
    Get a specific alert by ID.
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
    """
    Acknowledge an alert.
    """
    alert = await monitoring_service.acknowledge_alert(
        session, alert_id, request.acknowledged_by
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
    """
    Manually resolve an alert.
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
    """
    Get monitoring summary for dashboard widgets.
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
