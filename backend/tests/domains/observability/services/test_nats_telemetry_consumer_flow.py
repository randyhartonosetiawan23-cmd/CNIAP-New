# [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Add JetStream callback coverage for flow-stat failure handling.
# REASON  : The outer telemetry callback must NAK a failed flow-stat message
#           instead of ACKing it after an inner processor error.
# IMPACT  : NATS telemetry consumer reliability regression coverage only.
# REF     : CNIAP-FLOW-NATS-REDELIVERY-2026-08-29

import json
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest


@pytest.mark.asyncio
async def test_flow_stats_failure_naks_at_jetstream_callback_boundary():
    from app.domains.observability.services.nats_telemetry_consumer import (
        NatsTelemetryConsumer,
    )

    message = AsyncMock()
    message.subject = "telemetry.flow.stats"
    message.data = b'{"payload":{}}'
    message.metadata = SimpleNamespace(num_delivered=1)

    consumer = NatsTelemetryConsumer()
    with patch(
        "app.domains.analytics.services.flow_stats_consumer.process_flow_stats_message",
        new_callable=AsyncMock,
        side_effect=RuntimeError("cache unavailable"),
    ):
        await consumer._handle_jetstream_msg(message)

    message.ack.assert_not_awaited()
    message.nak.assert_awaited_once()


# ============================================================
# CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Add the active NATS top-talker routing regression.
# REASON      : Rust publishes flow analytics on the TELEMETRY stream, so the
#               backend callback must process and ACK top-talker reports rather
#               than silently dropping them after subscription delivery.
# RISK        : An incorrect subject or payload wrapper leaves the flow browser
#               empty while the JetStream consumer still reports healthy ACKs.
# MITIGATION  : Assert the exact subject, backend envelope, and successful ACK;
#               failures remain visible through the existing NAK path.
# TESTING     : Required: backend pytest, Ruff, and mypy.
# APPROVAL    : Pending repository review.
# REF         : CNIAP-FLOW-TOPTALKER-INTEGRATION-2026-08-29
# ============================================================
@pytest.mark.asyncio
async def test_top_talkers_subject_processes_and_acks():
    from app.domains.observability.services.nats_telemetry_consumer import (
        NatsTelemetryConsumer,
    )

    payload = {
        "timestamp": "2026-08-29T01:00:00+00:00",
        "window_seconds": 300,
        "talkers": [
            {"ip": "192.0.2.10", "bytes": 4000, "packets": 40, "flows": 1, "rank": 1},
        ],
        "total_unique_ips": 1,
    }
    message = AsyncMock()
    message.subject = "telemetry.flow.toptalkers"
    message.data = json.dumps(payload).encode()
    message.metadata = SimpleNamespace(num_delivered=1)

    consumer = NatsTelemetryConsumer()
    with patch(
        "app.domains.analytics.services.flow_service.flow_service.process_top_talkers",
        new_callable=AsyncMock,
    ) as process_top_talkers:
        await consumer._handle_jetstream_msg(message)

    process_top_talkers.assert_awaited_once_with({"payload": payload})
    message.ack.assert_awaited_once()
    message.nak.assert_not_awaited()
