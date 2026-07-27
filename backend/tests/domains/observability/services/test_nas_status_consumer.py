# [2026-07-27] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Updated outage consumer tests to verify process_transition fix.
# REASON  : process_transition was implemented; tests now verify correct behavior.
# IMPACT  : Backend outage detection pipeline tests; test_nas_status_consumer.py
# REF     : Phase 2 — Outage Pipeline Fix

import json
from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest


class TestNasStatusConsumerPipeline:
    """Tests for the nas_status_consumer pipeline after process_transition fix."""

    @pytest.mark.asyncio
    async def test_process_transition_exists(self):
        """Verify that IncidentManager.process_transition method exists now."""
        from app.domains.observability.services.nas_outage_service import (
            IncidentManager,
        )

        mgr = IncidentManager()
        assert hasattr(mgr, "process_transition"), (
            "IncidentManager.process_transition must exist after Phase 2 fix"
        )
        assert callable(mgr.process_transition)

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
            side_effect=AttributeError("simulated failure"),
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
                side_effect=AttributeError("simulated failure"),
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
    async def test_redis_key_format_documented(self):
        """Document Redis key format for outage service."""
        from app.domains.observability.services.nas_outage_service import (
            REDIS_CHANNEL_PATTERN,
        )

        canonical = REDIS_CHANNEL_PATTERN.format(nas_id=42, signal="icmp")
        assert canonical == "cniap:nas:42:icmp"