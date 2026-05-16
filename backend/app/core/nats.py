"""NATS Jetstream Client - CNIAP Enterprise v1.0
Purpose: High-performance telemetry ingestion and state synchronization.
"""

from __future__ import annotations

import asyncio
from typing import Any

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

    async def connect(self) -> None:
        """Connect to NATS and initialize Jetstream context."""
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

    async def disconnect(self) -> None:
        """Gracefully close NATS connection."""
        if self.nc:
            await self.nc.drain()
            logger.info("nats.disconnected")
        self._connected = False

    async def publish(self, subject: str, data: bytes) -> None:
        """Publish message to a NATS subject (Core NATS)."""
        if not self.nc:
            await self.connect()
        
        if self.nc:
            await self.nc.publish(subject, data)

    async def subscribe(self, subject: str, cb: Any) -> None:
        """Subscribe to a NATS subject (Core NATS)."""
        if not self.nc:
            await self.connect()
        
        if self.nc:
            await self.nc.subscribe(subject, cb=cb)


# Global singleton instance
nats_manager = NatsManager()
