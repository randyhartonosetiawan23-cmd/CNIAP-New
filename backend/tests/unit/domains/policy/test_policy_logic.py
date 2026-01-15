from datetime import UTC, datetime, timedelta

from app.domains.policy.models.policy import PolicyEffect, PolicyRule, PolicyScope


def test_policy_is_currently_valid_active():
    """Test is_currently_valid when within time window."""
    now = datetime.now(UTC)
    rule = PolicyRule(
        name="Test Rule",
        slug="test-rule",
        valid_from=now - timedelta(hours=1),
        valid_until=now + timedelta(hours=1),
        scope=PolicyScope.AUTHORIZATION,
        effect=PolicyEffect.PERMIT,
    )
    assert rule.is_currently_valid() is True


def test_policy_is_currently_valid_future():
    """Test is_currently_valid when starting in future."""
    now = datetime.now(UTC)
    rule = PolicyRule(
        name="Future Rule",
        slug="future-rule",
        valid_from=now + timedelta(hours=1),
        scope=PolicyScope.AUTHORIZATION,
        effect=PolicyEffect.PERMIT,
    )
    assert rule.is_currently_valid() is False


def test_policy_risk_level_critical():
    """Test risk level calculation for DENY + Drop."""
    rule = PolicyRule(
        name="Critical Rule",
        slug="critical-rule",
        scope=PolicyScope.AUTHORIZATION,
        effect=PolicyEffect.DENY,
        conditions={},  # No conditions = broad (Risk +15)
        actions=[
            {"type": "radius_coa"},  # COA (Risk +20)
        ],
    )
    # Risk Score: Deny(+10) + COA(+20) + NoConditions(+15) + Auth(+5) = 50 -> Critical
    assert rule.calculate_risk_level() == "critical"


def test_policy_risk_level_low():
    """Test risk level calculation for safe rule."""
    rule = PolicyRule(
        name="Safe Rule",
        slug="safe-rule",
        scope=PolicyScope.ACCOUNTING,
        effect=PolicyEffect.PERMIT,
        conditions={"client_ip": "192.168.1.1"},  # Has conditions
        actions=[],
    )
    # Risk Score: Permit(0) + NoConditions(0) + Accounting(0) = 0 -> Low
    assert rule.calculate_risk_level() == "low"
