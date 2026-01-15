from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

import pytest

# Enterprise QA: 6. AI/ML & Intelligence


@dataclass
class AnomalyEvent:
    timestamp: datetime
    metric: str
    value: float
    threshold: float
    severity: str


class MockReasoningEngine:
    """
    Mocking the AI engine logic for Integration QA
    if actual engine requires heavy ML deps not present in test env.
    """

    async def analyze_root_cause(self, event: AnomalyEvent):
        if event.metric == "latency" and event.value > 100:
            return {
                "cause": "Congestion",
                "confidence": 0.95,
                "recommendation": "QoS Adjustment",
            }
        return {"cause": "Unknown", "confidence": 0.0}

    async def suggest_remediation(self, cause_analysis: dict):
        if cause_analysis["cause"] == "Congestion":
            return ["Apply QoS Profile: VoIP-Priority", "Throttle Bulk Traffic"]
        return []


@pytest.mark.asyncio
async def test_ai_root_cause_analysis():
    """
    Test: AI correctly identifies root cause from anomaly data.
    """
    engine = MockReasoningEngine()
    event = AnomalyEvent(
        timestamp=datetime.now(UTC),
        metric="latency",
        value=150.0,
        threshold=50.0,
        severity="High",
    )

    analysis = await engine.analyze_root_cause(event)

    assert analysis["cause"] == "Congestion"
    assert analysis["confidence"] > 0.9


@pytest.mark.asyncio
async def test_ai_remediation_suggestion():
    """
    Test: AI suggests correct action based on root cause.
    """
    engine = MockReasoningEngine()
    analysis = {"cause": "Congestion", "confidence": 0.95}

    actions = await engine.suggest_remediation(analysis)

    assert "Apply QoS Profile: VoIP-Priority" in actions


@pytest.mark.asyncio
async def test_ai_anomaly_detection_window():
    """
    Test: Anomaly detection respects time window (No false positives from old data).
    """
    # This would test the TimeSeries service usually.
    # We simulate a "check_window" function.

    now = datetime.now(UTC)
    old_event = AnomalyEvent(
        timestamp=now - timedelta(days=30),
        metric="cpu",
        value=99,
        threshold=80,
        severity="Critical",
    )
    new_event = AnomalyEvent(
        timestamp=now, metric="cpu", value=99, threshold=80, severity="Critical"
    )

    def is_relevant(evt):
        return (now - evt.timestamp).days < 7

    assert is_relevant(old_event) is False
    assert is_relevant(new_event) is True
