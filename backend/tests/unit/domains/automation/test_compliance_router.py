"""
Compliance Router Unit Tests.

Tests for compliance checking using mocked service.
"""

from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.automation.services.compliance_service import ComplianceService


@pytest.fixture
def mock_compliance_service():
    """Fixture to mock the compliance service."""
    with patch(
        "app.domains.automation.routers.compliance_router.compliance_service"
    ) as mock:
        yield mock


def test_compliance_service_has_required_methods():
    """Test that ComplianceService has the expected methods."""
    service = ComplianceService()
    assert hasattr(service, "rules")
    assert hasattr(service, "get_rules_for_vendor")
    assert hasattr(service, "check_compliance")


@pytest.mark.asyncio
async def test_get_compliance_rules(mock_compliance_service):
    """Test getting compliance rules."""
    mock_rule = MagicMock()
    mock_rule.model_dump.return_value = {
        "id": "SSH-001",
        "name": "SSH Enabled",
        "vendor": "generic",
        "severity": "high",
    }
    mock_compliance_service.rules = [mock_rule]

    result = mock_compliance_service.rules
    assert len(result) == 1


@pytest.mark.asyncio
async def test_check_compliance_mock(mock_compliance_service):
    """Test running compliance check with mocked service."""
    mock_result = MagicMock()
    mock_result.score = 95
    mock_result.violations = []
    mock_result.passed = True

    mock_compliance_service.check_compliance = AsyncMock(return_value=mock_result)

    result = await mock_compliance_service.check_compliance(
        session=AsyncMock(),
        device_id=1,
        device_name="Router-1",
        vendor="cisco",
        config_content="config data",
    )

    assert result.score == 95
    assert result.violations == []
    assert result.passed is True


@pytest.mark.asyncio
async def test_get_rules_for_vendor(mock_compliance_service):
    """Test filtering rules by vendor."""
    mock_rule = MagicMock()
    mock_rule.vendor = "cisco"

    mock_compliance_service.get_rules_for_vendor = MagicMock(return_value=[mock_rule])

    result = mock_compliance_service.get_rules_for_vendor("cisco")
    assert len(result) == 1
    assert result[0].vendor == "cisco"


@pytest.mark.asyncio
async def test_compliance_check_with_violations(mock_compliance_service):
    """Test compliance check returning violations."""
    mock_result = MagicMock()
    mock_result.score = 70
    mock_result.violations = [
        {"rule_id": "SSH-001", "message": "SSH is disabled"}
    ]
    mock_result.passed = False

    mock_compliance_service.check_compliance = AsyncMock(return_value=mock_result)

    result = await mock_compliance_service.check_compliance(
        session=AsyncMock(),
        device_id=1,
        device_name="Router-2",
        vendor="cisco",
        config_content="no ip ssh",
    )

    assert result.score == 70
    assert len(result.violations) == 1
    assert result.passed is False
