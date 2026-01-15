from unittest.mock import AsyncMock, patch

import pytest
from app.domains.ipam import router as ipam_router_module


@pytest.fixture
def mock_ipam_service():
    with patch("app.domains.ipam.router.ipam_service") as mock:
        yield mock


@pytest.mark.asyncio
async def test_list_subnets(mock_ipam_service):
    mock_ipam_service.get_subnets = AsyncMock(
        return_value=[{"id": 1, "cidr": "192.168.1.0/24", "utilization_pct": 50}]
    )

    result = await ipam_router_module.list_subnets(current_user=AsyncMock())

    assert len(result) == 1
    assert result[0]["cidr"] == "192.168.1.0/24"


@pytest.mark.asyncio
async def test_create_subnet(mock_ipam_service):
    mock_ipam_service.create_subnet = AsyncMock(
        return_value={"id": 2, "cidr": "10.0.0.0/8"}
    )

    request = AsyncMock()
    request.cidr = "10.0.0.0/8"
    request.name = "Datacenter"

    result = await ipam_router_module.create_subnet(
        request=request, current_user=AsyncMock()
    )

    assert result["id"] == 2


@pytest.mark.asyncio
async def test_allocate_ip(mock_ipam_service):
    mock_ipam_service.allocate_ip = AsyncMock(
        return_value={"ip": "192.168.1.10", "status": "allocated"}
    )

    result = await ipam_router_module.allocate_ip(subnet_id=1, current_user=AsyncMock())

    assert result["ip"] == "192.168.1.10"


@pytest.mark.asyncio
async def test_subnet_conflict(mock_ipam_service):
    mock_ipam_service.create_subnet = AsyncMock(
        side_effect=ValueError("Overlapping CIDR")
    )

    from fastapi import HTTPException

    with pytest.raises(HTTPException) as exc:
        await ipam_router_module.create_subnet(
            request=AsyncMock(), current_user=AsyncMock()
        )

    assert exc.value.status_code == 400
