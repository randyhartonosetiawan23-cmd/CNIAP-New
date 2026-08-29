"""Flow Analytics Service - Python ↔ Rust Engine Bridge.

[OWASP A09] Full audit logging for cross-engine communication.
[ZERO TRUST] All incoming messages validated before processing.

Responsibilities:
- Send control commands to Rust Engine (start/stop collectors)
- Consume flow statistics from Rust Engine
- Cache real-time stats in Redis for dashboard widgets
"""

# ============================================================
# CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Keep flow telemetry cache entries alive across the publish window.
# REASON      : The deployed Rust aggregation window is 300 seconds, but this
#               cache expired after 60 seconds and made live stats disappear.
# RISK        : A cache entry can remain visible for one minute after a delayed
#               publisher cycle; its last_updated field remains explicit.
# MITIGATION  : Use a six-minute TTL, providing a one-minute grace period over
#               the current five-minute publisher window without changing payloads.
# TESTING     : Required: cache TTL regression test, backend pytest, Ruff, mypy.
# APPROVAL    : Pending repository review.
# REF         : CNIAP-FLOW-CACHE-FRESHNESS-2026-08-29
# ============================================================

from datetime import UTC, datetime
from typing import Any

from structlog import get_logger

from app.common.schemas.messages_schema import (
    FlowControlMessage,
    FlowStatsMessage,
    TopTalker,
    TopTalkersMessage,
)
from app.core.cache import cache
from app.core.messaging import send_to_rust_engine
from app.domains.analytics.services.enrichment_service import enrichment_service

logger = get_logger("app.services.flow")

# Redis keys for caching
CACHE_KEY_FLOW_STATS = "flow:stats:latest"
CACHE_KEY_TOP_TALKERS = "flow:toptalkers:latest"
_TOP_TALKER_COLLECTORS = ("netflow", "ipfix", "sflow", "unknown")
_TOP_TALKER_SOURCE_KEY = "flow:toptalkers:{}:latest"
# Flow stats use the configured short-window cadence. Top-talker reports extend
# this baseline dynamically when a collector publishes a longer snapshot.
CACHE_TTL_SECONDS = 360


# ============================================================
# CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Merge source-specific top-talker snapshots before exposing the
#               shared FastAPI Redis read model.
# REASON      : Rust runs independent aggregators for NetFlow, IPFIX, and sFlow;
#               writing each report directly to one key made the last publisher
#               erase the other collectors' traffic.
# RISK        : Snapshots are top-N projections, so the merged unique-IP count is
#               the count represented by the source reports, not an all-flow scan.
# MITIGATION  : Keep source snapshots separately, merge their validated entries
#               deterministically, and retain the legacy global key as a mirror.
# TESTING     : Cross-collector merge regression, NATS routing, pytest, Ruff,
#               and mypy.
# APPROVAL    : Pending repository review.
# REF         : CNIAP-FLOW-TOPTALKER-INTEGRATION-2026-08-29
# ============================================================
def _merge_top_talker_snapshots(
    snapshots: list[dict[str, Any]],
) -> dict[str, Any]:
    """Merge validated top-N projections from the active flow collectors."""
    merged_by_ip: dict[str, dict[str, Any]] = {}
    latest_timestamp: datetime | None = None
    window_seconds = 0

    for snapshot in snapshots:
        raw_timestamp = snapshot.get("timestamp")
        parsed_timestamp: datetime | None = None
        if isinstance(raw_timestamp, datetime):
            parsed_timestamp = raw_timestamp
        elif isinstance(raw_timestamp, str):
            try:
                parsed_timestamp = datetime.fromisoformat(
                    raw_timestamp.replace("Z", "+00:00"),
                )
            except ValueError:
                parsed_timestamp = None
        if parsed_timestamp is not None:
            if parsed_timestamp.tzinfo is None:
                parsed_timestamp = parsed_timestamp.replace(tzinfo=UTC)
            else:
                parsed_timestamp = parsed_timestamp.astimezone(UTC)
            if latest_timestamp is None or parsed_timestamp > latest_timestamp:
                latest_timestamp = parsed_timestamp

        try:
            window_seconds = max(window_seconds, int(snapshot.get("window_seconds", 0)))
        except ValueError:
            pass
        except TypeError:
            pass

        raw_talkers = snapshot.get("talkers", [])
        if not isinstance(raw_talkers, list):
            continue
        for raw_talker in raw_talkers:
            if not isinstance(raw_talker, dict):
                continue
            try:
                talker = TopTalker.model_validate(raw_talker)
            except ValueError:
                continue

            aggregate = merged_by_ip.setdefault(
                talker.ip,
                {
                    "ip": talker.ip,
                    "bytes": 0,
                    "packets": 0,
                    "flows": 0,
                },
            )
            aggregate["bytes"] += talker.bytes
            aggregate["packets"] += talker.packets
            aggregate["flows"] += talker.flows
            if raw_talker.get("hostname") is not None:
                aggregate["hostname"] = str(raw_talker["hostname"])

    talkers = sorted(
        merged_by_ip.values(),
        key=lambda item: (-int(item["bytes"]), str(item["ip"])),
    )[:100]
    for rank, talker in enumerate(talkers, start=1):
        talker["rank"] = rank

    return {
        "timestamp": latest_timestamp.isoformat() if latest_timestamp else None,
        "window_seconds": window_seconds,
        "talkers": talkers,
        "total_unique_ips": len(merged_by_ip),
        "last_updated": datetime.now(UTC).isoformat(),
    }


def _top_talker_source_key(collector: str) -> str:
    """Return the bounded Redis key for one validated collector identity."""
    return _TOP_TALKER_SOURCE_KEY.format(collector)


class FlowService:
    """[SECURITY] Service for managing NetFlow/sFlow collection.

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
        """[AUDIT] Start flow collector(s) in Rust Engine.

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
        """[AUDIT] Stop flow collector(s) in Rust Engine."""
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
        """[PERF] Get current collector status from cache.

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
        """[SECURITY] Process incoming flow stats from Rust Engine.

        Validates and caches the stats for dashboard consumption.
        """
        try:
            # [ZERO TRUST] Validate message structure
            stats = FlowStatsMessage(**envelope_data.get("payload", {}))

            logger.debug(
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
                    "window_seconds": stats.window_seconds,
                    "last_updated": datetime.now(UTC).isoformat(),
                },
                ttl=CACHE_TTL_SECONDS,
            )

        except Exception:
            logger.exception("flow.stats.process.failed", envelope=envelope_data)
            raise

    async def process_top_talkers(self, envelope_data: dict[str, Any]) -> None:
        """[SECURITY] Process incoming top talkers from Rust Engine."""
        try:
            # [ZERO TRUST] Validate message structure
            talkers = TopTalkersMessage(**envelope_data.get("payload", {}))

            logger.info(
                "flow.toptalkers.received",
                count=len(talkers.talkers),
                window_seconds=talkers.window_seconds,
                collector=talkers.collector,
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

            source_payload = {
                "timestamp": talkers.timestamp.isoformat(),
                "window_seconds": talkers.window_seconds,
                "talkers": enriched_talkers,
                "total_unique_ips": talkers.total_unique_ips,
                "collector": talkers.collector,
                "last_updated": datetime.now(UTC).isoformat(),
            }
            report_ttl = max(CACHE_TTL_SECONDS, talkers.window_seconds + 60)

            # Keep one bounded snapshot per collector, then mirror the merged
            # read model under the legacy global key used by existing clients.
            await cache.set(
                _top_talker_source_key(talkers.collector),
                source_payload,
                ttl=report_ttl,
            )
            snapshots = [source_payload]
            for collector in _TOP_TALKER_COLLECTORS:
                if collector == talkers.collector:
                    continue
                cached_snapshot = await cache.get(_top_talker_source_key(collector))
                if isinstance(cached_snapshot, dict):
                    snapshots.append(cached_snapshot)

            # Cache for dashboard widgets
            merged_payload = _merge_top_talker_snapshots(snapshots)
            await cache.set(
                CACHE_KEY_TOP_TALKERS,
                merged_payload,
                ttl=report_ttl,
            )

        except Exception:
            logger.exception("flow.toptalkers.process.failed", envelope=envelope_data)
            raise

    async def get_top_talkers(self) -> dict[str, Any]:
        """[PERF] Get cached top talkers for dashboard."""
        snapshots: list[dict[str, Any]] = []
        for collector in _TOP_TALKER_COLLECTORS:
            cached_snapshot = await cache.get(_top_talker_source_key(collector))
            if isinstance(cached_snapshot, dict):
                snapshots.append(cached_snapshot)
        if snapshots:
            return _merge_top_talker_snapshots(snapshots)

        talkers = await cache.get(CACHE_KEY_TOP_TALKERS)
        return talkers or {
            "timestamp": None,
            "window_seconds": 0,
            "talkers": [],
            "total_unique_ips": 0,
            "last_updated": None,
        }


# Singleton instance
flow_service = FlowService()
