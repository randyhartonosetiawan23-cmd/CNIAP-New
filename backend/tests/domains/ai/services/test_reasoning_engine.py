from datetime import UTC, datetime
from unittest.mock import AsyncMock, patch

import pytest
from app.domains.ai.reasoning_engine import Hypothesis, ReasoningEngine, Signal
from app.domains.ai.services.anomaly_service import AnomalyResult


@pytest.fixture
def reasoning_engine():
    return ReasoningEngine()


@pytest.fixture
def mock_anomaly_service():
    with patch("app.domains.ai.reasoning_engine.anomaly_service") as mock:
        yield mock


@pytest.fixture
def mock_radius_coa_service():
    # Patch the GLOBAL service instance where it is defined,
    # because reasoning_engine imports it locally inside the function.
    with patch(
        "app.domains.radius.services.radius_coa_service.radius_coa_service",
    ) as mock:
        mock.disconnect_user = AsyncMock(return_value=1)
        yield mock


def test_analyze_heuristic_ap_latency(reasoning_engine):
    # Arrange
    signals = [
        Signal(
            source="zabbix",
            severity="warning",
            entity_id="AP-01",
            message="High latency on AP-01",
            timestamp=datetime.now(UTC),
        ),
        Signal(
            source="radius",
            severity="warning",
            entity_id="user_A",
            message="Auth failure via AP-01",
            timestamp=datetime.now(UTC),
        ),
    ]

    # Act
    hypotheses = reasoning_engine.analyze(signals)

    # Assert
    assert len(hypotheses) == 1
    h = hypotheses[0]
    assert h.confidence_score == 0.85
    assert "AP latency" in h.summary
    assert h.root_cause_candidate == "AP-01"


def test_analyze_heuristic_switch_down(reasoning_engine):
    # Arrange: 4 down signals
    signals = [
        Signal(
            source="zabbix",
            severity="critical",
            entity_id=f"Switch-{i}",
            message="Link down",
            timestamp=datetime.now(UTC),
        )
        for i in range(4)
    ]

    # Act
    hypotheses = reasoning_engine.analyze(signals)

    # Assert
    assert len(hypotheses) == 1
    h = hypotheses[0]
    assert h.root_cause_candidate == "Upstream Aggregation Switch"
    assert h.risk_level == "high"


def test_analyze_with_ml_anomaly_detected(reasoning_engine, mock_anomaly_service):
    # Arrange
    signals = []
    usage_data = [{"username": "anomaly_user", "bytes": 999999}]

    # Mock Anomaly Service Response
    mock_anomaly_service.detect_anomalies.return_value = [
        AnomalyResult(
            entity_id="anomaly_user",
            is_anomaly=True,
            score=-0.25,  # Very anomalous
            details={},
        ),
    ]

    # Act
    hypotheses = reasoning_engine.analyze_with_ml(signals, usage_data)

    # Assert
    assert len(hypotheses) == 1
    h = hypotheses[0]
    assert h.root_cause_candidate == "anomaly_user"
    assert h.confidence_score >= 0.9  # Should be high for -0.25 score
    assert h.risk_level == "high" or h.risk_level == "medium"


@pytest.mark.asyncio
async def test_analyze_with_ml_anomaly_and_signal_correlation(
    reasoning_engine,
    mock_anomaly_service,
):
    # Marked async because analyze_with_ml uses asyncio.create_task internally
    # Arrange
    signals = [
        Signal(
            source="radius",
            severity="warning",
            entity_id="anomaly_user",
            message="Auth failure",
            timestamp=datetime.now(UTC),
        ),
    ]
    usage_data = [{"username": "anomaly_user"}]

    # Mock
    mock_anomaly_service.detect_anomalies.return_value = [
        AnomalyResult(
            entity_id="anomaly_user",
            is_anomaly=True,
            score=-0.25,
            details={},
        ),
    ]

    # Act
    hypotheses = reasoning_engine.analyze_with_ml(signals, usage_data)

    # Assert
    h = hypotheses[0]
    assert h.confidence_score >= 0.95  # Boosted
    assert "Security Alert" in h.summary
    assert h.risk_level == "critical"


@pytest.mark.asyncio
async def test_trigger_remediation_critical(reasoning_engine, mock_radius_coa_service):
    # Arrange
    hypothesis = Hypothesis(
        confidence_score=0.9,  # critical is > 0.85
        summary="Critical Anomaly",
        root_cause_candidate="hacker_user",
        recommended_action="Ban",
        contributing_signals=[],
        risk_level="critical",
    )

    # Act
    # Patch get_async_session where it is defined (app.core.db)
    with patch("app.core.db.get_async_session") as mock_ws:
        mock_session = AsyncMock()
        mock_ws.return_value.__aenter__.return_value = mock_session

        await reasoning_engine.trigger_remediation(hypothesis)

    # Assert
    mock_radius_coa_service.disconnect_user.assert_called_once()
    call_args = mock_radius_coa_service.disconnect_user.call_args
    # call args: (session, username)
    assert call_args[0][1] == "hacker_user"


@pytest.mark.asyncio
async def test_trigger_remediation_low_confidence_ignored(
    reasoning_engine,
    mock_radius_coa_service,
):
    # Arrange
    hypothesis = Hypothesis(
        confidence_score=0.5,
        summary="Low confidence",
        root_cause_candidate="user",
        recommended_action="Log",
        contributing_signals=[],
        risk_level="medium",
    )

    # Act
    await reasoning_engine.trigger_remediation(hypothesis)

    # Assert
    mock_radius_coa_service.disconnect_user.assert_not_called()
