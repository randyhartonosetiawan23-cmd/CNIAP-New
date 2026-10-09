# ============================================================
# CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Cover device registry projection and atomic RADIUS cleanup.
# REASON      : The Session registry needs a tested list/update service contract;
#               device removal must not commit before dependent authorization rows.
# IMPACT      : Hotspot service tests only; no schema or deployment changes.
# REF         : RADIUS-SESSION-DEVICE-CONTRACT-2026-09-19
# ============================================================

from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.hotspot.models import AuthEventType, OAuthProvider
from app.domains.hotspot.services.hotspot_service import (
    AccessDevice,
    DeviceStatus,
    HotspotService,
    UserOAuthIdentity,
    normalize_mac,
)


@pytest.fixture
def service():
    return HotspotService()


@pytest.fixture
def mock_session():
    session = AsyncMock()
    session.commit = AsyncMock()
    session.refresh = AsyncMock()
    session.execute = AsyncMock()
    session.get = AsyncMock()
    return session


def test_normalize_mac():
    assert normalize_mac("00-11-22-33-44-55") == "00:11:22:33:44:55"
    assert normalize_mac("0011.2233.4455") == "00:11:22:33:44:55"
    assert normalize_mac("aabbccddeeff") == "AA:BB:CC:DD:EE:FF"

    with pytest.raises(ValueError):
        normalize_mac("invalid")


@pytest.mark.asyncio
async def test_get_identity_by_provider(service, mock_session):
    mock_result = MagicMock()
    mock_result.scalar_one_or_none.return_value = "identity"
    mock_session.execute.return_value = mock_result

    res = await service.get_identity_by_provider(
        mock_session,
        OAuthProvider.GOOGLE,
        "123",
    )
    assert res == "identity"
    mock_session.execute.assert_awaited()


@pytest.mark.asyncio
async def test_create_identity(service, mock_session):
    provider = OAuthProvider.GOOGLE
    res = await service.create_identity(
        mock_session,
        provider=provider,
        provider_user_id="123",
        email="test@example.com",
    )

    assert res.email == "test@example.com"
    assert res.username.startswith("oauth_google_123")
    mock_session.add.assert_called()
    mock_session.commit.assert_awaited()


@pytest.mark.asyncio
async def test_update_login_info(service, mock_session):
    identity = UserOAuthIdentity(id=1, username="u", email="e")
    mock_session.get.return_value = identity

    res = await service.update_login_info(
        mock_session,
        1,
        login_ip="1.2.3.4",
        access_token="abc",
    )

    assert res.last_login_ip == "1.2.3.4"
    assert res.access_token_hash is not None
    mock_session.commit.assert_awaited()


@pytest.mark.asyncio
async def test_register_device_success(service, mock_session):
    # Mock limit check: count = 0
    mock_count_result = MagicMock()
    mock_count_result.scalar.return_value = 0

    # Mock lookup: None (new device)
    mock_lookup_result = MagicMock()
    mock_lookup_result.scalar_one_or_none.return_value = None

    # Model both directory reads and the actual RADIUS check/group sync reads.
    radius_check = MagicMock(scalar_one_or_none=lambda: None)
    radius_group = MagicMock(scalar_one_or_none=lambda: None)
    mock_session.execute.side_effect = [mock_count_result, mock_lookup_result, radius_check, radius_group]
    mock_session.get.return_value = UserOAuthIdentity(id=1, username="student", email="student@example.com")

    device = await service.register_device(
        mock_session,
        oauth_identity_id=1,
        mac_address="00-11-22-33-44-55",
    )

    assert device.mac_address == "00:11:22:33:44:55"
    assert device.oauth_identity_id == 1
    mock_session.add.assert_called()
    mock_session.commit.assert_awaited()

    radius_rows = [call.args[0] for call in mock_session.add.call_args_list]
    assert any(type(row).__name__ == "RadCheck" and row.username == device.mac_address for row in radius_rows)
    assert any(type(row).__name__ == "RadUserGroup" and row.username == device.mac_address for row in radius_rows)


@pytest.mark.asyncio
async def test_register_device_limit_reached(service, mock_session):
    mock_res = MagicMock()
    mock_res.scalar.return_value = 3
    mock_session.execute.return_value = mock_res

    with pytest.raises(ValueError) as exc:
        await service.register_device(
            mock_session,
            oauth_identity_id=1,
            mac_address="00:00:00:00:00:00",
        )
    assert "Device limit reached" in str(exc.value)


@pytest.mark.asyncio
async def test_register_device_existing_same_user(service, mock_session):
    mock_session.execute.return_value.scalar.return_value = 0  # Count ok

    existing = AccessDevice(
        id=1,
        oauth_identity_id=1,
        mac_address="AA:BB:CC:DD:EE:FF",
        status=DeviceStatus.BLOCKED,
    )
    mock_lookup_res = MagicMock()
    mock_lookup_res.scalar_one_or_none.return_value = existing

    radius_check = MagicMock(scalar_one_or_none=lambda: None)
    radius_group = MagicMock(scalar_one_or_none=lambda: None)
    mock_session.execute.side_effect = [MagicMock(scalar=lambda: 0), mock_lookup_res, radius_check, radius_group]
    mock_session.get.return_value = UserOAuthIdentity(id=1, username="student", email="student@example.com")

    device = await service.register_device(
        mock_session,
        oauth_identity_id=1,
        mac_address="aabbccddeeff",
    )

    assert device.id == 1
    assert device.status == DeviceStatus.ACTIVE  # Reactivated
    mock_session.commit.assert_awaited()


@pytest.mark.asyncio
async def test_register_device_existing_other_user(service, mock_session):
    existing = AccessDevice(
        id=1,
        oauth_identity_id=999,
        mac_address="AA:BB:CC:DD:EE:FF",
    )
    mock_lookup_res = MagicMock()
    mock_lookup_res.scalar_one_or_none.return_value = existing

    mock_session.execute.side_effect = [MagicMock(scalar=lambda: 0), mock_lookup_res]

    with pytest.raises(ValueError) as exc:
        await service.register_device(
            mock_session,
            oauth_identity_id=1,
            mac_address="aabbccddeeff",
        )
    assert "registered to another user" in str(exc.value)


@pytest.mark.asyncio
async def test_remove_device(service, mock_session):
    device = AccessDevice(id=1, oauth_identity_id=1, status=DeviceStatus.ACTIVE)
    mock_session.get.return_value = device

    res = await service.remove_device(mock_session, 1, oauth_identity_id=1)
    assert res is True
    assert device.status == DeviceStatus.BLOCKED
    assert mock_session.commit.await_count == 1


@pytest.mark.asyncio
async def test_list_devices_returns_enriched_page(service, mock_session):
    device = AccessDevice(
        id=1,
        oauth_identity_id=9,
        mac_address="AA:BB:CC:DD:EE:FF",
        status=DeviceStatus.ACTIVE,
    )
    identity = UserOAuthIdentity(id=9, username="student@example.com")
    count_result = MagicMock()
    count_result.scalar.return_value = 1
    page_result = MagicMock()
    page_result.all.return_value = [(device, identity, None)]
    mock_session.execute.side_effect = [count_result, page_result]

    intelligence = {
        "hostname": "student-phone",
        "vendor": "Example Vendor",
        "os": {"family": "Android", "flavor": None},
        "device_type": "phone",
        "is_randomized": False,
        "icon": "smartphone",
    }
    with patch(
        "app.domains.radius.services.device_intelligence_service.device_intelligence_service.classify_device",
        new=AsyncMock(return_value=intelligence),
    ):
        result = await service.list_devices(
            mock_session,
            query="student",
            limit=25,
            offset=50,
        )

    assert result["total"] == 1
    assert result["items"][0]["identity_username"] == "student@example.com"
    assert result["items"][0]["is_blocked"] is False
    assert result["items"][0]["vendor"] == "Example Vendor"


@pytest.mark.asyncio
async def test_remove_device_not_owner(service, mock_session):
    device = AccessDevice(id=1, oauth_identity_id=2)
    mock_session.get.return_value = device

    with pytest.raises(ValueError):
        await service.remove_device(mock_session, 1, oauth_identity_id=1)


@pytest.mark.asyncio
async def test_log_auth_event(service, mock_session):
    await service.log_auth_event(
        mock_session,
        username="user",
        event_type=AuthEventType.LOGIN_SUCCESS,
        mac_address="00-00-00-00-00-00",
    )
    mock_session.add.assert_called()
    mock_session.commit.assert_awaited()


@pytest.mark.asyncio
async def test_delete_user_data(service, mock_session):
    identity = UserOAuthIdentity(id=1, username="u")
    mock_session.get.return_value = identity

    # Mock devices
    mock_devices_res = MagicMock()
    mock_devices_res.scalars.return_value.all.return_value = [AccessDevice(id=1)]

    # Mock events
    mock_event = MagicMock()
    mock_event.anonymize = MagicMock()
    mock_events_res = MagicMock()
    mock_events_res.scalars.return_value.all.return_value = [mock_event]

    mock_session.execute.side_effect = [mock_devices_res, mock_events_res]

    res = await service.delete_user_data(mock_session, 1)

    assert res["identity_deleted"] == 1
    assert res["devices_deleted"] == 1
    assert res["events_anonymized"] == 1
    mock_session.delete.assert_called()  # Check delete calls
    mock_event.anonymize.assert_called()
