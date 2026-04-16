import pytest
from datetime import UTC, datetime
from app.domains.analytics.services.forensic_engine import (
    PolicyEngine, ResponseEngine, NarrativeEngine, ForensicContext, AnomalyType, ActionType
)

@pytest.fixture
def mock_context():
    return ForensicContext(
        username="attacker",
        activity_count=25,
        anomaly_type=AnomalyType.BRUTE_FORCE,
        timestamp=datetime.now(UTC),
        ip_address="1.2.3.4"
    )

# =============================================================================
# FORENSIC POLICY & SEVERITY
# =============================================================================
class TestAnalyticsForensics:
    def test_calculate_severity_brute_force(self, mock_context):
        engine = PolicyEngine()
        result = engine.calculate_severity(mock_context)
        assert result.level.value == "critical"
        assert "Brute force" in result.primary_reason

    def test_generate_incident_narrative(self, mock_context):
        policy = PolicyEngine()
        resp = ResponseEngine()
        narrative = NarrativeEngine()
        
        severity = policy.calculate_severity(mock_context)
        actions = resp.generate_actions(mock_context, severity)
        report = narrative.generate_narrative(mock_context, severity, actions)
        
        assert "**SECURITY INCIDENT REPORT**" in report
        assert "attacker" in report
