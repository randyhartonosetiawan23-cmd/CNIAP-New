"""
Telegram Notification Service.

[OWASP A09] All notifications logged for audit.
[ASYNC] Non-blocking via httpx.
"""

from __future__ import annotations

from typing import Any

import httpx
from structlog import get_logger

from app.core.config import settings

logger = get_logger("service.telegram")


class TelegramService:
    """
    Service for sending Telegram notifications via Bot API.

    Config:
        TELEGRAM_BOT_TOKEN: Bot token from @BotFather
        TELEGRAM_DEFAULT_CHAT_ID: Default chat/group ID for alerts
    """

    def __init__(self) -> None:
        self.bot_token = getattr(settings, "TELEGRAM_BOT_TOKEN", None)
        self.default_chat_id = getattr(settings, "TELEGRAM_DEFAULT_CHAT_ID", None)
        self._base_url = (
            f"https://api.telegram.org/bot{self.bot_token}" if self.bot_token else None
        )

    @property
    def is_configured(self) -> bool:
        """Check if Telegram is properly configured."""
        return bool(self.bot_token and self.default_chat_id)

    async def send_message(
        self,
        text: str,
        chat_id: str | None = None,
        parse_mode: str = "HTML",
        disable_notification: bool = False,
    ) -> bool:
        """
        Send a message to Telegram chat.

        Args:
            text: Message text (supports HTML/Markdown)
            chat_id: Target chat ID (uses default if None)
            parse_mode: "HTML" or "Markdown"
            disable_notification: Send silently

        Returns:
            True if sent successfully
        """
        if not self._base_url:
            logger.warning("telegram.not_configured")
            return False

        target_chat = chat_id or self.default_chat_id
        if not target_chat:
            logger.warning("telegram.no_chat_id")
            return False

        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.post(
                    f"{self._base_url}/sendMessage",
                    json={
                        "chat_id": target_chat,
                        "text": text,
                        "parse_mode": parse_mode,
                        "disable_notification": disable_notification,
                    },
                )

                if response.status_code == 200:
                    logger.info("telegram.sent", chat_id=target_chat)
                    return True
                else:
                    logger.error(
                        "telegram.send_failed",
                        status=response.status_code,
                        response=response.text[:200],
                    )
                    return False

        except httpx.HTTPError as e:
            logger.exception("telegram.http_error", error=str(e))
            return False

    async def send_alert(
        self,
        title: str,
        severity: str,
        host: str,
        details: dict[str, Any] | None = None,
        chat_id: str | None = None,
    ) -> bool:
        """
        Send formatted alert notification.

        Args:
            title: Alert title
            severity: "critical", "high", "medium", "low", "info"
            host: Affected host/device
            details: Additional details dict
        """
        severity_emoji = {
            "critical": "🔴",
            "high": "🟠",
            "medium": "🟡",
            "low": "🟢",
            "info": "💡",
        }

        emoji = severity_emoji.get(severity.lower(), "⚠️")

        message = f"""
{emoji} <b>{title}</b>

<b>Severity:</b> {severity.upper()}
<b>Host:</b> <code>{host}</code>
"""

        if details:
            message += "\n<b>Details:</b>\n"
            for key, value in details.items():
                message += f"• {key}: <code>{value}</code>\n"

        return await self.send_message(text=message.strip(), chat_id=chat_id)

    async def send_quota_warning(
        self,
        username: str,
        usage_mb: float,
        limit_mb: float,
        percent: float,
        chat_id: str | None = None,
    ) -> bool:
        """Send quota warning notification."""
        message = f"""
⚠️ <b>Quota Warning</b>

<b>User:</b> <code>{username}</code>
<b>Usage:</b> {usage_mb:.1f} MB / {limit_mb:.1f} MB
<b>Percent:</b> {percent:.1f}%

User is approaching quota limit.
"""
        return await self.send_message(text=message.strip(), chat_id=chat_id)


# Singleton instance
telegram_service = TelegramService()
