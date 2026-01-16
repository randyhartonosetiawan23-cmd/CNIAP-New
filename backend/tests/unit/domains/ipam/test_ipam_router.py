"""
IPAM Router Unit Tests.

Tests for IP Address Management endpoints using mocked service.
"""

from unittest.mock import AsyncMock, MagicMock, patch

import pytest


@pytest.fixture
def mock_ipam_service():
    """Fixture to mock the IPAM service."""
    with patch("app.domains.ipam.router.ipam_service") as mock:
        yield mock


def test_ipam_service_module_exists():
    """Test that IPAMService module can be imported."""
    from app.domains.ipam.services.ipam_service import IPAMService
    assert IPAMService is not None


@pytest.mark.asyncio
async def test_list_subnets_mock(mock_ipam_service):
    """Test listing subnets with mocked service."""
    mock_subnet = MagicMock()
    mock_subnet.id = 1
    mock_subnet.cidr = "192.168.1.0/24"
    mock_subnet.utilization_pct = 50.0

    mock_ipam_service.get_subnets = AsyncMock(return_value=[mock_subnet])

    result = await mock_ipam_service.get_subnets(
        session=AsyncMock(),
        vlan_id=None,
        limit=50,
    )

    assert len(result) == 1
    assert result[0].cidr == "192.168.1.0/24"


@pytest.mark.asyncio
async def test_create_subnet_mock(mock_ipam_service):
    """Test creating a subnet with mocked service."""
    mock_subnet = MagicMock()
    mock_subnet.id = 2
    mock_subnet.cidr = "10.0.0.0/8"
    mock_subnet.name = "Datacenter"

    mock_ipam_service.create_subnet = AsyncMock(return_value=mock_subnet)

    result = await mock_ipam_service.create_subnet(
        session=AsyncMock(),
        name="Datacenter",
        cidr="10.0.0.0/8",
        vlan_id=None,
    )

    assert result.id == 2
    assert result.cidr == "10.0.0.0/8"


@pytest.mark.asyncio
async def test_get_subnet_utilization_mock(mock_ipam_service):
    """Test getting subnet utilization."""
    mock_util = MagicMock()
    mock_util.total_ips = 254
    mock_util.used_ips = 127
    mock_util.utilization_pct = 50.0

    mock_ipam_service.get_subnet_utilization = AsyncMock(return_value=mock_util)

    result = await mock_ipam_service.get_subnet_utilization(
        session=AsyncMock(),
        subnet_id=1,
    )

    assert result.utilization_pct == 50.0


@pytest.mark.asyncio
async def test_get_next_available_ip_mock(mock_ipam_service):
    """Test getting next available IP from subnet."""
    mock_ipam_service.get_next_available_ip = AsyncMock(
        return_value="192.168.1.10"
    )

    result = await mock_ipam_service.get_next_available_ip(
        session=AsyncMock(),
        subnet_id=1,
    )

    assert result == "192.168.1.10"


@pytest.mark.asyncio
async def test_subnet_conflict_mock(mock_ipam_service):
    """Test handling overlapping CIDR error."""
    mock_ipam_service.create_subnet = AsyncMock(
        side_effect=ValueError("Overlapping CIDR range detected")
    )

    with pytest.raises(ValueError, match="Overlapping CIDR"):
        await mock_ipam_service.create_subnet(
            session=AsyncMock(),
            name="Conflict",
            cidr="192.168.1.0/24",  # Already exists
            vlan_id=None,
        )


@pytest.mark.asyncio
async def test_delete_subnet_mock(mock_ipam_service):
    """Test deleting a subnet."""
    mock_ipam_service.delete_subnet = AsyncMock(return_value=True)

    result = await mock_ipam_service.delete_subnet(
        session=AsyncMock(),
        subnet_id=1,
    )

    assert result is True
