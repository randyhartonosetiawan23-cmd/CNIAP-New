"""
Flow Analytics Service - Python ↔ Rust Engine Bridge.

[OWASP A09] Full audit logging for cross-engine communication.
[ZERO TRUST] All incoming messages validated before processing.

Responsibilities:
- Send control commands to Rust Engine (start/stop collectors)
- Consume flow statistics from Rust Engine
- Cache real-time stats in Redis for dashboard widgets
"""

from __future__ import annotations

from datetime import UTC, datetime
from typing import TYPE_CHECKING, Any

from structlog import get_logger

from app.common.schemas.messages_schema import (
    FlowControlMessage,
    FlowStatsMessage,
    TopTalkersMessage,
)
from app.core.cache import cache
from app.core.messaging import send_to_rust_engine
from app.domains.analytics.services.enrichment_service import enrichment_service

if TYPE_CHECKING:
    pass

logger = get_logger("app.services.flow")

# Redis keys for caching
CACHE_KEY_FLOW_STATS = "flow:stats:latest"
CACHE_KEY_TOP_TALKERS = "flow:toptalkers:latest"
CACHE_TTL_SECONDS = 60


class FlowService:
    """
    [SECURITY] Service for managing NetFlow/sFlow collection.

    Design Principles:
    - All control messages are logged (OWASP A09)
    - All incoming stats are validated (Zero Trust)
    - Stats cached in Redis for fast dashboard access
    """

    # ==========================================================================
    # Control Commands (FastAPI → Rust)
    # ==========================================================================

    async def start_collector(
        self,
        *,
        collector: str = "all",
        correlation_id: str | None = None,
    ) -> str:
        """
        [AUDIT] Start flow collector(s) in Rust Engine.

        Args:
            collector: "netflow", "sflow", "ipfix", or "all"
            correlation_id: Optional tracking ID

        Returns:
            message_id for tracking
        """
        import uuid

        task_id = str(uuid.uuid4())

        logger.info(
            "flow.control.start",
            task_id=task_id,
            collector=collector,
            correlation_id=correlation_id,
        )

        message = FlowControlMessage(
            task_id=task_id,
            command="start",
            collector=collector,  # type: ignore[arg-type]
        )

        return await send_to_rust_engine(
            queue="rust.flow.control",
            message=message,
            correlation_id=correlation_id,
        )

    async def stop_collector(
        self,
        *,
        collector: str = "all",
        correlation_id: str | None = None,
    ) -> str:
        """
        [AUDIT] Stop flow collector(s) in Rust Engine.
        """
        import uuid

        task_id = str(uuid.uuid4())

        logger.info(
            "flow.control.stop",
            task_id=task_id,
            collector=collector,
        )

        message = FlowControlMessage(
            task_id=task_id,
            command="stop",
            collector=collector,  # type: ignore[arg-type]
        )

        return await send_to_rust_engine(
            queue="rust.flow.control",
            message=message,
            correlation_id=correlation_id,
        )

    async def get_collector_status(self) -> dict[str, Any]:
        """
        [PERF] Get current collector status from cache.

        Returns cached stats from Rust Engine.
        """
        stats = await cache.get(CACHE_KEY_FLOW_STATS)
        return stats or {
            "status": "unknown",
            "flows_per_second": 0,
            "bytes_per_second": 0,
            "active_exporters": 0,
            "last_updated": None,
        }

    # ==========================================================================
    # Stats Processing (Rust → FastAPI)
    # ==========================================================================

    async def process_flow_stats(self, envelope_data: dict[str, Any]) -> None:
        """
        [SECURITY] Process incoming flow stats from Rust Engine.

        Validates and caches the stats for dashboard consumption.
        """
        try:
            # [ZERO TRUST] Validate message structure
            stats = FlowStatsMessage(**envelope_data.get("payload", {}))

            logger.info(
                "flow.stats.received",
                flows_per_second=stats.flows_per_second,
                bytes_per_second=stats.bytes_per_second,
                active_exporters=stats.active_exporters,
            )

            # Cache for dashboard widgets
            await cache.set(
                CACHE_KEY_FLOW_STATS,
                {
                    "status": "active",
                    "flows_per_second": stats.flows_per_second,
                    "bytes_per_second": stats.bytes_per_second,
                    "active_exporters": stats.active_exporters,
                    "dropped_packets": stats.dropped_packets,
                    "last_updated": datetime.now(UTC).isoformat(),
                },
                ttl=CACHE_TTL_SECONDS,
            )

        except Exception:
            logger.exception("flow.stats.process.failed", envelope=envelope_data)
            raise

    async def process_top_talkers(self, envelope_data: dict[str, Any]) -> None:
        """
        [SECURITY] Process incoming top talkers from Rust Engine.
        """
        try:
            # [ZERO TRUST] Validate message structure
            talkers = TopTalkersMessage(**envelope_data.get("payload", {}))

            logger.info(
                "flow.toptalkers.received",
                count=len(talkers.talkers),
                window_seconds=talkers.window_seconds,
            )

            # Enrich with Hostnames (Reverse DNS)
            try:
                ips = [t.ip for t in talkers.talkers]
                hostname_map = await enrichment_service.batch_resolve_hostnames(ips)

                enriched_talkers = []
                for t in talkers.talkers:
                    data = t.model_dump()
                    # Inject hostname if available
                    data["hostname"] = hostname_map.get(t.ip)
                    enriched_talkers.append(data)
            except Exception as e:
                # Fallback on enrichment failure
                logger.warning("flow.enrichment.failed", error=str(e))
                enriched_talkers = [t.model_dump() for t in talkers.talkers]

            # Cache for dashboard widgets
            await cache.set(
                CACHE_KEY_TOP_TALKERS,
                {
                    "timestamp": talkers.timestamp.isoformat(),
                    "window_seconds": talkers.window_seconds,
                    "talkers": enriched_talkers,
                    "last_updated": datetime.now(UTC).isoformat(),
                },
                ttl=CACHE_TTL_SECONDS,
            )

        except Exception:
            logger.exception("flow.toptalkers.process.failed", envelope=envelope_data)
            raise

    async def get_top_talkers(self) -> dict[str, Any]:
        """
        [PERF] Get cached top talkers for dashboard.
        """
        talkers = await cache.get(CACHE_KEY_TOP_TALKERS)
        return talkers or {
            "timestamp": None,
            "window_seconds": 0,
            "talkers": [],
            "last_updated": None,
        }


# Singleton instance
flow_service = FlowService()
