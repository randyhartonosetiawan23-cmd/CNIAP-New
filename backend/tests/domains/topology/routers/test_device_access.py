from datetime import datetime
from unittest.mock import AsyncMock, MagicMock

import pytest
from app.api.deps import get_current_user, get_session
from app.domains.identity.models.role_model import Role
from app.domains.identity.models.user_model import AdminRole, AdminUser
from app.domains.topology.services.device_access_service import (
    BlacklistStats,
    IPRuleRead,
    MACRuleRead,
)
from app.main import app
from fastapi import status
from httpx import ASGITransport, AsyncClient


# Mock User
def get_mock_superuser():
    mock_role = MagicMock(spec=Role)
    mock_role.permissions = ["*"]
    mock_role._sa_instance_state = MagicMock()

    user = AdminUser(
        id=1,
        username="admin",
        email="admin@test.com",
        admin_role=AdminRole.SUPER_ADMIN,
        is_active=True,
        is_superuser=True,
        role_obj=mock_role,
    )
    return user


async def get_mock_session():
    mock_session = AsyncMock()
    yield mock_session


@pytest.fixture
def mock_device_service(monkeypatch):
    from app.domains.topology.services.device_access_service import (
        device_access_service,
    )

    # Mock IP Rule
    ip_rule = IPRuleRead(
        id=1,
        ip_address="192.168.1.100",
        rule_type="blacklist",
        description="Test IP",
        applies_to_role=None,
        is_active=True,
        created_at=datetime.now(),
        created_by="admin",
    )

    # Mock MAC Rule
    mac_rule = MACRuleRead(
        id=1,
        mac_address="AA:BB:CC:DD:EE:FF",
        vendor="TestVendor",
        device_type="Unknown",
        rule_type="whitelist",
        reason="Test",
        username="user",
        description="Test MAC",
        is_active=True,
        expires_at=None,
        created_at=datetime.now(),
        created_by="admin",
    )

    stats = BlacklistStats(
        total_ip_rules=1,
        active_ip_blacklist=1,
        active_ip_whitelist=0,
        total_mac_rules=1,
        active_mac_blacklist=0,
        active_mac_whitelist=1,
    )

    # Patch Access Service
    monkeypatch.setattr(
        device_access_service,
        "get_stats",
        AsyncMock(return_value=stats),
    )
    monkeypatch.setattr(
        device_access_service,
        "list_ip_rules",
        AsyncMock(return_value=[ip_rule]),
    )
    monkeypatch.setattr(
        device_access_service,
        "create_ip_rule",
        AsyncMock(return_value=ip_rule),
    )
    monkeypatch.setattr(
        device_access_service,
        "delete_ip_rule",
        AsyncMock(return_value=True),
    )
    monkeypatch.setattr(
        device_access_service,
        "toggle_ip_rule",
        AsyncMock(return_value=ip_rule),
    )

    monkeypatch.setattr(
        device_access_service,
        "list_mac_rules",
        AsyncMock(return_value=[mac_rule]),
    )
    monkeypatch.setattr(
        device_access_service,
        "create_mac_rule",
        AsyncMock(return_value=mac_rule),
    )
    monkeypatch.setattr(
        device_access_service,
        "delete_mac_rule",
        AsyncMock(return_value=True),
    )
    monkeypatch.setattr(
        device_access_service,
        "check_mac_allowed",
        AsyncMock(return_value=(True, None)),
    )

    return device_access_service


@pytest.fixture
async def client_device_access(mock_device_service):
    app.dependency_overrides[get_session] = get_mock_session
    app.dependency_overrides[get_current_user] = get_mock_superuser

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        yield client

    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_get_stats(client_device_access):
    response = await client_device_access.get("/api/v1/device-access/stats")
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["total_ip_rules"] == 1


@pytest.mark.asyncio
async def test_list_ip_rules(client_device_access):
    response = await client_device_access.get("/api/v1/device-access/ip")
    assert response.status_code == status.HTTP_200_OK
    assert len(response.json()) == 1


@pytest.mark.asyncio
async def test_create_ip_rule(client_device_access):
    response = await client_device_access.post(
        "/api/v1/device-access/ip",
        json={
            "ip_address": "192.168.1.100",
            "rule_type": "blacklist",
            "description": "Block bad IP",
        },
    )
    assert response.status_code == status.HTTP_201_CREATED
    assert response.json()["id"] == 1


@pytest.mark.asyncio
async def test_delete_ip_rule(client_device_access):
    response = await client_device_access.delete("/api/v1/device-access/ip/1")
    assert response.status_code == status.HTTP_200_OK


@pytest.mark.asyncio
async def test_toggle_ip_rule(client_device_access):
    response = await client_device_access.patch(
        "/api/v1/device-access/ip/1/toggle?is_active=false",
    )
    assert response.status_code == status.HTTP_200_OK


@pytest.mark.asyncio
async def test_toggle_ip_rule_not_found(client_device_access, mock_device_service):
    mock_device_service.toggle_ip_rule.return_value = None
    response = await client_device_access.patch(
        "/api/v1/device-access/ip/999/toggle?is_active=false",
    )
    assert response.status_code == status.HTTP_404_NOT_FOUND


@pytest.mark.asyncio
async def test_delete_ip_rule_not_found(client_device_access, mock_device_service):
    mock_device_service.delete_ip_rule.return_value = False
    response = await client_device_access.delete("/api/v1/device-access/ip/999")
    assert response.status_code == status.HTTP_404_NOT_FOUND


@pytest.mark.asyncio
async def test_list_mac_rules(client_device_access):
    response = await client_device_access.get("/api/v1/device-access/mac")
    assert response.status_code == status.HTTP_200_OK
    assert len(response.json()) == 1


@pytest.mark.asyncio
async def test_create_mac_rule(client_device_access):
    response = await client_device_access.post(
        "/api/v1/device-access/mac",
        json={
            "mac_address": "AA:BB:CC:DD:EE:FF",
            "rule_type": "whitelist",
            "reason": "CEO Device",
        },
    )
    assert response.status_code == status.HTTP_201_CREATED
    assert response.json()["mac_address"] == "AA:BB:CC:DD:EE:FF"


@pytest.mark.asyncio
async def test_check_mac_access(client_device_access):
    response = await client_device_access.get(
        "/api/v1/device-access/mac/check/AA:BB:CC:DD:EE:FF",
    )
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["allowed"] is True


@pytest.mark.asyncio
async def test_delete_mac_rule_not_found(client_device_access, mock_device_service):
    mock_device_service.delete_mac_rule.return_value = False
    response = await client_device_access.delete("/api/v1/device-access/mac/999")
    assert response.status_code == status.HTTP_404_NOT_FOUND
