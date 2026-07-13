import hashlib
import hmac
from typing import Annotated, Any

from fastapi import APIRouter, Header, HTTPException, Request, status
from pydantic import BaseModel
from structlog import get_logger

from app.core.config import settings
from app.core.rate_limit import get_rate_limit_dependencies

logger = get_logger("integrations.webhook")

router = APIRouter()


class WebhookPayload(BaseModel):
    event: str
    data: dict[str, Any]
    source: str | None = None


def _verify_hmac(body: bytes, signature: str, secret: str) -> bool:
    """Verify HMAC-SHA256 signature.

    Signature format expected: 'sha256=<hex_digest>'
    """
    try:
        algo, provided_digest = signature.split("=", 1)
    except ValueError:
        return False
    if algo != "sha256":
        return False
    expected = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, provided_digest)


def _get_source_secret(source: str) -> str | None:
    """Return the configured HMAC secret for a given webhook source."""
    if source == "zabbix":
        s = settings.ZABBIX_WEBHOOK_SECRET
        return s.get_secret_value() if s else None
    # Global fallback secret for all other sources
    s = settings.WEBHOOK_SECRET
    return s.get_secret_value() if s else None


@router.post(
    "/webhook/{source}",
    summary="Generic Webhook Receiver",
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[*get_rate_limit_dependencies("webhook")],
)
async def receive_webhook(
    source: str,
    request: Request,
    payload: dict[str, Any],
    x_webhook_secret: Annotated[str | None, Header(alias="X-Webhook-Secret")] = None,
    x_hub_signature_256: Annotated[
        str | None,
        Header(alias="X-Hub-Signature-256"),
    ] = None,
) -> dict[str, str]:
    """Receive webhooks from external systems (Zabbix, Slack, RADIUS scripts).
    Authenticated via HMAC-SHA256 or shared secret header.
    Payload is dispatched to background tasks based on source + event.
    """
    # --- 1. HMAC / Secret Verification ---
    configured_secret = _get_source_secret(source)
    if configured_secret:
        raw_body = await request.body()
        # Prefer X-Hub-Signature-256 (GitHub-style), fallback to X-Webhook-Secret comparison
        if x_hub_signature_256:
            if not _verify_hmac(raw_body, x_hub_signature_256, configured_secret):
                logger.warning("webhook.hmac_invalid", source=source)
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid webhook signature",
                )
        elif x_webhook_secret:
            if not hmac.compare_digest(x_webhook_secret, configured_secret):
                logger.warning("webhook.secret_invalid", source=source)
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid webhook secret",
                )
        else:
            logger.warning("webhook.no_auth_provided", source=source)
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Webhook authentication required",
            )

    logger.info(
        "webhook.received",
        source=source,
        payload_keys=list(payload.keys()),
    )

    # --- 2. Source-Specific Dispatch ---
    if source == "zabbix":
        await _dispatch_zabbix(payload)
    elif source == "radius_script":
        await _dispatch_radius_script(payload)
    elif source == "slack":
        # Slack interaction payloads (slash commands / interactive components)
        # Currently acknowledged — extend here when Slack app is configured
        logger.info("webhook.slack.acknowledged", event=payload.get("type"))
    else:
        logger.warning(
            "webhook.unknown_source",
            source=source,
            event=payload.get("event"),
        )

    return {"status": "received", "source": source}


async def _dispatch_zabbix(payload: dict[str, Any]) -> None:
    """Dispatch Zabbix alert webhook → monitoring_alerts + WebSocket + email + Telegram."""
    from app.tasks.notifications import send_alert_email_task, send_telegram_alert_task

    event = payload.get("event", "alert")
    host = payload.get("host") or payload.get("hostname") or "unknown"
    severity = (payload.get("severity") or "warning").lower()
    status_raw = payload.get("status") or payload.get("value") or "PROBLEM"
    status_token = str(status_raw).strip().upper()
    status_val = "PROBLEM" if status_token in {"PROBLEM", "1", "TRUE"} else "OK"
    trigger_name = payload.get("trigger") or payload.get("name") or event
    event_id = payload.get("event_id") or payload.get("eventId") or ""
    trigger_id = payload.get("trigger_id") or payload.get("triggerId") or ""
    host_ip = payload.get("host_ip") or payload.get("ip") or None
    details = {
        "trigger_id": trigger_id,
        "event_id": event_id,
        "status": status_val,
        "value": payload.get("value"),
        "url": payload.get("url"),
    }

    logger.info(
        "webhook.zabbix.dispatching",
        host=host,
        severity=severity,
        trigger=trigger_name,
        status=status_val,
    )

    # [2026-07-11] Persist to monitoring_alerts + push WebSocket
    try:
        from app.core.db import async_session_factory
        from app.domains.observability.services.monitoring_service import monitoring_service

        async with async_session_factory() as session:
            alert = await monitoring_service.handle_zabbix_webhook(
                session=session,
                event_id=str(event_id),
                trigger_id=str(trigger_id),
                trigger_name=trigger_name,
                host=host,
                host_ip=host_ip,
                severity=severity,
                status=status_val,
                event_time=payload.get("event_time") or payload.get("timestamp") or "",
            )
            logger.info("webhook.zabbix.alert_persisted", alert_id=alert.id if alert else None, host=host)
    except Exception:
        logger.exception("webhook.zabbix.persist_failed", host=host)

    # Send email alert to configured admin recipients
    admin_recipients = settings.FIRST_SUPERUSER_EMAIL
    if admin_recipients:
        try:
            await send_alert_email_task.kiq(
                to=[admin_recipients],
                alert_title=trigger_name,
                severity=severity,
                host=host,
                details=details,
            )
        except Exception:
            logger.exception("webhook.zabbix.email_dispatch_failed", host=host)

    # Send Telegram alert
    try:
        await send_telegram_alert_task.kiq(
            title=f"[Zabbix] {trigger_name}",
            severity=severity,
            host=host,
            details=details,
        )
    except Exception:
        logger.exception("webhook.zabbix.telegram_dispatch_failed", host=host)


async def _dispatch_radius_script(payload: dict[str, Any]) -> None:
    """Dispatch RADIUS script output webhook.

    RADIUS scripts (post-auth, accounting) can push events here for
    real-time processing without polling.
    """
    event = payload.get("event", "unknown")
    username = payload.get("username") or payload.get("User-Name")

    logger.info(
        "webhook.radius_script.received",
        event=event,
        username=username,
        keys=list(payload.keys()),
    )

    # Quota exceeded: trigger quota warning notification
    if event == "quota_exceeded":
        from app.tasks.notifications import send_quota_warning_task

        try:
            await send_quota_warning_task.kiq(
                username=username or "unknown",
                used_bytes=payload.get("used_bytes", 0),
                quota_bytes=payload.get("quota_bytes", 0),
            )
        except Exception:
            logger.exception(
                "webhook.radius_script.quota_dispatch_failed",
                username=username,
            )

    # Authentication failure event (potential brute-force)
    elif event == "auth_failure":
        logger.warning(
            "webhook.radius_script.auth_failure",
            username=username,
            nas_ip=payload.get("NAS-IP-Address"),
            reason=payload.get("reason"),
        )
