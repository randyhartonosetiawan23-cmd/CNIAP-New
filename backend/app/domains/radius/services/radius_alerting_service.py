"""
RADIUS Failed Auth Alerting Service.

[OWASP A07] Authentication Failures Monitoring.
[SECURITY] Real-time alerting for brute force detection.
"""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from structlog import get_logger

from app.core.config import settings

logger = get_logger("service.radius_alerting")


class RadiusAlertingService:
    """
    Service for monitoring and alerting on FreeRADIUS authentication failures.

    Features:
    - Track failed auth attempts per NAS
    - Alert when threshold exceeded
    - Integration with webhook notifications
    """

    # Thresholds
    FAILED_AUTH_THRESHOLD = 10  # Alert after N failures in window
    ALERT_WINDOW_MINUTES = 5  # Time window for counting failures
    COOLDOWN_MINUTES = 15  # Don't re-alert for same NAS within cooldown

    def __init__(self) -> None:
        # In-memory tracking (use Redis for distributed)
        self._failure_counts: dict[str, list[datetime]] = {}
        self._last_alert: dict[str, datetime] = {}

    def record_failed_auth(
        self,
        nas_ip: str,
        username: str,
        reason: str = "invalid_credentials",
    ) -> dict[str, Any] | None:
        """
        Record a failed authentication attempt.

        Returns alert info if threshold exceeded, None otherwise.
        """
        now = datetime.now(UTC)

        # Initialize if needed
        if nas_ip not in self._failure_counts:
            self._failure_counts[nas_ip] = []

        # Add current failure
        self._failure_counts[nas_ip].append(now)

        # Clean old entries outside window
        cutoff = now.timestamp() - (self.ALERT_WINDOW_MINUTES * 60)
        self._failure_counts[nas_ip] = [
            dt for dt in self._failure_counts[nas_ip] if dt.timestamp() > cutoff
        ]

        count = len(self._failure_counts[nas_ip])

        logger.debug(
            "radius.failed_auth.recorded",
            nas_ip=nas_ip,
            username=username,
            reason=reason,
            count_in_window=count,
        )

        # Check threshold
        if count >= self.FAILED_AUTH_THRESHOLD:
            return self._maybe_alert(nas_ip, count, username)

        return None

    def _maybe_alert(
        self,
        nas_ip: str,
        count: int,
        last_username: str,
    ) -> dict[str, Any] | None:
        """Generate alert if not in cooldown."""
        now = datetime.now(UTC)

        # Check cooldown
        last_alert = self._last_alert.get(nas_ip)
        if last_alert:
            cooldown_elapsed = (now - last_alert).total_seconds() / 60
            if cooldown_elapsed < self.COOLDOWN_MINUTES:
                logger.debug(
                    "radius.alert.skipped_cooldown",
                    nas_ip=nas_ip,
                    cooldown_remaining=self.COOLDOWN_MINUTES - cooldown_elapsed,
                )
                return None

        # Generate alert
        self._last_alert[nas_ip] = now

        alert = {
            "alert_type": "radius_brute_force",
            "severity": "high",
            "nas_ip": nas_ip,
            "failed_count": count,
            "window_minutes": self.ALERT_WINDOW_MINUTES,
            "last_username": last_username,
            "timestamp": now.isoformat(),
        }

        logger.warning(
            "radius.alert.triggered",
            **alert,
        )

        return alert

    async def send_webhook_alert(
        self,
        alert: dict[str, Any],
        webhook_url: str | None = None,
    ) -> bool:
        """
        Send alert to configured webhook (Zabbix, Telegram, etc.).

        Returns True if sent successfully.
        """
        import httpx

        url = webhook_url or getattr(settings, "RADIUS_ALERT_WEBHOOK_URL", None)

        if not url:
            logger.debug("radius.alert.webhook.not_configured")
            return False

        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                response = await client.post(
                    url,
                    json={
                        "source": "cniap_radius",
                        "alert": alert,
                    },
                )
                response.raise_for_status()

                logger.info(
                    "radius.alert.webhook.sent",
                    url=url,
                    status=response.status_code,
                )
                return True

        except Exception as e:
            logger.exception(
                "radius.alert.webhook.failed",
                url=url,
                error=str(e),
            )
            return False

    def record_successful_auth(self, nas_ip: str) -> None:
        """
        Record successful auth (clears failure counter for NAS).

        Optional: Use for adaptive threshold adjustment.
        """
        if nas_ip in self._failure_counts:
            # Don't clear immediately, but reduce weight
            # This prevents attackers from resetting counter with 1 success
            pass

    def get_stats(self) -> dict[str, Any]:
        """Get current alerting statistics."""
        return {
            "tracked_nas_count": len(self._failure_counts),
            "nas_with_failures": {
                nas: len(failures) for nas, failures in self._failure_counts.items()
            },
            "recent_alerts": {
                nas: dt.isoformat() for nas, dt in self._last_alert.items()
            },
        }


# Singleton
radius_alerting = RadiusAlertingService()
