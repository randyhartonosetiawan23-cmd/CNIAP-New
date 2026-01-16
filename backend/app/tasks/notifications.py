"""
Email Notification Tasks for TaskIQ.

[OWASP A09] All email operations logged.
[ASYNC] Non-blocking email sending via worker.
"""

from typing import Any

from structlog import get_logger

from app.core.taskiq_broker import broker
from app.domains.analytics.services.email_service import email_service

logger = get_logger("tasks.notifications")


@broker.task(task_name="notifications.send_email")
async def send_email_task(
    to: str | list[str],
    subject: str,
    body: str,
    html: str | None = None,
    cc: list[str] | None = None,
    bcc: list[str] | None = None,
) -> dict[str, Any]:
    """
    [ASYNC] Send email in background worker.

    Usage:
        await send_email_task.kiq(
            to="admin@campus.edu",
            subject="Test",
            body="Hello",
        )
    """
    logger.info(
        "tasks.email.sending",
        to=to,
        subject=subject,
    )

    success = await email_service.send_email(
        to=to,
        subject=subject,
        body=body,
        html=html,
        cc=cc,
        bcc=bcc,
    )

    return {"success": success, "to": to, "subject": subject}


@broker.task(task_name="notifications.send_alert")
async def send_alert_email_task(
    to: str | list[str],
    alert_title: str,
    severity: str,
    host: str,
    details: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """
    [ASYNC] Send Zabbix/monitoring alert email.

    Usage (from monitoring_service or zabbix webhook):
        await send_alert_email_task.kiq(
            to=["admin1@campus.edu", "admin2@campus.edu"],
            alert_title="Interface eth0 down",
            severity="high",
            host="ap-building-a-01",
            details={"trigger_id": "12345", "event_time": "..."},
        )
    """
    logger.info(
        "tasks.alert_email.sending",
        to=to,
        alert=alert_title,
        severity=severity,
        host=host,
    )

    success = await email_service.send_alert_notification(
        to=to,
        alert_title=alert_title,
        severity=severity,
        host=host,
        details=details,
    )

    return {
        "success": success,
        "alert": alert_title,
        "severity": severity,
        "host": host,
    }


@broker.task(task_name="notifications.send_batch_emails")
async def send_batch_emails_task(
    recipients: list[str],
    subject: str,
    body: str,
    html: str | None = None,
) -> dict[str, Any]:
    """
    [ASYNC] Send same email to multiple recipients (individually).

    For GDPR compliance, each recipient gets their own email.
    """
    success_count = 0
    fail_count = 0

    for recipient in recipients:
        if await email_service.send_email(
            to=recipient,
            subject=subject,
            body=body,
            html=html,
        ):
            success_count += 1
        else:
            fail_count += 1

    logger.info(
        "tasks.batch_email.complete",
        total=len(recipients),
        success=success_count,
        failed=fail_count,
    )

    return {
        "total": len(recipients),
        "success": success_count,
        "failed": fail_count,
    }


# =============================================================================
# TELEGRAM NOTIFICATION TASKS
# =============================================================================


@broker.task(task_name="notifications.send_telegram")
async def send_telegram_task(
    text: str,
    chat_id: str | None = None,
    parse_mode: str = "HTML",
) -> dict[str, Any]:
    """
    [ASYNC] Send Telegram message in background worker.

    Usage:
        await send_telegram_task.kiq(
            text="<b>Alert:</b> Something happened",
            chat_id="123456789",  # Optional, uses default if None
        )
    """
    from app.services.telegram_service import telegram_service

    logger.info("tasks.telegram.sending", chat_id=chat_id or "default")

    success = await telegram_service.send_message(
        text=text,
        chat_id=chat_id,
        parse_mode=parse_mode,
    )

    return {"success": success, "chat_id": chat_id}


@broker.task(task_name="notifications.send_telegram_alert")
async def send_telegram_alert_task(
    title: str,
    severity: str,
    host: str,
    details: dict[str, Any] | None = None,
    chat_id: str | None = None,
) -> dict[str, Any]:
    """
    [ASYNC] Send formatted Telegram alert.

    Usage:
        await send_telegram_alert_task.kiq(
            title="Interface down",
            severity="critical",
            host="ap-building-a",
            details={"trigger": "12345"},
        )
    """
    from app.services.telegram_service import telegram_service

    logger.info(
        "tasks.telegram_alert.sending",
        title=title,
        severity=severity,
        host=host,
    )

    success = await telegram_service.send_alert(
        title=title,
        severity=severity,
        host=host,
        details=details,
        chat_id=chat_id,
    )

    return {"success": success, "title": title, "severity": severity}


@broker.task(task_name="notifications.send_quota_warning")
async def send_quota_warning_task(
    username: str,
    usage_mb: float,
    limit_mb: float,
    percent: float,
    channels: list[str] | None = None,
) -> dict[str, Any]:
    """
    [ASYNC] Send quota warning via multiple channels.

    Channels: ["email", "telegram"]
    """
    channels = channels or ["telegram"]
    results: dict[str, bool] = {}

    if "telegram" in channels:
        from app.services.telegram_service import telegram_service

        results["telegram"] = await telegram_service.send_quota_warning(
            username=username,
            usage_mb=usage_mb,
            limit_mb=limit_mb,
            percent=percent,
        )

    if "email" in channels:
        # Email notification (would need user email lookup)
        logger.info("tasks.quota_warning.email_skipped", reason="not_implemented_yet")
        results["email"] = False

    logger.info(
        "tasks.quota_warning.complete",
        username=username,
        percent=percent,
        results=results,
    )

    return {"username": username, "percent": percent, "results": results}
