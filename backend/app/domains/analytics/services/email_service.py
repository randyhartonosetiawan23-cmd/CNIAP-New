"""
Email Service.

Handles sending emails via SMTP for reports and alerts.
"""

from __future__ import annotations

import mimetypes
from email.message import EmailMessage

import aiosmtplib
from structlog import get_logger

from app.core.config import settings

logger = get_logger("service.notifications.email")


class EmailService:
    """
    Async Email Service using aiosmtplib.
    """

    async def send_email(
        self,
        to_emails: list[str],
        subject: str,
        body_html: str,
        attachments: list[dict[str, str | bytes]] | None = None,
    ) -> bool:
        """
        Send an email with optional attachments.

        Args:
            to_emails: List of recipient email addresses.
            subject: Email subject.
            body_html: HTML content of the email.
            attachments: List of dicts with 'filename' and 'content' (bytes).
        """
        if not settings.SMTP_HOST:
            logger.warning("email.send.skipped", reason="SMTP_HOST_NOT_SET")
            return False

        message = EmailMessage()
        message["From"] = f"{settings.SMTP_FROM_NAME} <{settings.SMTP_FROM_EMAIL}>"
        message["To"] = ", ".join(to_emails)
        message["Subject"] = subject
        message.set_content("Please enable HTML to view this message.", subtype="plain")
        message.add_alternative(body_html, subtype="html")

        if attachments:
            for attachment in attachments:
                filename = attachment.get("filename", "attachment")
                content = attachment.get("content")

                if not content:
                    continue

                # Guess MIME type or default to octet-stream
                ctype, encoding = mimetypes.guess_type(filename)
                if ctype is None or encoding is not None:
                    # No guess could be made, or the file is encoded (compressed), so
                    # use a generic bag-of-bits type.
                    ctype = "application/octet-stream"

                maintype, subtype = ctype.split("/", 1)

                message.add_attachment(
                    content,
                    maintype=maintype,
                    subtype=subtype,
                    filename=filename,
                )

        try:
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
                use_tls=settings.SMTP_TLS,
            )
            logger.info("email.sent", recipients=to_emails, subject=subject)
            return True
        except Exception as e:
            logger.exception("email.send.failed", error=str(e))
            return False


email_service = EmailService()
