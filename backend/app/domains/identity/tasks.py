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
    Send a security alert email.
    If SMTP_HOST is configured, sends real email.
    Otherwise, logs as simulation for development.
    """
    from app.core.config import settings

    context = context or {}

    if settings.SMTP_HOST:
        try:
            from email.message import EmailMessage

            import aiosmtplib

            message = EmailMessage()
            message["From"] = f"{settings.SMTP_FROM_NAME} <{settings.SMTP_FROM_EMAIL}>"
            message["To"] = email
            message["Subject"] = f"[CNIAP] Security Alert: {event_type}"

            body = f"Security Event: {event_type}\n"
            for k, v in context.items():
                body += f"{k}: {v}\n"
            message.set_content(body)

            await aiosmtplib.send(
                message,
                hostname=settings.SMTP_HOST,
                port=settings.SMTP_PORT,
                username=settings.SMTP_USER,
                password=settings.SMTP_PASSWORD.get_secret_value()
                if settings.SMTP_PASSWORD
                else None,
                use_tls=settings.SMTP_TLS,
            )
            logger.info("identity.alert_sent.smtp", email=email, event_type=event_type)
            return
        except (ImportError, Exception) as e:
            logger.warning("identity.alert_smtp_failed", error=str(e))

    # Fallback/Simulation Log
    logger.info(
        "identity.alert_sent.simulated",
        email=email,
        event_type=event_type,
        context=context,
        note="SMTP not configured - simulated dispatch",
    )
