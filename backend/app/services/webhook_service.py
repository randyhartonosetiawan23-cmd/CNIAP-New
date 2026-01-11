"""
Webhook Notification Service.

[INTEGRATION] Send notifications to external systems via HTTP POST.
[ASYNC] Non-blocking via httpx.
"""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

import httpx
from structlog import get_logger

logger = get_logger("service.webhook")


class WebhookService:
    """
    Generic webhook sender for external integrations.

    Use cases:
    - Slack/Discord notifications
    - PagerDuty alerts
    - Custom event handlers
    """

    def __init__(self) -> None:
        self._timeout = 10.0

    async def send(
        self,
        url: str,
        payload: dict[str, Any],
        headers: dict[str, str] | None = None,
        method: str = "POST",
    ) -> bool:
        """
        Send webhook to external URL.

        Args:
            url: Target webhook URL
            payload: JSON payload
            headers: Optional custom headers
            method: HTTP method (POST/PUT)

        Returns:
            True if sent successfully (2xx response)
        """
        if not url:
            logger.warning("webhook.no_url")
            return False

        default_headers = {
            "Content-Type": "application/json",
            "User-Agent": "CNIAP-Webhook/1.0",
        }

        if headers:
            default_headers.update(headers)

        try:
            async with httpx.AsyncClient(timeout=self._timeout) as client:
                response = await client.request(
                    method=method,
                    url=url,
                    json=payload,
                    headers=default_headers,
                )

                if 200 <= response.status_code < 300:
                    logger.info(
                        "webhook.sent",
                        url=url[:50],
                        status=response.status_code,
                    )
                    return True
                else:
                    logger.error(
                        "webhook.failed",
                        url=url[:50],
                        status=response.status_code,
                        response=response.text[:200],
                    )
                    return False

        except httpx.HTTPError as e:
            logger.exception("webhook.http_error", url=url[:50], error=str(e))
            return False

    async def send_alert(
        self,
        url: str,
        event_type: str,
        title: str,
        severity: str,
        host: str,
        details: dict[str, Any] | None = None,
    ) -> bool:
        """
        Send standardized alert webhook.

        Payload format compatible with common webhook receivers.
        """
        payload = {
            "event_type": event_type,
            "timestamp": datetime.now(UTC).isoformat(),
            "alert": {
                "title": title,
                "severity": severity,
                "host": host,
                "details": details or {},
            },
            "source": "CNIAP-Enterprise",
        }

        return await self.send(url=url, payload=payload)

    async def send_quota_event(
        self,
        url: str,
        username: str,
        usage_bytes: int,
        limit_bytes: int,
        percent: float,
    ) -> bool:
        """Send quota event webhook."""
        payload = {
            "event_type": "quota_warning",
            "timestamp": datetime.now(UTC).isoformat(),
            "user": {
                "username": username,
                "usage_bytes": usage_bytes,
                "limit_bytes": limit_bytes,
                "percent": round(percent, 2),
            },
            "source": "CNIAP-Enterprise",
        }

        return await self.send(url=url, payload=payload)


# Singleton instance
webhook_service = WebhookService()
