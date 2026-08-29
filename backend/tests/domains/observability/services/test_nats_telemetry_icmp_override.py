# [2026-08-21] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Lock ICMP-authoritative reachability in SNMP telemetry fan-out.
# REASON  : Rust SNMP updates previously claimed is_online=true while the ICMP
#           channel reported the host offline, masking real outages on the
#           monitoring WebSocket feed. These tests pin the cross-validation
#           contract against future regressions.
# IMPACT  : nats_telemetry_consumer metric.update broadcasts.
# REF     : NAS-ICMP-SNMP-CROSS-VALIDATION

import json
from collections.abc import Callable
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest
from app.domains.observability.services.nats_telemetry_consumer import (
    NatsTelemetryConsumer,
)


def _snmp_message(payload: dict) -> SimpleNamespace:
    return SimpleNamespace(
        subject="telemetry.nas.42.update",
        data=json.dumps(payload).encode(),
    )


def _icmp_redis(state: dict | None) -> SimpleNamespace:
    raw = json.dumps(state) if state is not None else None
    return SimpleNamespace(get=AsyncMock(return_value=raw))


@pytest.fixture
def captured_broadcasts() -> tuple[list, Callable]:
    events: list[tuple[str, dict]] = []

    async def _capture(event_type, payload, room=None):
        events.append((event_type, payload))

    return events, _capture


def _metric_update_payloads(events: list[tuple[str, dict]]) -> list[dict]:
    """Fan-out targets multiple rooms; validate every metric.update payload."""
    return [payload for event_type, payload in events if event_type == "metric.update"]


@pytest.mark.asyncio
async def test_snmp_update_cannot_override_icmp_offline(captured_broadcasts):
    events, capture = captured_broadcasts
    consumer = NatsTelemetryConsumer()

    with (
        patch(
            "app.core.cache.cache._get_target_redis",
            new=AsyncMock(return_value=_icmp_redis({"is_online": False})),
        ),
        patch(
            "app.domains.observability.services.nats_telemetry_consumer.broadcast_event",
            side_effect=capture,
        ),
    ):
        await consumer._handle_msg(
            _snmp_message({"nas_id": 42, "is_online": True, "is_snmp_active": True}),
        )

    payloads = _metric_update_payloads(events)
    assert payloads
    for payload in payloads:
        assert payload["is_online"] is False
        assert payload.get("icmp_override") is True


@pytest.mark.asyncio
async def test_fresh_icmp_state_and_latency_are_forwarded(captured_broadcasts):
    events, capture = captured_broadcasts
    consumer = NatsTelemetryConsumer()

    with (
        patch(
            "app.core.cache.cache._get_target_redis",
            new=AsyncMock(
                return_value=_icmp_redis({"is_online": True, "latency_ms": 12.5}),
            ),
        ),
        patch(
            "app.domains.observability.services.nats_telemetry_consumer.broadcast_event",
            side_effect=capture,
        ),
    ):
        await consumer._handle_msg(
            _snmp_message({"nas_id": 42, "is_online": False}),
        )

    payloads = _metric_update_payloads(events)
    assert payloads
    for payload in payloads:
        assert payload["is_online"] is True
        assert payload["latency_ms"] == 12.5
        assert "icmp_override" not in payload


@pytest.mark.asyncio
async def test_missing_icmp_sample_keeps_snmp_payload(captured_broadcasts):
    events, capture = captured_broadcasts
    consumer = NatsTelemetryConsumer()

    with (
        patch(
            "app.core.cache.cache._get_target_redis",
            new=AsyncMock(return_value=_icmp_redis(None)),
        ),
        patch(
            "app.domains.observability.services.nats_telemetry_consumer.broadcast_event",
            side_effect=capture,
        ),
    ):
        await consumer._handle_msg(
            _snmp_message(
                {
                    "nas_id": 42,
                    "is_online": True,
                    "is_snmp_active": True,
                    "memory_percent": None,
                    "memory_metric_source": None,
                    "memory_metric_reason": "hr_storage_ram_absent",
                    "storage_percent": 21.5,
                    "storage_size_bytes": 134_217_728,
                    "storage_metric_source": "host_resources_discovery",
                    "storage_metric_reason": None,
                    "storage_semantics": "aggregate_fixed_disk",
                    "snmp_profile_version": "host-resources-v1",
                },
            ),
        )

    payloads = _metric_update_payloads(events)
    assert payloads
    for payload in payloads:
        assert payload["is_online"] is True
        assert payload["memory_percent"] is None
        assert payload["memory_metric_source"] is None
        assert payload["storage_percent"] == 21.5
        assert payload["storage_size_bytes"] == 134_217_728
        assert payload["storage_metric_source"] == "host_resources_discovery"
        assert payload["storage_metric_reason"] is None
        assert payload["storage_semantics"] == "aggregate_fixed_disk"
        assert payload["snmp_profile_version"] == "host-resources-v1"
        assert "icmp_override" not in payload


# ==============================================================================
# [2026-08-21] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Lock per-(nas, channel) monotonic ordering at telemetry fan-out.
# REASON  : Delayed or retried producer samples could overwrite fresher
#           WebSocket state; the consumer must drop events older than the
#           channel watermark (with a small skew tolerance) before broadcast.
# IMPACT  : nats_telemetry_consumer metric.update broadcasts.
# REF     : NAS-REALTIME-ORDERING-2026-08-21
# ==============================================================================

_T0 = "2026-08-21T00:00:10+00:00"
_T_OLDER = "2026-08-21T00:00:03+00:00"  # 7s behind → beyond 2s skew → dropped
_T_WATERMARK_PROBE = "2026-08-21T00:00:07.500000+00:00"  # proves drop kept watermark
_T_WITHIN_SKEW = "2026-08-21T00:00:09+00:00"  # 1s behind → tolerated


class TestChannelOrderingEnforcement:
    @staticmethod
    def _msg(
        ts: str | None,
        subject: str = "telemetry.nas.7.update",
    ) -> SimpleNamespace:
        payload: dict = {"nas_id": 7, "is_online": True}
        if ts is not None:
            payload["timestamp"] = ts
        return SimpleNamespace(subject=subject, data=json.dumps(payload).encode())

    @staticmethod
    def _consumer_patches(capture):
        return (
            patch(
                "app.core.cache.cache._get_target_redis",
                new=AsyncMock(return_value=None),
            ),
            patch(
                "app.domains.observability.services.nats_telemetry_consumer.broadcast_event",
                side_effect=capture,
            ),
        )

    @pytest.mark.asyncio
    async def test_stale_event_beyond_skew_is_dropped(self, captured_broadcasts):
        events, capture = captured_broadcasts
        consumer = NatsTelemetryConsumer()
        icmp_patch, broadcast_patch = self._consumer_patches(capture)

        with icmp_patch, broadcast_patch:
            await consumer._handle_msg(self._msg(_T0))
            assert len(events) == 2  # monitoring + dashboard rooms

            await consumer._handle_msg(self._msg(_T_OLDER))
            assert len(events) == 2, "stale event must not be broadcast"

            # The dropped event must not lower the channel watermark.
            await consumer._handle_msg(self._msg(_T_WATERMARK_PROBE))
            assert len(events) == 2, "watermark was lowered by a dropped event"

            await consumer._handle_msg(self._msg(_T_WITHIN_SKEW))
            assert len(events) == 4, "event within skew tolerance must broadcast"

    @pytest.mark.asyncio
    async def test_channels_order_independently(self, captured_broadcasts):
        events, capture = captured_broadcasts
        consumer = NatsTelemetryConsumer()
        icmp_patch, broadcast_patch = self._consumer_patches(capture)

        with icmp_patch, broadcast_patch:
            await consumer._handle_msg(self._msg(_T0))  # snmp watermark = T0

            # Older than the snmp watermark, but first event on the trap
            # channel — must not be treated as stale.
            await consumer._handle_msg(
                self._msg(_T_OLDER, subject="telemetry.nas.7.trap"),
            )

        assert len(events) == 4

    @pytest.mark.asyncio
    async def test_missing_timestamp_is_accepted(self, captured_broadcasts):
        events, capture = captured_broadcasts
        consumer = NatsTelemetryConsumer()
        icmp_patch, broadcast_patch = self._consumer_patches(capture)

        with icmp_patch, broadcast_patch:
            # Normalizer injects now() when the producer omits timestamp.
            await consumer._handle_msg(self._msg(None))

        assert len(events) == 2
