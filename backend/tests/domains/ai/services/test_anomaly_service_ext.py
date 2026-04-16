from datetime import UTC, datetime
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.ai.schemas import AnomalySeverity
from app.domains.ai.services.anomaly_service import ai_anomaly_service
from app.domains.analytics.services.forensic_engine import SeverityLevel


@pytest.mark.asyncio
async def test_fetch_rust_data_success():
    """Test fetching data from Rust engine with mocked HTTP calls."""
    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.json.return_value = {"status": "ok", "anomalies": []}

    with patch("httpx.AsyncClient.get", new_callable=AsyncMock) as m_get:
        m_get.return_value = mock_resp

        data = await ai_anomaly_service._fetch_rust_data()
        assert data is not None
        assert data["source"] == "rust_engine"
        assert "recent_anomalies" in data


@pytest.mark.asyncio
async def test_fetch_rust_data_failure():
    """Test graceful degradation when Rust engine is down."""
    with patch("httpx.AsyncClient.get", side_effect=Exception("Connection Refused")):
        data = await ai_anomaly_service._fetch_rust_data()
        assert data is None


@pytest.mark.asyncio
async def test_analyze_security_posture_no_rust():
    """Test security posture analysis with unavailable Rust engine."""
    with patch.object(
        ai_anomaly_service,
        "_fetch_rust_data",
        new_callable=AsyncMock,
    ) as m_fetch:
        m_fetch.return_value = None

        report = await ai_anomaly_service.analyze_security_posture()
        assert report.risk_score == 10  # Baseline
        assert report.active_threats == 0
        assert len(report.anomalies) == 0


@pytest.mark.asyncio
async def test_analyze_real_data_processing():
    """Test processing of real data from Rust into AnomalyEvents."""
    rust_data = {
        "recent_anomalies": {
            "anomalies": [
                {
                    "anomaly_type": "ScanPattern",
                    "severity": 4,
                    "description": "Port scan identified",
                    "src_ip": "10.0.0.5",
                    "event_id": "e-123",
                    "bytes": 5000000,
                },
            ],
        },
        "collectors": {"netflow": {"packets_received": 150000}},  # High packets
    }

    # Mock TimeContext
    time_ctx = MagicMock()
    time_ctx.is_night_shift = False
    time_ctx.day_type = "Normal"

    # Mock Forensic Engine analyze result
    mock_severity = MagicMock()
    mock_severity.level = SeverityLevel.HIGH
    mock_severity.score = 85
    mock_severity.confidence = 0.9
    mock_severity.factors = []

    mock_report = MagicMock()
    mock_report.severity = mock_severity
    mock_report.narrative = "High severity port scan detected"
    mock_report.incident_id = "inc-1"

    with (
        patch.object(
            ai_anomaly_service.forensic_engine,
            "analyze",
            return_value=mock_report,
        ),
        patch(
            "app.domains.observability.services.notification_service.notification_service.create_notification",
            new_callable=AsyncMock,
        ) as m_notif,
    ):
        anomalies = await ai_anomaly_service._analyze_real_data(
            rust_data,
            time_ctx,
            session=MagicMock(),
        )

        assert len(anomalies) >= 2
        types = [a.type for a in anomalies]
        assert "port_scan" in types
        assert "traffic_spike" in types
        assert m_notif.called


def test_calculate_risk_score():
    """Test risk score calculation logic."""
    from app.domains.ai.schemas import AnomalyEvent

    anomalies = [
        AnomalyEvent(
            id="1",
            timestamp=datetime.now(UTC),
            type="t1",
            severity=AnomalySeverity.CRITICAL,
            description="d1",
            affected_entity="e1",
            confidence_score=0.9,
            action_required=True,
        ),
        AnomalyEvent(
            id="2",
            timestamp=datetime.now(UTC),
            type="t2",
            severity=AnomalySeverity.LOW,
            description="d2",
            affected_entity="e2",
            confidence_score=0.9,
            action_required=False,
        ),
    ]
    # base 10 + 30 (critical) + 5 (low) = 45
    assert ai_anomaly_service._calculate_risk_score(anomalies) == 45

    # Max out at 100
    many_anomalies = [
        AnomalyEvent(
            id=str(i),
            timestamp=datetime.now(UTC),
            type="t",
            severity=AnomalySeverity.CRITICAL,
            description="d",
            affected_entity="e",
            confidence_score=1.0,
            action_required=True,
        )
        for i in range(10)
    ]
    assert ai_anomaly_service._calculate_risk_score(many_anomalies) == 100
