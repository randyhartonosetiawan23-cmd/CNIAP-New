from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import pytest
from app.domains.automation.models.ztp_model import (
    ZtpProfile,
    ZtpProfileCreate,
    ZtpProfileUpdate,
    ZtpVendor,
)
from app.domains.automation.services.ztp_service import ZtpService, ZtpStatus

# Import models to register with SQLModel (Order matters: Subnet/Vlan -> Site -> Nas)
from app.domains.ipam.models.ipam_models import Subnet, Vlan  # noqa
from app.domains.radius.models import Nas  # noqa
from app.domains.topology.models.topology import Site  # noqa


@pytest.fixture
def ztp_service():
    return ZtpService()


@pytest.fixture
def mock_session():
    return AsyncMock()


@pytest.fixture
def mock_cache():
    with patch("app.domains.automation.services.ztp_service.cache") as mock:
        mock.get = AsyncMock()
        mock.set = AsyncMock()
        mock.delete = AsyncMock()
        yield mock


@pytest.mark.asyncio
async def test_create_profile(ztp_service, mock_session, mock_cache):
    """Test creating a ZTP profile."""
    profile_in = ZtpProfileCreate(
        name="Test Switch",
        mac_address="00:11:22:33:44:55",
        target_ip="192.168.1.10",
        vendor=ZtpVendor.MIKROTIK,
        template_id=123,  # Int
    )

    profile = await ztp_service.create(mock_session, profile_in)

    assert profile.mac_address == "001122334455"  # Normalized
    assert profile.name == "Test Switch"

    # Verify Redis sync
    mock_cache.set.assert_awaited_once()
    args, _ = mock_cache.set.await_args
    assert args[0] == "ztp:profile:001122334455"


@pytest.mark.asyncio
async def test_get_by_mac(ztp_service, mock_session):
    """Test fetching profile by MAC."""
    # mock_result should be MagicMock so scalars() returns MagicMock.
    mock_result = MagicMock()
    mock_profile = ZtpProfile(mac_address="aabbccddeeff", template_id=1)
    mock_result.scalars.return_value.first.return_value = mock_profile
    mock_session.execute.return_value = mock_result

    # Should normalize input
    result = await ztp_service.get_by_mac(mock_session, "AA:BB:CC:DD:EE:FF")

    assert result == mock_profile

    # Check query executed
    mock_session.execute.assert_called_once()

    # Optional: Check if statement contains MAC (hard with mocking due to object repr)
    # stmt = mock_session.execute.call_args[0][0]
    # assert "aabbccddeeff" in str(stmt.compile(compile_kwargs={"literal_binds": True}))


@pytest.mark.asyncio
async def test_update_profile(ztp_service, mock_session, mock_cache):
    """Test updating a profile."""
    profile_id = uuid4()
    existing_profile = ZtpProfile(
        id=profile_id,
        mac_address="oldmac",
        target_ip="1.2.3.4",
        template_id=1,
    )

    # Mock getting existing
    ztp_service.get_by_id = AsyncMock(return_value=existing_profile)

    update_in = ZtpProfileUpdate(mac_address="newmac", target_ip="5.6.7.8")

    result = await ztp_service.update(mock_session, profile_id, update_in)

    assert result.mac_address == "newmac"
    assert result.target_ip == "5.6.7.8"

    # Verify Redis delete old and set new
    mock_cache.delete.assert_awaited_once_with("ztp:profile:oldmac")
    mock_cache.set.assert_awaited_once()
    assert "ztp:profile:newmac" in mock_cache.set.await_args[0][0]


@pytest.mark.asyncio
async def test_delete_profile(ztp_service, mock_session, mock_cache):
    """Test deleting a profile."""
    profile_id = uuid4()
    existing_profile = ZtpProfile(id=profile_id, mac_address="deadbeef", template_id=1)

    ztp_service.get_by_id = AsyncMock(return_value=existing_profile)

    success = await ztp_service.delete(mock_session, profile_id)

    assert success is True
    mock_session.delete.assert_awaited_once_with(existing_profile)
    mock_cache.delete.assert_awaited_once_with("ztp:profile:deadbeef")


@pytest.mark.asyncio
async def test_update_status(ztp_service, mock_session):
    """Test updating ZTP status."""
    mock_profile = ZtpProfile(
        mac_address="abbccddee",
        provisioning_log="",
        template_id=1,
    )
    ztp_service.get_by_mac = AsyncMock(return_value=mock_profile)

    result = await ztp_service.update_status(
        mock_session,
        "abbccddee",
        ZtpStatus.PROVISIONING,
        log="Done",
    )

    assert result.status == ZtpStatus.PROVISIONING
    assert "Done" in result.provisioning_log
    mock_session.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_update_status_log_truncate(ztp_service, mock_session):
    """Test logging truncation."""
    mock_profile = ZtpProfile(
        mac_address="abc",
        provisioning_log="A" * 3990,
        template_id=1,
    )
    ztp_service.get_by_mac = AsyncMock(return_value=mock_profile)

    # Add long log
    new_log = "B" * 200  # Total > 4000

    result = await ztp_service.update_status(
        mock_session,
        "abc",
        ZtpStatus.FAILED,
        new_log,
    )

    assert len(result.provisioning_log) <= 4005  # 4000 + "..." roughly
    assert result.provisioning_log.endswith("...")
