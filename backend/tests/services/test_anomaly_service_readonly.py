"""Tests for the read-only pull path in AnomalyDetectionService.

Validates: Requirements 11.1, 11.4

- 11.1: The HTTP pull path (_analyze_real_data) is read-only — it must never
        insert AnomalyEvent ORM rows. Persistence is exclusively the
        RabbitMQ consumer's (anomaly_consumer.py) responsibility.
- 11.4: The DB read path (_fetch_db_anomalies) must continue to work and
        return schema AnomalyEvent objects.
"""

from __future__ import annotations

from datetime import UTC, datetime
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

# ---------------------------------------------------------------------------
# Test 1 — pull path performs no DB insert
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_analyze_real_data_no_db_insert():
    """_analyze_real_data builds schema AnomalyEvent objects for display only.
    It must NOT call session.add() with any AnomalyEvent ORM instance.

    Validates: Requirements 11.1, 11.4 (single authoritative ingestion path)
    """
    from app.domains.ai.services.anomaly_service import AnomalyDetectionService

    # Build service instance without triggering __init__ config loading
    service = AnomalyDetectionService.__new__(AnomalyDetectionService)
    service.forensic_engine = MagicMock()

    # Mock forensic engine analyze() to return a minimal structured report
    mock_severity = MagicMock()
    mock_severity.level = MagicMock()
    mock_severity.level.value = "medium"
    mock_severity.score = 0.5
    mock_severity.confidence = 0.7
    mock_severity.factors = []

    mock_report = MagicMock()
    mock_report.severity = mock_severity
    mock_report.narrative = "Test narrative"
    mock_report.incident_id = "test-incident-001"
    service.forensic_engine.analyze.return_value = mock_report

    # Sample rust_data with two anomalies
    rust_data = {
        "collectors": {"netflow": {"packets_received": 100}},
        "predictions": {"predictions": []},
        "cache": {},
        "recent_anomalies": {
            "anomalies": [
                {
                    "anomaly_type": "ScanPattern",
                    "src_ip": "192.168.1.1",
                    "description": "Port scan detected",
                    "severity": 4,
                    "bytes": 1024,
                    "event_id": "test-001",
                },
                {
                    "anomaly_type": "RateBurstAnomaly",
                    "src_ip": "192.168.1.2",
                    "description": "Rate burst detected",
                    "severity": 3,
                    "bytes": 10240,
                    "event_id": "test-002",
                },
            ],
        },
    }

    mock_session = AsyncMock()

    with patch(
        "app.domains.ai.services.anomaly_service.notification_service",
    ) as mock_notif:
        mock_notif.create_notification = AsyncMock()
        result = await service._analyze_real_data(rust_data, None, mock_session)

    # KEY ASSERTIONS — no ORM writes must occur
    mock_session.add.assert_not_called()
    mock_session.commit.assert_not_called()

    # The method must still return schema AnomalyEvent objects for display
    assert len(result) >= 2  # At least the 2 Rust anomalies

    # Every returned object must be a schema AnomalyEvent (Pydantic), not an ORM model
    from app.domains.ai.schemas import AnomalyEvent as AnomalyEventSchema

    for event in result:
        assert isinstance(event, AnomalyEventSchema), (
            f"Expected schema AnomalyEvent, got {type(event)}"
        )


# ---------------------------------------------------------------------------
# Test 2 — DB read path is unchanged and returns schema objects
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_fetch_db_anomalies_unchanged():
    """_fetch_db_anomalies converts DB AnomalyEvent ORM rows to schema objects.

    Validates: Requirement 11.4 (DB read path retained)
    """
    from app.domains.ai.schemas import AnomalyEvent as AnomalyEventSchema
    from app.domains.ai.schemas import AnomalySeverity

    # Build service instance without config loading
    from app.domains.ai.services.anomaly_service import AnomalyDetectionService

    service = AnomalyDetectionService.__new__(AnomalyDetectionService)
    service.forensic_engine = MagicMock()

    # Build two mock ORM AnomalyEvent rows with all required attributes
    def _make_db_event(idx: int) -> MagicMock:
        ev = MagicMock()
        ev.id = f"db-event-{idx}"
        ev.timestamp = datetime.now(UTC)
        ev.type = "port_scan"
        ev.severity = AnomalySeverity.HIGH
        ev.description = f"DB anomaly {idx}"
        ev.affected_entity = f"10.0.0.{idx}"
        ev.confidence_score = 0.9
        ev.narrative_report = None
        ev.is_resolved = False
        return ev

    db_events = [_make_db_event(1), _make_db_event(2)]

    # Mock session.execute → scalars().all() returns db_events
    mock_result = MagicMock()
    mock_result.scalars.return_value.all.return_value = db_events
    mock_session = AsyncMock()
    mock_session.execute = AsyncMock(return_value=mock_result)

    result = await service._fetch_db_anomalies(mock_session)

    # Should have returned 2 schema objects (one per DB row)
    assert len(result) == 2

    # Every returned item must be the schema AnomalyEvent (Pydantic), not ORM
    for event in result:
        assert isinstance(event, AnomalyEventSchema), (
            f"Expected schema AnomalyEvent, got {type(event)}"
        )


# [DATE: 2026-09-22] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Preserve healthy Rust endpoint data when prediction fetch times out.
# REASON  : A slow prediction query currently collapses the complete Rust pull
#           into demo mode and emits a false unavailable error.
# IMPACT  : FastAPI AI anomaly data collection and Rust Engine degradation path.
# REF     : CNIAP-RUST-PREDICTION-DEGRADATION-2026-09-22
@pytest.mark.asyncio
async def test_fetch_rust_data_keeps_partial_results_when_prediction_times_out():
    """A single slow Rust endpoint must not discard healthy endpoint data."""
    import httpx
    from app.domains.ai.services.anomaly_service import AnomalyDetectionService

    service = AnomalyDetectionService.__new__(AnomalyDetectionService)
    service.headers = {}

    class _Response:
        def __init__(self, payload: dict[str, object]) -> None:
            self.status_code = 200
            self._payload = payload

        def json(self) -> dict[str, object]:
            return self._payload

    class _Client:
        async def __aenter__(self) -> _Client:
            return self

        async def __aexit__(self, *_args: object) -> None:
            return None

        async def get(self, url: str) -> _Response:
            if url.endswith("/predictions"):
                raise httpx.ReadTimeout("prediction endpoint timed out")
            if url.endswith("/collectors"):
                return _Response({"collectors": {"netflow": True}})
            if url.endswith("/cache/stats"):
                return _Response({"cache": {"hits": 1}})
            return _Response({"anomalies": []})

    with patch(
        "app.domains.ai.services.anomaly_service.httpx.AsyncClient",
        return_value=_Client(),
    ):
        result = await service._fetch_rust_data()

    assert result is not None
    assert result["collectors"] == {"collectors": {"netflow": True}}
    assert result["predictions"] is None
    assert result["cache"] == {"cache": {"hits": 1}}
    assert result["recent_anomalies"] == {"anomalies": []}
