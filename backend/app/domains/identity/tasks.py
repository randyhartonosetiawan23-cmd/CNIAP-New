"""
Identity Domain Background Tasks.
Handles async notifications and side effects for security events.
"""

from structlog import get_logger

from app.core.taskiq_broker import create_task

logger = get_logger("task.identity")


@create_task(task_name="identity.send_security_alert", max_retries=3)
async def send_security_alert(
    email: str,
    event_type: str,
    context: dict | None = None,
) -> None:
    """
    Simulate sending a security alert email.
    In real implementation, this would integrate with SMTP/SendGrid.
    """
    context = context or {}
    logger.info(
        "identity.alert_sent",
        email=email,
        event_type=event_type,
        context=context,
        note="Simulated Email Dispatch",
    )
