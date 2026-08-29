"""NATS Telemetry Consumer - CNIAP Enterprise v1.0
Purpose: High-performance telemetry ingestion from NATS Jetstream for backend processing and WebSocket broadcasting.
"""

from __future__ import annotations

import asyncio
import contextlib
import json
from datetime import UTC, datetime, timedelta
from typing import Any

from structlog import get_logger

from app.core.nats import nats_manager
from app.core.websocket import broadcast_event
from app.domains.radius.schemas.nas import NasRealtimeTelemetryEvent

logger = get_logger("observability.nats_telemetry_consumer")


# [DATE: 2026-08-24] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Preserve explicit nulls for mutable memory/storage fields.
# REASON  : Rust uses null to clear stale metrics after failed discovery;
#           dropping those keys left the WebSocket client showing old values.
# IMPACT  : metric.update resource clearing semantics only.
# REF     : NAS-SNMP-MULTIVENDOR-PROFILE-2026-08-24
_RESOURCE_NULLABLE_FIELDS = frozenset(
    {
        "memory_percent",
        "memory_metric_source",
        "memory_metric_reason",
        "storage_percent",
        "storage_size_bytes",
        "storage_metric_source",
        "storage_metric_reason",
        "storage_semantics",
        "snmp_profile_version",
    },
)


# [2026-05-31] Codex
# CHANGE  : Normalize websocket telemetry payloads with additive contract metadata.
# REASON  : Realtime producers currently send partial payloads from multiple services, so backend fan-out needs a stable minimum shape without breaking legacy consumers.
# IMPACT  : WebSocket metric.update events gain explicit source/channel/timestamp metadata while preserving existing telemetry fields.
# REF     : docs/architecture/inter_service_contracts.md
def _normalize_metric_payload(
    payload: dict[str, Any],
    *,
    source: str,
    channel: str,
    subject: str | None = None,
) -> dict[str, Any]:
    normalized = dict(payload)
    normalized.setdefault("source", source)
    normalized.setdefault("channel", channel)
    normalized.setdefault("contract_version", "nas.telemetry.v1")
    normalized.setdefault("timestamp", datetime.now(UTC).isoformat())
    if subject:
        normalized.setdefault("subject", subject)
    event = NasRealtimeTelemetryEvent.model_validate(normalized)
    serialized = event.model_dump(mode="json", exclude_none=True)
    for field in _RESOURCE_NULLABLE_FIELDS:
        if field in normalized and normalized[field] is None:
            serialized[field] = None
    return serialized


class NatsTelemetryConsumer:
    """Consumes NAS telemetry updates from NATS Jetstream
    and broadcasts them via WebSocket for real-time dashboard updates.
    """

    def __init__(self) -> None:
        self._is_running = False
        self._consume_task: asyncio.Task | None = None
        self.subject = "telemetry.>"
        # Per-(nas, channel) monotonic guard state. Bounded by active NAS count
        # times channel cardinality (snmp/trap), so no pruning is required.
        self._last_event_at: dict[tuple[int, str], datetime] = {}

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

                sub = await nats_manager.subscribe_jetstream(
                    self.subject,
                    cb=self._handle_jetstream_msg,
                    durable="backend_telemetry_processor",
                    stream="TELEMETRY",
                    manual_ack=True,
                )

                while self._is_running:
                    await asyncio.sleep(1)

                if sub is not None:
                    await sub.unsubscribe()

            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.exception("nats_telemetry_consumer.error", error=str(e))
                await asyncio.sleep(5)  # Reconnect backoff

    async def _handle_jetstream_msg(self, msg: Any) -> None:
        """Callback for durable JetStream telemetry messages."""
        try:
            await self._handle_msg(msg)
            await msg.ack()
        except Exception as e:
            logger.warning(
                "nats_telemetry_consumer.process_failed",
                error=str(e),
                subject=getattr(msg, "subject", None),
                num_delivered=getattr(
                    getattr(msg, "metadata", None),
                    "num_delivered",
                    None,
                ),
            )
            max_deliver = 5
            num_delivered = getattr(getattr(msg, "metadata", None), "num_delivered", 0)
            if num_delivered is not None and num_delivered >= max_deliver:
                dlq_subject = "telemetry.dead_letter"
                with contextlib.suppress(Exception):
                    await msg.term()
                with contextlib.suppress(Exception):
                    await nats_manager.nc.publish(dlq_subject, msg.data)
                logger.exception(
                    "nats_telemetry_consumer.dead_letter",
                    subject=getattr(msg, "subject", None),
                    dlq_subject=dlq_subject,
                    num_delivered=num_delivered,
                )
            else:
                with contextlib.suppress(Exception):
                    await msg.nak()

    async def _handle_msg(self, msg: Any) -> None:
        """Process an incoming telemetry message."""
        subject = msg.subject
        data = json.loads(msg.data.decode())

        if subject.startswith("telemetry.anomaly.detected."):
            from app.domains.ai.services.anomaly_consumer import process_anomaly_message

            await process_anomaly_message(msg.data)
        elif subject == "telemetry.flow.stats":
            from app.domains.analytics.services.flow_stats_consumer import (
                process_flow_stats_message,
            )

            await process_flow_stats_message(msg.data)
        # ============================================================
        # CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
        # ============================================================
        # [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
        # CHANGE      : Route Rust top-talker reports to the FastAPI cache owner.
        # REASON      : The active Rust producer publishes on TELEMETRY, but the
        #               generic consumer previously handled only flow stats and
        #               silently ACKed top-talker messages without processing.
        # RISK        : A subject or envelope mismatch leaves the browser with an
        #               empty top-talker read model despite healthy JetStream ACKs.
        # MITIGATION  : Reuse the existing validated FlowService and preserve the
        #               callback's existing ACK/NAK boundary.
        # TESTING     : Backend NATS routing, cache contract, pytest, Ruff, mypy.
        # APPROVAL    : Pending repository review.
        # REF         : CNIAP-FLOW-TOPTALKER-INTEGRATION-2026-08-29
        # ============================================================
        elif subject == "telemetry.flow.toptalkers":
            from app.domains.analytics.services.flow_service import flow_service

            await flow_service.process_top_talkers({"payload": data})
        elif ".update" in subject or ".trap" in subject:
            channel = "trap" if ".trap" in subject else "snmp"
            normalized_payload = _normalize_metric_payload(
                data,
                source="rust_engine",
                channel=channel,
                subject=subject,
            )

            # [2026-07-27] Cross-validate SNMP telemetry with ICMP Redis state.
            # REASON: SNMP being active does not mean the NAS is reachable via ICMP.
            # The Rust SNMP poller previously set is_online=true based solely on SNMP
            # response, which could mask ICMP-detected outages. We now check the
            # authoritative ICMP Redis channel (DB 0) before broadcasting online status.
            # REF: NAS-ICMP-SNMP-CROSS-VALIDATION
            nas_id = data.get("nas_id")
            if nas_id is not None and channel == "snmp":
                try:
                    from app.core.cache import cache

                    canonical_redis = await cache._get_target_redis(0)
                    if canonical_redis:
                        icmp_key = f"cniap:nas:{nas_id}:icmp"
                        icmp_raw = await canonical_redis.get(icmp_key)
                        if icmp_raw:
                            import json as _json

                            icmp_state = (
                                _json.loads(icmp_raw)
                                if isinstance(icmp_raw, (str, bytes))
                                else icmp_raw
                            )
                            if isinstance(icmp_state, dict):
                                icmp_online = bool(icmp_state.get("is_online", False))
                                normalized_payload["is_online"] = icmp_online
                                if (
                                    icmp_online
                                    and icmp_state.get("latency_ms") is not None
                                ):
                                    normalized_payload["latency_ms"] = icmp_state.get(
                                        "latency_ms",
                                    )
                                if not icmp_online:
                                    normalized_payload["icmp_override"] = True
                                    logger.info(
                                        "nats_telemetry.icmp_override",
                                        nas_id=nas_id,
                                        snmp_active=data.get("is_snmp_active"),
                                        icmp_online=icmp_online,
                                    )
                except Exception as e:
                    logger.warning(
                        "nats_telemetry.icmp_check_failed",
                        nas_id=nas_id,
                        error=str(e),
                    )

            # [2026-08-21] [randyhartonosetiawan23@mhs.politala.ac.id]
            # CHANGE  : Drop out-of-order telemetry before WebSocket fan-out.
            # REASON  : Producers (Rust/Go) can emit retried or delayed samples;
            #           broadcasting them let stale values overwrite fresher UI
            #           state because clients had no per-channel ordering rule.
            # IMPACT  : metric.update consumers receive monotonic events per
            #           (nas_id, channel); ICMP cross-validation above is
            #           unaffected and runs before this guard.
            # REF     : NAS-REALTIME-ORDERING-2026-08-21
            if nas_id is not None and self._is_stale_event(
                int(nas_id),
                channel,
                normalized_payload,
            ):
                return

            await broadcast_event(
                "metric.update",
                normalized_payload,
                room="monitoring",
            )
            await broadcast_event("metric.update", normalized_payload, room="dashboard")
        elif ".threat" in subject:
            logger.warning("sentinel.threat_detected", data=data)
            await broadcast_event("security.threat", data, room="monitoring")
            await broadcast_event("security.threat", data, room="admin")
        elif ".topology" in subject:
            await broadcast_event("topology.update", data, room="monitoring")
        elif "go.xdp.metrics" in subject:
            await broadcast_event("xdp.metrics", data, room="monitoring")

    # ============================================================
    # 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
    # ============================================================
    # [DATE: 2026-08-21] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE      : Enforce per-(nas_id, channel) monotonic ordering at fan-out.
    # REASON      : Delayed or retried producer samples could overwrite fresher
    #               WebSocket state because clients had no ordering rule.
    # RISK        : Legitimate events with producer clock skew beyond tolerance
    #               are dropped; unparseable timestamps fail open (broadcast).
    # MITIGATION  : 2-second skew tolerance; guard runs AFTER the authoritative
    #               DB0 ICMP cross-validation; state is in-memory per consumer
    #               instance (JetStream durable = single processor), so rollback
    #               is a code revert with no persistence impact.
    # TESTING     : Ordering regression tests — stale dropped, watermark not
    #               lowered by drops, skew tolerated, channels independent,
    #               missing timestamp accepted.
    # APPROVAL    : Pending backend review.
    # REF         : NAS-REALTIME-ORDERING-2026-08-21
    # ============================================================
    _SKEW_TOLERANCE_SECONDS = 2.0

    def _is_stale_event(
        self,
        nas_id: int,
        channel: str,
        payload: dict[str, Any],
    ) -> bool:
        """Return True when payload predates the last event seen for its channel."""
        raw_ts = payload.get("timestamp")
        try:
            event_at = datetime.fromisoformat(str(raw_ts).replace("Z", "+00:00"))
        except ValueError:
            # Fail open: an unusable producer timestamp must not silently
            # discard live telemetry.
            return False
        if event_at.tzinfo is None:
            event_at = event_at.replace(tzinfo=UTC)

        key = (nas_id, channel)
        last_at = self._last_event_at.get(key)
        if last_at is not None and event_at < last_at - timedelta(
            seconds=self._SKEW_TOLERANCE_SECONDS,
        ):
            logger.info(
                "nats_telemetry.stale_event_dropped",
                nas_id=nas_id,
                channel=channel,
                event_at=event_at.isoformat(),
                last_at=last_at.isoformat(),
            )
            return True

        if last_at is None or event_at > last_at:
            self._last_event_at[key] = event_at
        return False


# Module-level singleton
nats_telemetry_consumer = NatsTelemetryConsumer()
