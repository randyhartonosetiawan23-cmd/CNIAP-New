# ============================================================
# CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-09-21] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Add regression coverage for retry-safe NAS status processing.
# REASON      : A committed transition followed by a swallowed incident failure
#               is acknowledged or treated as a duplicate instead of retried.
# RISK        : A regression could lose outage lifecycle updates after transient failures.
# MITIGATION  : Require failures to propagate and commits to follow incident processing.
# TESTING     : Focused NAS status consumer pytest and Ruff checks.
# APPROVAL    : Pending repository review; no deployment authorized.
# REF         : NAS-OUTAGE-NATS-RETRY-INTEGRITY-2026-09-21
# ============================================================

# [DATE: 2026-09-04] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Preserve consumer retry coverage and add complete-state correlation tests.
# REASON  : The transition fix must not remove existing JetStream delivery guarantees.
# IMPACT  : NAS outage consumer, retry/dead-letter, and incident lifecycle tests.
# REF     : NAS-OUTAGE-TRANSITION-CORRELATION-2026-09-03
#
# [DATE: 2026-09-03] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Add regression coverage for NATS outage transition correlation.
# REASON  : Incident decisions must use the complete ICMP/SNMP state set rather
#           than the single signal carried by one event.
# IMPACT  : NAS outage consumer and incident lifecycle tests only.
# REF     : none

from __future__ import annotations

import json
from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.observability.models.nas_outage_model import TelemetryChannelState
from app.domains.observability.services.nas_outage_service import IncidentManager


def _healthy_connectivity_states() -> dict[str, str]:
    return {
        "icmp": TelemetryChannelState.HEALTHY,
        "snmp": TelemetryChannelState.HEALTHY,
        "radius": TelemetryChannelState.HEALTHY,
        "flow": TelemetryChannelState.HEALTHY,
        "dns": TelemetryChannelState.HEALTHY,
    }


@pytest.mark.asyncio
async def test_unhealthy_event_does_not_open_device_outage_without_both_connectivity_failures() -> (
    None
):
    """Event-driven telemetry degradation must not create a device outage."""
    manager = IncidentManager()
    session = AsyncMock()
    get_states = AsyncMock(return_value=_healthy_connectivity_states())
    open_incident = AsyncMock()
    get_open_incident = AsyncMock(return_value=None)

    with (
        patch(
            "app.domains.observability.services.nas_outage_service.nas_outage_service._get_current_states",
            get_states,
        ),
        patch.object(manager, "open_or_update_incident", open_incident),
        patch.object(manager, "_get_open_incident", get_open_incident),
    ):
        await manager.process_transition(
            nas_id=1,
            signal_source="flow",
            previous_state="healthy",
            new_state="inactive",
            observed_at=datetime.now(UTC),
            reason_code="no_traffic",
            confidence=0.8,
            evidence={},
            session=session,
        )

    get_states.assert_awaited_once_with(1, session)
    open_incident.assert_not_awaited()
    get_open_incident.assert_awaited_once_with(1, session)


@pytest.mark.asyncio
async def test_healthy_event_closes_outage_only_after_all_connectivity_signals_recover() -> (
    None
):
    """A single healthy event must not close an outage prematurely."""
    manager = IncidentManager()
    session = AsyncMock()
    get_states = AsyncMock(return_value=_healthy_connectivity_states())
    open_incident = object()
    get_open_incident = AsyncMock(return_value=open_incident)
    close_incident = AsyncMock()

    with (
        patch(
            "app.domains.observability.services.nas_outage_service.nas_outage_service._get_current_states",
            get_states,
        ),
        patch.object(manager, "_get_open_incident", get_open_incident),
        patch.object(manager, "close_incident", close_incident),
    ):
        await manager.process_transition(
            nas_id=1,
            signal_source="icmp",
            previous_state="inactive",
            new_state="healthy",
            observed_at=datetime.now(UTC),
            reason_code="recovered",
            confidence=0.95,
            evidence={},
            session=session,
        )

    get_states.assert_awaited_once_with(1, session)
    close_incident.assert_awaited_once()


class TestNasStatusConsumerPipeline:
    """Tests for JetStream delivery guarantees and transition wiring."""

    @pytest.mark.asyncio
    async def test_process_transition_exists(self) -> None:
        """Verify that IncidentManager.process_transition is available."""
        manager = IncidentManager()

        assert hasattr(manager, "process_transition")
        assert callable(manager.process_transition)

    @pytest.mark.asyncio
    async def test_consumer_naks_on_pipeline_error(self) -> None:
        """Pipeline errors requeue messages instead of acknowledging them."""
        from app.domains.observability.services.nas_status_consumer import (
            nas_status_consumer,
        )

        message = AsyncMock()
        message.data = json.dumps(
            {
                "nas_id": 1,
                "signal_source": "icmp",
                "previous_state": "healthy",
                "new_state": "inactive",
                "observed_at": datetime.now(UTC).isoformat(),
            },
        ).encode()
        message.subject = "nas.status_changed.v1"
        message.metadata = SimpleNamespace(num_delivered=0)
        message.ack = AsyncMock()
        message.nak = AsyncMock()
        message.term = AsyncMock()

        with patch.object(
            nas_status_consumer,
            "_feed_outage_pipeline",
            side_effect=AttributeError("simulated failure"),
        ):
            await nas_status_consumer._handle_jetstream_msg(message)

        message.ack.assert_not_called()
        message.nak.assert_awaited_once()

    @pytest.mark.asyncio
    async def test_consumer_terms_after_max_deliveries(self) -> None:
        """Max-delivery failures terminate and publish the message to the DLQ."""
        from app.domains.observability.services.nas_status_consumer import (
            nas_status_consumer,
        )

        message = AsyncMock()
        message.data = json.dumps(
            {
                "nas_id": 1,
                "signal_source": "icmp",
                "previous_state": "healthy",
                "new_state": "inactive",
                "observed_at": datetime.now(UTC).isoformat(),
            },
        ).encode()
        message.subject = "nas.status_changed.v1"
        message.metadata = SimpleNamespace(num_delivered=5)
        message.ack = AsyncMock()
        message.nak = AsyncMock()
        message.term = AsyncMock()

        with (
            patch.object(
                nas_status_consumer,
                "_feed_outage_pipeline",
                side_effect=AttributeError("simulated failure"),
            ),
            patch(
                "app.domains.observability.services.nas_status_consumer.nats_manager",
            ) as nats_manager,
        ):
            nats_manager.nc = AsyncMock()
            nats_manager.nc.publish = AsyncMock()
            await nas_status_consumer._handle_jetstream_msg(message)

        message.term.assert_awaited_once()
        message.ack.assert_not_called()
        nats_manager.nc.publish.assert_awaited_once_with(
            "nas.status_changed.dead_letter",
            message.data,
        )

    @pytest.mark.asyncio
    async def test_pipeline_failure_remains_uncommitted_and_retryable(self) -> None:
        """Incident failures escape without committing the transition event."""
        from app.db import session as db_session
        from app.domains.observability.services.nas_outage_service import (
            nas_outage_service,
        )
        from app.domains.observability.services.nas_status_consumer import (
            nas_status_consumer,
        )

        query_result = SimpleNamespace(
            scalars=lambda: SimpleNamespace(first=lambda: None),
        )
        session = MagicMock()
        session.execute = AsyncMock(return_value=query_result)
        session.commit = AsyncMock()
        session_context = MagicMock()
        session_context.__aenter__ = AsyncMock(return_value=session)
        session_context.__aexit__ = AsyncMock(return_value=False)
        session_factory = MagicMock(return_value=session_context)
        process_transition = AsyncMock(
            side_effect=RuntimeError("incident processing unavailable"),
        )

        with (
            patch.object(db_session, "AsyncSessionLocal", session_factory),
            patch.object(
                nas_outage_service.incident_manager,
                "process_transition",
                process_transition,
            ),
            pytest.raises(RuntimeError, match="incident processing unavailable"),
        ):
            await nas_status_consumer._feed_outage_pipeline(
                nas_id=1,
                signal_source="icmp",
                previous_state="healthy",
                new_state="inactive",
                reason_code="probe_failed",
                confidence=0.9,
                observed_at=datetime.now(UTC),
                evidence={},
            )

        process_transition.assert_awaited_once()
        session.commit.assert_not_awaited()

    @pytest.mark.asyncio
    async def test_redis_key_format_documented(self) -> None:
        """Document the canonical Redis key format for outage channels."""
        from app.domains.observability.services.nas_outage_service import (
            REDIS_CHANNEL_PATTERN,
        )

        canonical = REDIS_CHANNEL_PATTERN.format(nas_id=42, signal="icmp")

        assert canonical == "cniap:nas:42:icmp"
