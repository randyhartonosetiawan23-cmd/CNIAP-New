"""Comprehensive tests for app/domains/automation/services/escalation_service.py"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.automation.services.escalation_service import EscalationService


@pytest.fixture
def service():
    return EscalationService()


@pytest.fixture
def mock_session():
    return AsyncMock()


def make_rule(rule_id=1, name="CritRule", severity_filter=None, is_active=True):
    rule = MagicMock()
    rule.id = rule_id
    rule.name = name
    rule.severity_filter = severity_filter or ["critical"]
    rule.is_active = is_active
    rule.l1_contacts = ["ops@test.com"]
    rule.l2_contacts = ["manager@test.com"]
    rule.l3_contacts = []
    rule.l4_contacts = []
    rule.l1_delay_minutes = 0
    rule.l2_delay_minutes = 15
    rule.l3_delay_minutes = 60
    rule.l4_delay_minutes = 240
    return rule


def make_alert(alert_id=1, severity="critical", is_resolved=False):
    alert = MagicMock()
    alert.id = alert_id
    alert.alert_name = "High CPU"
    # severity must be an enum-like object with .value
    severity_mock = MagicMock()
    severity_mock.value = severity
    alert.severity = severity_mock
    alert.message = "CPU usage > 90%"
    alert.source = "prometheus"
    alert.is_resolved = is_resolved
    alert.created_at = datetime.now(UTC)
    return alert


def make_escalation(level=1, rule_id=1, alert_id="ALT001"):
    esc = MagicMock()
    esc.id = 1
    esc.rule_id = rule_id
    esc.alert_id = alert_id
    esc.current_level = level
    esc.is_resolved = False
    esc.last_escalated_at = datetime.now(UTC) - timedelta(minutes=30)
    esc.notified_contacts = []
    return esc


# =============================================================================
# create_rule
# =============================================================================
class TestCreateRule:
    @pytest.mark.asyncio
    async def test_creates_rule_with_defaults(self, service, mock_session):
        mock_session.add = MagicMock()
        mock_session.commit = AsyncMock()
        mock_session.refresh = AsyncMock()

        await service.create_rule(
            mock_session,
            name="Test Rule",
            severity_filter=["critical"],
            l1_contacts=["ops@example.com"],
        )
        mock_session.add.assert_called_once()
        mock_session.commit.assert_awaited_once()

    @pytest.mark.asyncio
    async def test_creates_rule_with_all_levels(self, service, mock_session):
        mock_session.add = MagicMock()
        mock_session.commit = AsyncMock()
        mock_session.refresh = AsyncMock()

        await service.create_rule(
            mock_session,
            name="Full Escalation",
            severity_filter=["critical", "high"],
            l1_contacts=["l1@example.com"],
            l2_contacts=["l2@example.com"],
            l3_contacts=["l3@example.com"],
            l4_contacts=["l4@example.com"],
            l1_delay=0,
            l2_delay=15,
            l3_delay=60,
            l4_delay=240,
            created_by="admin",
        )
        mock_session.commit.assert_awaited_once()


# =============================================================================
# get_rules
# =============================================================================
class TestGetRules:
    @pytest.mark.asyncio
    async def test_returns_active_rules(self, service, mock_session):
        rule = make_rule()
        scalars_m = MagicMock()
        scalars_m.all.return_value = [rule]
        exec_result = MagicMock()
        exec_result.scalars.return_value = scalars_m
        mock_session.execute = AsyncMock(return_value=exec_result)

        result = await service.get_rules(mock_session, active_only=True)
        assert len(result) == 1

    @pytest.mark.asyncio
    async def test_returns_all_rules(self, service, mock_session):
        rule1 = make_rule(1, "Active Rule")
        rule2 = make_rule(2, "Inactive Rule", is_active=False)
        scalars_m = MagicMock()
        scalars_m.all.return_value = [rule1, rule2]
        exec_result = MagicMock()
        exec_result.scalars.return_value = scalars_m
        mock_session.execute = AsyncMock(return_value=exec_result)

        result = await service.get_rules(mock_session, active_only=False)
        assert len(result) == 2


# =============================================================================
# get_rule
# =============================================================================
class TestGetRule:
    @pytest.mark.asyncio
    async def test_returns_rule_when_found(self, service, mock_session):
        rule = make_rule()
        # get_rule uses session.get(), not session.execute()
        mock_session.get = AsyncMock(return_value=rule)

        result = await service.get_rule(mock_session, 1)
        assert result is rule

    @pytest.mark.asyncio
    async def test_returns_none_when_not_found(self, service, mock_session):
        mock_session.get = AsyncMock(return_value=None)

        result = await service.get_rule(mock_session, 999)
        assert result is None


# =============================================================================
# delete_rule
# =============================================================================
class TestDeleteRule:
    @pytest.mark.asyncio
    async def test_deletes_existing_rule(self, service, mock_session):
        rule = make_rule()
        # delete_rule uses session.get(), then soft-deletes via session.add()
        mock_session.get = AsyncMock(return_value=rule)
        mock_session.add = MagicMock()
        mock_session.commit = AsyncMock()

        result = await service.delete_rule(mock_session, 1)
        assert result is True
        mock_session.add.assert_called_once_with(rule)
        mock_session.commit.assert_awaited_once()

    @pytest.mark.asyncio
    async def test_returns_false_when_not_found(self, service, mock_session):
        mock_session.get = AsyncMock(return_value=None)

        result = await service.delete_rule(mock_session, 999)
        assert result is False


# =============================================================================
# process_alert
# =============================================================================
class TestProcessAlert:
    @pytest.mark.asyncio
    async def test_processes_matching_alert(self, service, mock_session):
        rule = make_rule(severity_filter=["critical"])
        alert = make_alert(severity="critical")

        # get_rules uses session.execute returning .scalars().all()
        rules_scalars = MagicMock()
        rules_scalars.all.return_value = [rule]
        rules_result = MagicMock()
        rules_result.scalars.return_value = rules_scalars

        mock_session.execute = AsyncMock(return_value=rules_result)
        mock_session.add = MagicMock()
        mock_session.commit = AsyncMock()
        mock_session.refresh = AsyncMock()

        with patch.object(service, "_send_escalation_notification", AsyncMock()):
            result = await service.process_alert(mock_session, alert)
            assert result is not None

    @pytest.mark.asyncio
    async def test_no_match_for_low_severity(self, service, mock_session):
        rule = make_rule(severity_filter=["critical"])
        alert = make_alert(severity="info")

        rules_scalars = MagicMock()
        rules_scalars.all.return_value = [rule]
        rules_result = MagicMock()
        rules_result.scalars.return_value = rules_scalars

        mock_session.execute = AsyncMock(return_value=rules_result)

        result = await service.process_alert(mock_session, alert)
        assert result is None

    @pytest.mark.asyncio
    async def test_skips_resolved_alert(self, service, mock_session):
        """Resolved alert - get_rules returns empty list so no match."""
        alert = make_alert(is_resolved=True)

        rules_scalars = MagicMock()
        rules_scalars.all.return_value = []
        rules_result = MagicMock()
        rules_result.scalars.return_value = rules_scalars
        mock_session.execute = AsyncMock(return_value=rules_result)

        result = await service.process_alert(mock_session, alert)
        assert result is None


# =============================================================================
# resolve_escalation
# =============================================================================
class TestResolveEscalation:
    @pytest.mark.asyncio
    async def test_resolves_active_escalation(self, service, mock_session):
        esc = make_escalation()
        scalar_m = MagicMock()
        scalar_m.scalar_one_or_none.return_value = esc
        mock_session.execute = AsyncMock(return_value=scalar_m)
        mock_session.add = MagicMock()
        mock_session.commit = AsyncMock()

        # resolve_escalation(session, alert_id: int) - takes an int
        result = await service.resolve_escalation(mock_session, 1)
        assert result is True
        mock_session.commit.assert_awaited_once()

    @pytest.mark.asyncio
    async def test_returns_false_when_escalation_not_found(self, service, mock_session):
        scalar_m = MagicMock()
        scalar_m.scalar_one_or_none.return_value = None
        mock_session.execute = AsyncMock(return_value=scalar_m)

        result = await service.resolve_escalation(mock_session, 999)
        assert result is False
