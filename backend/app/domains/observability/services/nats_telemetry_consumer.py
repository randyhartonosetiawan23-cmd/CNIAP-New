"""NATS Telemetry Consumer - CNIAP Enterprise v1.0
Purpose: High-performance telemetry ingestion from NATS Jetstream for real-time WebSocket broadcasting.
"""

from __future__ import annotations

import asyncio
import contextlib
import json
from typing import Any

from structlog import get_logger

from app.core.nats import nats_manager
from app.core.websocket import broadcast_event

logger = get_logger("observability.nats_telemetry_consumer")


class NatsTelemetryConsumer:
    """Consumes NAS telemetry updates from NATS Jetstream 
    and broadcasts them via WebSocket for real-time dashboard updates.
    """

    def __init__(self) -> None:
        self._is_running = False
        self._consume_task: asyncio.Task | None = None
        self.subject = "telemetry.nas.>"

    async def start(self) -> None:
        """Start the NATS telemetry consumer."""
        if self._is_running:
            return
        self._is_running = True
        self._consume_task = asyncio.create_task(self._run())
        logger.info("nats_telemetry_consumer.started", subject=self.subject)

    async def stop(self) -> None:
        """Stop the NATS telemetry consumer."""
        self._is_running = False
        if self._consume_task:
            self._consume_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._consume_task
        logger.info("nats_telemetry_consumer.stopped")

    async def _run(self) -> None:
        """Main consumption loop."""
        while self._is_running:
            try:
                await nats_manager.connect()
                
                # Subscribe to all telemetry updates
                # Note: We use core NATS subscribe for real-time push-to-websocket 
                # as we don't need persistent pull for ephemeral dashboard updates.
                sub = await nats_manager.nc.subscribe(self.subject, cb=self._handle_msg)
                
                while self._is_running:
                    await asyncio.sleep(1)
                
                await sub.unsubscribe()

            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.exception("nats_telemetry_consumer.error", error=str(e))
                await asyncio.sleep(5)  # Reconnect backoff

    async def _handle_msg(self, msg: Any) -> None:
        """Callback for incoming NATS messages."""
        try:
            subject = msg.subject
            data = json.loads(msg.data.decode())
            
            # 1. Telemetry Updates
            if ".update" in subject:
                await broadcast_event(
                    "metric.update",
                    data,
                    room="monitoring",
                )
                await broadcast_event(
                    "metric.update",
                    data,
                    room="dashboard",
                )
            
            # 2. Security Threats (from Sentinel)
            elif ".threat" in subject:
                logger.warn("sentinel.threat_detected", data=data)
                await broadcast_event(
                    "security.threat",
                    data,
                    room="monitoring",
                )
                await broadcast_event(
                    "security.threat",
                    data,
                    room="admin",
                )

            # 3. Topology Updates (from LLDP Crawler)
            elif ".topology" in subject:
                await broadcast_event(
                    "topology.update",
                    data,
                    room="monitoring",
                )

            # 3. eBPF Metrics (from XDP)
            elif "go.xdp.metrics" in subject:
                await broadcast_event(
                    "xdp.metrics",
                    data,
                    room="monitoring",
                )
            
        except Exception as e:
            logger.warning("nats_telemetry_consumer.process_failed", error=str(e))


# Module-level singleton
nats_telemetry_consumer = NatsTelemetryConsumer()
