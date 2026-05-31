"""NATS Jetstream Client - CNIAP Enterprise v1.0
Purpose: High-performance telemetry ingestion and state synchronization.
"""

from __future__ import annotations

from typing import Any

import asyncio
import nats
from nats.js import JetStreamContext
from structlog import get_logger

from app.core.config import settings

logger = get_logger("app.nats")


class NatsManager:
    """Singleton Manager for NATS and Jetstream connections.
    Ensures robust auto-reconnection and standardizes telemetry access.
    """

    def __init__(self) -> None:
        self.nc: nats.NATS | None = None
        self.js: JetStreamContext | None = None
        self._connected = False
        self._connect_lock = asyncio.Lock()

    async def _ensure_connected(self) -> None:
        if self._connected and self.nc and self.nc.is_connected:
            return

        async with self._connect_lock:
            if self._connected and self.nc and self.nc.is_connected:
                return

            try:
                token = settings.NATS_TOKEN.get_secret_value() if settings.NATS_TOKEN else None

                self.nc = await nats.connect(
                    servers=[settings.NATS_URL],
                    token=token,
                    connect_timeout=settings.NATS_CONNECT_TIMEOUT,
                    reconnect_time_wait=settings.NATS_RECONNECT_WAIT,
                    max_reconnect_attempts=settings.NATS_MAX_RECONNECT_ATTEMPTS,
                    name="cniap-backend",
                )

                # Initialize Jetstream
                self.js = self.nc.jetstream()
                self._connected = True
                logger.info("nats.connected", url=settings.NATS_URL)

            except Exception:
                logger.exception("nats.connection_failed", url=settings.NATS_URL)
                self._connected = False
                raise

    async def connect(self) -> None:
        """Connect to NATS and initialize Jetstream context."""
        await self._ensure_connected()

    async def disconnect(self) -> None:
        """Gracefully close NATS connection."""
        if self.nc:
            await self.nc.drain()
            logger.info("nats.disconnected")
        self._connected = False

    async def publish(self, subject: str, data: bytes) -> None:
        """Publish message to a NATS subject (Core NATS)."""
        await self._ensure_connected()

        if self.nc:
            await self.nc.publish(subject, data)

    async def subscribe(self, subject: str, cb: Any) -> Any:
        """Subscribe to a NATS subject (Core NATS) and return its lifecycle handle."""
        # [2026-05-31] Codex
        # CHANGE  : Return the Core NATS subscription handle.
        # REASON  : Consumers must unsubscribe cleanly during shutdown or reconnect.
        # IMPACT  : Backend NATS telemetry consumer lifecycle.
        # REF     : NAS-RUST-TELEMETRY-CUTOVER
        await self._ensure_connected()

        if self.nc:
            return await self.nc.subscribe(subject, cb=cb)
        return None


# Global singleton instance
nats_manager = NatsManager()
