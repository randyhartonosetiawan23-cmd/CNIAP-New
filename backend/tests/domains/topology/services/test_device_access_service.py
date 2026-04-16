from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock, MagicMock

import pytest
from app.domains.observability.models.audit_model import IPAccessControl
from app.domains.topology.models.device_access_model import MACAccessControl
from app.domains.topology.services.device_access_service import (
    DeviceAccessService,
    IPRuleCreate,
    MACRuleCreate,
)


@pytest.fixture
def device_access_service():
    return DeviceAccessService()


@pytest.fixture
def mock_session():
    return AsyncMock()


# =========================================================================
# IP RULES
# =========================================================================


@pytest.mark.asyncio
async def test_create_ip_rule_validation():
    # Valid IP
    rule = IPRuleCreate(ip_address="192.168.1.1", rule_type="whitelist")
    assert rule.ip_address == "192.168.1.1"

    # Valid CIDR
    rule_cidr = IPRuleCreate(ip_address="10.0.0.0/8", rule_type="blacklist")
    assert rule_cidr.ip_address == "10.0.0.0/8"

    # Invalid IP
    with pytest.raises(ValueError):
        IPRuleCreate(ip_address="999.999.999.999", rule_type="whitelist")


@pytest.mark.asyncio
async def test_create_ip_rule_service(device_access_service, mock_session):
    rule_in = IPRuleCreate(
        ip_address="1.2.3.4",
        rule_type="blacklist",
        description="Spam",
    )

    result = await device_access_service.create_ip_rule(
        mock_session,
        rule_in=rule_in,
        created_by="admin",
    )

    assert result.ip_address == "1.2.3.4"
    assert result.is_active is True
    mock_session.add.assert_called_once()
    mock_session.commit.assert_called_once()


@pytest.mark.asyncio
async def test_toggle_ip_rule(device_access_service, mock_session):
    # Arrange
    mock_rule = IPAccessControl(id=1, ip_address="1.2.3.4", is_active=True)

    mock_result = MagicMock()
    mock_result.scalars.return_value.first.return_value = mock_rule
    mock_session.execute.return_value = mock_result

    # Act
    updated = await device_access_service.toggle_ip_rule(
        mock_session,
        rule_id=1,
        is_active=False,
    )

    # Assert
    assert updated.is_active is False
    mock_session.commit.assert_called_once()


# =========================================================================
# MAC RULES
# =========================================================================


@pytest.mark.asyncio
async def test_create_mac_rule_normalization():
    # Colon separated
    r1 = MACRuleCreate(mac_address="AA:BB:CC:DD:EE:FF", rule_type="whitelist")
    assert r1.mac_address == "AA:BB:CC:DD:EE:FF"

    # Dash separated
    r2 = MACRuleCreate(mac_address="aa-bb-cc-dd-ee-ff", rule_type="whitelist")
    assert r2.mac_address == "AA:BB:CC:DD:EE:FF"

    # No separator
    r3 = MACRuleCreate(mac_address="aabbccddeeff", rule_type="whitelist")
    assert r3.mac_address == "AA:BB:CC:DD:EE:FF"

    # Invalid length
    with pytest.raises(ValueError):
        MACRuleCreate(mac_address="AABB", rule_type="whitelist")


@pytest.mark.asyncio
async def test_check_mac_allowed_not_blacklisted(device_access_service, mock_session):
    # Arrange: No blacklist rule found
    # Mock result hierarchy
    mock_result = MagicMock()
    mock_result.scalars.return_value.first.return_value = None

    # Configure execute to return the mock_result (when awaited)
    mock_session.execute.return_value = mock_result

    # Act
    allowed, reason = await device_access_service.check_mac_allowed(
        mock_session,
        "AA:BB:CC:DD:EE:FF",
    )

    # Assert
    assert allowed is True
    assert reason is None


@pytest.mark.asyncio
async def test_check_mac_allowed_is_blacklisted(device_access_service, mock_session):
    # Arrange: Blacklist rule found and not expired
    mock_rule = MACAccessControl(
        mac_address="AA:BB:CC:DD:EE:FF",
        rule_type="blacklist",
        is_active=True,
        reason="Stolen device",
        expires_at=None,
    )

    mock_result = MagicMock()
    mock_result.scalars.return_value.first.return_value = mock_rule
    mock_session.execute.return_value = mock_result

    # Act
    allowed, reason = await device_access_service.check_mac_allowed(
        mock_session,
        "aa:bb:cc:dd:ee:ff",
    )

    # Assert
    assert allowed is False
    assert reason == "Stolen device"


@pytest.mark.asyncio
async def test_check_mac_allowed_expired_blacklist(device_access_service, mock_session):
    # Arrange: Blacklist rule found BUT expired
    expired_time = datetime.now(UTC) - timedelta(days=1)
    mock_rule = MACAccessControl(
        mac_address="AA:BB:CC:DD:EE:FF",
        rule_type="blacklist",
        is_active=True,
        expires_at=expired_time,
    )

    mock_result = MagicMock()
    mock_result.scalars.return_value.first.return_value = mock_rule
    mock_session.execute.return_value = mock_result

    # Act
    # This should trigger auto-deactivation
    allowed, _reason = await device_access_service.check_mac_allowed(
        mock_session,
        "AA:BB:CC:DD:EE:FF",
    )

    # Assert
    assert allowed is True  # Should be allowed now
    assert mock_rule.is_active is False
    mock_session.commit.assert_called_once()
