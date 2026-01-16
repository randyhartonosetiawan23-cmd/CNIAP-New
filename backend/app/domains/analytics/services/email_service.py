"""
Email Service - Consolidated Async Implementation.

Handles sending emails via SMTP for reports, alerts, and notifications.

[OWASP A09] All email sends are logged for audit.
[SECURITY] SMTP credentials from environment only.
"""

from __future__ import annotations

import mimetypes
from email.message import EmailMessage
from typing import Any

import aiosmtplib
from structlog import get_logger

from app.core.config import settings

logger = get_logger("service.email")


class EmailService:
    """
    Async Email Service using aiosmtplib.

    This is the consolidated email service - all email operations should use this.
    """

    def _is_configured(self) -> bool:
        """Check if SMTP is properly configured."""
        return bool(
            settings.SMTP_HOST and settings.SMTP_USER and settings.SMTP_PASSWORD
        )

    async def send_email(
        self,
        to: str | list[str],
        subject: str,
        body: str,
        html: str | None = None,
        cc: list[str] | None = None,
        bcc: list[str] | None = None,
        attachments: list[dict[str, str | bytes]] | None = None,
    ) -> bool:
        """
        Send an email with optional attachments.

        Args:
            to: Single email or list of recipient email addresses.
            subject: Email subject.
            body: Plain text body of the email.
            html: Optional HTML content of the email.
            cc: Optional CC recipients.
            bcc: Optional BCC recipients.
            attachments: List of dicts with 'filename' and 'content' (bytes).

        Returns:
            True if sent successfully, False otherwise.
        """
        if not self._is_configured():
            logger.warning("email.not_configured", to=to, subject=subject)
            return False

        # Normalize to list
        to_emails = [to] if isinstance(to, str) else list(to)

        message = EmailMessage()
        smtp_from = getattr(settings, "SMTP_FROM_EMAIL", None) or getattr(
            settings, "SMTP_FROM", "noreply@cniap.local"
        )
        from_name = getattr(settings, "SMTP_FROM_NAME", "CNIAP")
        message["From"] = f"{from_name} <{smtp_from}>"
        message["To"] = ", ".join(to_emails)
        message["Subject"] = subject

        if cc:
            message["Cc"] = ", ".join(cc)
        if bcc:
            message["Bcc"] = ", ".join(bcc)

        # Set content
        message.set_content(body, subtype="plain")
        if html:
            message.add_alternative(html, subtype="html")

        # Handle attachments
        if attachments:
            for attachment in attachments:
                filename = str(attachment.get("filename", "attachment"))
                content = attachment.get("content")

                if not content:
                    continue

                # Guess MIME type or default to octet-stream
                ctype, encoding = mimetypes.guess_type(filename)
                if ctype is None or encoding is not None:
                    ctype = "application/octet-stream"

                maintype, subtype = ctype.split("/", 1)

                message.add_attachment(
                    content,
                    maintype=maintype,
                    subtype=subtype,
                    filename=filename,
                )

        try:
            # Build recipient list
            recipients = list(to_emails)
            if cc:
                recipients.extend(cc)
            if bcc:
                recipients.extend(bcc)

            await aiosmtplib.send(
                message,
                hostname=settings.SMTP_HOST,
                port=settings.SMTP_PORT,
                username=settings.SMTP_USER,
                password=(
                    settings.SMTP_PASSWORD.get_secret_value()
                    if settings.SMTP_PASSWORD
                    else None
                ),
                use_tls=getattr(settings, "SMTP_TLS", True),
            )
            logger.info("email.sent", recipients=to_emails, subject=subject)
            return True
        except Exception as e:
            logger.exception("email.send.failed", error=str(e), to=to_emails)
            return False

    async def send_alert_notification(
        self,
        to: str | list[str],
        alert_title: str,
        severity: str,
        host: str,
        details: dict[str, Any] | None = None,
    ) -> bool:
        """
        Send a monitoring/alert notification email.

        Args:
            to: Recipient(s).
            alert_title: Alert title/name.
            severity: Alert severity level.
            host: Affected host.
            details: Additional alert details.

        Returns:
            True if sent successfully.
        """
        severity_colors = {
            "critical": "#dc3545",
            "high": "#fd7e14",
            "warning": "#ffc107",
            "info": "#17a2b8",
            "low": "#28a745",
        }
        color = severity_colors.get(severity.lower(), "#6c757d")

        details_html = ""
        if details:
            details_items = "".join(
                f"<tr><td style='padding:4px 8px;border:1px solid #ddd;'><strong>{k}</strong></td>"
                f"<td style='padding:4px 8px;border:1px solid #ddd;'>{v}</td></tr>"
                for k, v in details.items()
            )
            details_html = f"""
            <h3>Details</h3>
            <table style='border-collapse:collapse;width:100%;'>
                {details_items}
            </table>
            """

        html_body = f"""
        <html>
        <body style='font-family:Arial,sans-serif;'>
            <div style='background:{color};color:white;padding:16px;border-radius:4px 4px 0 0;'>
                <h2 style='margin:0;'>🚨 {alert_title}</h2>
            </div>
            <div style='padding:16px;border:1px solid #ddd;border-top:none;'>
                <p><strong>Host:</strong> {host}</p>
                <p><strong>Severity:</strong> <span style='color:{color};font-weight:bold;'>{severity.upper()}</span></p>
                {details_html}
            </div>
            <div style='padding:8px;background:#f8f9fa;border:1px solid #ddd;border-top:none;font-size:12px;color:#6c757d;'>
                This is an automated alert from CNIAP Monitoring System.
            </div>
        </body>
        </html>
        """

        plain_body = f"""
CNIAP Alert: {alert_title}

Host: {host}
Severity: {severity.upper()}

{f"Details: {details}" if details else ""}

This is an automated alert from CNIAP Monitoring System.
        """.strip()

        return await self.send_email(
            to=to,
            subject=f"[{severity.upper()}] {alert_title} - {host}",
            body=plain_body,
            html=html_body,
        )

    async def send_report_email(
        self,
        to: str | list[str],
        report_name: str,
        report_date: str,
        body_text: str = "Please find the attached report.",
        attachments: list[dict[str, str | bytes]] | None = None,
    ) -> bool:
        """
        Send a report email with optional attachment.

        Args:
            to: Recipient(s).
            report_name: Name of the report.
            report_date: Date range or date of report.
            body_text: Email body text.
            attachments: Report file attachments.

        Returns:
            True if sent successfully.
        """
        html_body = f"""
        <html>
        <body style='font-family:Arial,sans-serif;'>
            <div style='background:#0d6efd;color:white;padding:16px;border-radius:4px 4px 0 0;'>
                <h2 style='margin:0;'>📊 {report_name}</h2>
            </div>
            <div style='padding:16px;border:1px solid #ddd;border-top:none;'>
                <p><strong>Report Date:</strong> {report_date}</p>
                <p>{body_text}</p>
            </div>
            <div style='padding:8px;background:#f8f9fa;border:1px solid #ddd;border-top:none;font-size:12px;color:#6c757d;'>
                Generated by CNIAP Analytics System.
            </div>
        </body>
        </html>
        """

        return await self.send_email(
            to=to,
            subject=f"CNIAP Report: {report_name} - {report_date}",
            body=body_text,
            html=html_body,
            attachments=attachments,
        )


# Global instance
email_service = EmailService()
