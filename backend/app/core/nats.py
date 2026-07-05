"""NATS Jetstream Client - CNIAP Enterprise v1.0
Purpose: High-performance telemetry ingestion and state synchronization.
"""

from __future__ import annotations

import asyncio
from typing import Any

import nats
from nats.js import JetStreamContext
from nats.js.api import (
    ConsumerConfig,
    DeliverPolicy,
    RetentionPolicy,
    StorageType,
    StreamConfig,
)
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

                # Initialize Jetstream and ensure the telemetry stream exists.
                self.js = self.nc.jetstream()
                await self.ensure_stream(
                    "TELEMETRY",
                    ["telemetry.>", "nas.status_changed.v1"],
                    max_age=24 * 60 * 60,
                    max_bytes=512 * 1024 * 1024,
                )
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

    async def ensure_stream(
        self,
        name: str,
        subjects: list[str],
        *,
        max_age: float | None = None,
        max_bytes: int | None = None,
    ) -> None:
        """Create a JetStream stream if it does not exist, or merge subjects."""
        if not self.js:
            return

        try:
            info = await self.js.stream_info(name)
            # Merge new subjects with existing ones (never lose subjects)
            existing = info.config.subjects or []
            merged = list(set(existing + subjects))
            if set(merged) != set(existing):
                config = StreamConfig(
                    name=name,
                    subjects=merged,
                    retention=info.config.retention,
                    storage=info.config.storage,
                    max_age=max_age or info.config.max_age,
                    max_bytes=max_bytes or info.config.max_bytes,
                )
                await self.js.update_stream(config)
                logger.info("nats.stream.subjects_merged", stream=name, subjects=merged)
            return
        except Exception:
            pass

        config = StreamConfig(
            name=name,
            subjects=subjects,
            retention=RetentionPolicy.LIMITS,
            storage=StorageType.FILE,
            max_age=max_age,
            max_bytes=max_bytes,
        )
        try:
            await self.js.add_stream(config)
            logger.info("nats.stream.created", stream=name, subjects=subjects)
        except Exception as exc:
            logger.warning("nats.stream.create_failed", stream=name, error=str(exc))

    async def publish(self, subject: str, data: bytes) -> None:
        """Publish message to a NATS subject (Core NATS)."""
        await self._ensure_connected()

        if self.nc:
            await self.nc.publish(subject, data)

    async def subscribe_jetstream(
        self,
        subject: str,
        cb: Any,
        *,
        durable: str,
        stream: str,
        manual_ack: bool = True,
    ) -> Any:
        """Subscribe to a JetStream subject using a durable consumer."""
        await self._ensure_connected()
        if self.js:
            consumer_config = ConsumerConfig(
                deliver_policy=DeliverPolicy.NEW,
                ack_wait=120,
                max_deliver=5,
                max_ack_pending=100,
                flow_control=True,
                idle_heartbeat=5,
            )
            return await self.js.subscribe(
                subject,
                cb=cb,
                durable=durable,
                stream=stream,
                manual_ack=manual_ack,
                config=consumer_config,
                flow_control=True,
                idle_heartbeat=5,
                pending_msgs_limit=8192,
                pending_bytes_limit=64 * 1024 * 1024,
            )
        return None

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
