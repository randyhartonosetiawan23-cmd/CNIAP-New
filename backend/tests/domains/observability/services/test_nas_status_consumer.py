# [2026-07-27] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Added nas_status_consumer pipeline failure tests.
# REASON  : consumer calls IncidentManager.process_transition() which does not exist.
#           Error is caught but consumer may not NAK properly. Tests verify pipeline gap.
# IMPACT  : Backend outage detection pipeline; backend/tests/domains/observability/services/
# REF     : Phase 2 — Outage Pipeline Fix

import json
from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest


class TestNasStatusConsumerPipeline:
    """The nas_status_consumer._feed_outage_pipeline calls
    nas_outage_service.incident_manager.process_transition() which does not exist.
    Tests verify the pipeline is broken and must be fixed."""

    @pytest.mark.asyncio
    async def test_process_transition_method_does_not_exist(self):
        """Verify that IncidentManager has no process_transition method.
        This documents the root cause of the silent failure."""
        from app.domains.observability.services.nas_outage_service import (
            IncidentManager,
        )

        mgr = IncidentManager()
        assert not hasattr(mgr, "process_transition"), (
            "IncidentManager.process_transition should NOT exist yet — "
            "the consumer incorrectly calls it, causing silent failure"
        )

    @pytest.mark.asyncio
    async def test_consumer_naks_on_pipeline_error(self):
        """When _feed_outage_pipeline raises, the consumer catches the broad
        Exception and NAKs (requeues) the message — it should NOT ACK."""
        from app.domains.observability.services.nas_status_consumer import (
            nas_status_consumer,
        )

        mock_msg = AsyncMock()
        mock_msg.data = json.dumps({
            "nas_id": 1,
            "signal_source": "icmp",
            "previous_state": "healthy",
            "new_state": "inactive",
            "observed_at": datetime.now(UTC).isoformat(),
        }).encode()
        mock_msg.subject = "nas.status_changed.v1"
        mock_msg.metadata = SimpleNamespace(num_delivered=0)
        mock_msg.ack = AsyncMock()
        mock_msg.nak = AsyncMock()
        mock_msg.term = AsyncMock()

        with patch.object(
            nas_status_consumer, "_feed_outage_pipeline",
            side_effect=AttributeError("process_transition not found"),
        ):
            await nas_status_consumer._handle_jetstream_msg(mock_msg)

        mock_msg.ack.assert_not_called()
        mock_msg.nak.assert_called_once()

    @pytest.mark.asyncio
    async def test_consumer_terms_after_max_deliveries(self):
        """After max_deliver=5 failures, consumer should term + DLQ, not ack."""
        from app.domains.observability.services.nas_status_consumer import (
            nas_status_consumer,
        )

        mock_msg = AsyncMock()
        mock_msg.data = json.dumps({
            "nas_id": 1,
            "signal_source": "icmp",
            "previous_state": "healthy",
            "new_state": "inactive",
            "observed_at": datetime.now(UTC).isoformat(),
        }).encode()
        mock_msg.subject = "nas.status_changed.v1"
        mock_msg.metadata = SimpleNamespace(num_delivered=5)
        mock_msg.ack = AsyncMock()
        mock_msg.nak = AsyncMock()
        mock_msg.term = AsyncMock()

        with (
            patch.object(
                nas_status_consumer, "_feed_outage_pipeline",
                side_effect=AttributeError("process_transition not found"),
            ),
            patch(
                "app.domains.observability.services.nas_status_consumer.nats_manager",
            ) as mock_nats,
        ):
            mock_nats.nc = AsyncMock()
            mock_nats.nc.publish = AsyncMock()
            await nas_status_consumer._handle_jetstream_msg(mock_msg)

        mock_msg.term.assert_called_once()
        mock_msg.ack.assert_not_called()

    @pytest.mark.asyncio
    async def test_redis_key_format_mismatch_documented(self):
        """Go engine uses untagged keys like 'cniap:nas:{id}:icmp' while
        Rust uses hash-tagged keys 'cniap:nas:{id}:icmp' with different types.
        This documents the mismatch that causes status inconsistency."""
        from app.domains.observability.services.nas_outage_service import (
            REDIS_CHANNEL_PATTERN,
        )

        canonical = REDIS_CHANNEL_PATTERN.format(nas_id=42, signal="icmp")
        assert canonical == "cniap:nas:42:icmp"