"""
Email Notification Service.

[OWASP A09] All email sends are logged for audit.
[SECURITY] SMTP credentials from environment only.
"""

from __future__ import annotations

import smtplib
from email.message import EmailMessage
from typing import Any

from structlog import get_logger

from app.core.config import settings

logger = get_logger("service.email")


class EmailConfig:
    """SMTP Configuration from environment."""

    SMTP_HOST: str = getattr(settings, "SMTP_HOST", "smtp.gmail.com")
    SMTP_PORT: int = getattr(settings, "SMTP_PORT", 587)
    SMTP_USER: str = getattr(settings, "SMTP_USER", "")
    SMTP_PASSWORD: str = getattr(settings, "SMTP_PASSWORD", "")
    SMTP_FROM: str = getattr(settings, "SMTP_FROM", "noreply@campus.nms")
    SMTP_TLS: bool = getattr(settings, "SMTP_TLS", True)

    @classmethod
    def is_configured(cls) -> bool:
        return bool(cls.SMTP_USER and cls.SMTP_PASSWORD)


class EmailService:
    """
    SMTP Email Service for notifications.

    [SECURITY] Credentials never logged.
    [RELIABILITY] Connection errors handled gracefully.
    """

    def __init__(self) -> None:
        self.config = EmailConfig

    def send_email(
        self,
        to: str | list[str],
        subject: str,
        body: str,
        html: str | None = None,
        cc: list[str] | None = None,
        bcc: list[str] | None = None,
    ) -> bool:
        """
        Send email synchronously.

        Returns True if sent successfully.
        """
        if not self.config.is_configured():
            logger.warning("email.not_configured", to=to, subject=subject)
            return False

        # Build message
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = self.config.SMTP_FROM
        msg["To"] = to if isinstance(to, str) else ", ".join(to)

        if cc:
            msg["Cc"] = ", ".join(cc)
        if bcc:
            msg["Bcc"] = ", ".join(bcc)

        msg.set_content(body)
        if html:
            msg.add_alternative(html, subtype="html")

        try:
            with smtplib.SMTP(self.config.SMTP_HOST, self.config.SMTP_PORT) as server:
                if self.config.SMTP_TLS:
                    server.starttls()
                server.login(self.config.SMTP_USER, self.config.SMTP_PASSWORD)

                # Get all recipients
                recipients = [to] if isinstance(to, str) else list(to)
                if cc:
                    recipients.extend(cc)
                if bcc:
                    recipients.extend(bcc)

                server.sendmail(self.config.SMTP_FROM, recipients, msg.as_string())

            logger.info(
                "email.sent",
                to=to,
                subject=subject,
            )
            return True
            # Fallthrough to commit success log
        except smtplib.SMTPException as e:
            logger.exception(
                "email.send_failed",
                to=to,
                subject=subject,
                error=str(e),
            )
            return False
            return False
        except Exception as e:
            logger.exception("email.unexpected_error", error=str(e))
            return False

    def send_alert_notification(
        self,
        to: str | list[str],
        alert_title: str,
        severity: str,
        host: str,
        details: dict[str, Any] | None = None,
    ) -> bool:
        """
        Send formatted alert notification email.
        """
        severity_emoji = {
            "disaster": "🔴",
            "high": "🟠",
            "average": "🟡",
            "warning": "⚠️",
            "info": "i",
        }.get(severity.lower(), "❓")

        subject = f"{severity_emoji} CNIAP Alert: {alert_title}"

        body = f"""
CNIAP Network Alert
==================

Severity: {severity.upper()}
Host: {host}
Alert: {alert_title}

Details:
{self._format_details(details)}

---
This is an automated message from CNIAP monitoring system.
"""

        html = f"""
<!DOCTYPE html>
<html>
<head>
    <style>
        body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }}
        .container {{ max-width: 600px; margin: 0 auto; padding: 20px; }}
        .header {{ background: linear-gradient(135deg, #1e3a5f 0%, #2c5282 100%); color: white; padding: 20px; border-radius: 8px 8px 0 0; }}
        .content {{ background: #f8fafc; padding: 20px; border: 1px solid #e2e8f0; }}
        .severity {{ display: inline-block; padding: 4px 12px; border-radius: 4px; font-weight: bold; }}
        .severity-disaster {{ background: #dc2626; color: white; }}
        .severity-high {{ background: #ea580c; color: white; }}
        .severity-average {{ background: #d97706; color: white; }}
        .severity-warning {{ background: #fbbf24; color: black; }}
        .severity-info {{ background: #3b82f6; color: white; }}
        .footer {{ padding: 10px; text-align: center; font-size: 12px; color: #64748b; }}
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h2 style="margin: 0;">{severity_emoji} CNIAP Network Alert</h2>
        </div>
        <div class="content">
            <p><strong>Severity:</strong> <span class="severity severity-{severity.lower()}">{severity.upper()}</span></p>
            <p><strong>Host:</strong> {host}</p>
            <p><strong>Alert:</strong> {alert_title}</p>
            {self._format_details_html(details)}
        </div>
        <div class="footer">
            This is an automated message from CNIAP monitoring system.
        </div>
    </div>
</body>
</html>
"""

        return self.send_email(to=to, subject=subject, body=body, html=html)

    def _format_details(self, details: dict[str, Any] | None) -> str:
        if not details:
            return "No additional details."
        return "\n".join(f"  - {k}: {v}" for k, v in details.items())

    def _format_details_html(self, details: dict[str, Any] | None) -> str:
        if not details:
            return ""
        items = "".join(
            f"<li><strong>{k}:</strong> {v}</li>" for k, v in details.items()
        )
        return f"<ul>{items}</ul>"


# Singleton
email_service = EmailService()
