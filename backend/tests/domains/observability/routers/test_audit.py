from unittest.mock import AsyncMock, MagicMock

import pytest
from app.api.deps import get_current_user, get_session
from app.domains.identity.models.user_model import AdminRole, AdminUser
from app.main import app
from fastapi import status
from httpx import ASGITransport, AsyncClient


# Mock User
def get_mock_superuser():
    return AdminUser(
        id=1,
        username="test_super",
        email="super@test.com",
        hashed_password="hash",
        admin_role=AdminRole.SUPER_ADMIN,
        is_active=True,
    )


def get_mock_admin_user():
    return AdminUser(
        id=2,
        username="test_admin",
        email="admin@test.com",
        hashed_password="hash",
        admin_role=AdminRole.NET_OPS,
        is_active=True,
    )


# Mock Session
async def get_mock_session():
    mock_session = AsyncMock()
    yield mock_session


@pytest.fixture
def mock_audit_service(monkeypatch):
    """Mock the audit_service methods."""
    mock = MagicMock()
    mock.get_recent_logs = AsyncMock(return_value=[])
    mock.get_logs_count = AsyncMock(return_value=0)
    mock.get_ip_rules = AsyncMock(return_value=[])
    mock.add_ip_rule = AsyncMock(
        return_value={"id": 1, "ip_address": "192.168.1.1", "type": "whitelist"},
    )
    mock.remove_ip_rule = AsyncMock(return_value=True)
    mock.is_rate_limited = AsyncMock(return_value=(False, None))

    monkeypatch.setattr("app.api.v1.endpoints.audit.audit_service", mock)
    return mock


@pytest.fixture
async def client_superuser():
    """Client authenticated as superuser."""
    app.dependency_overrides[get_session] = get_mock_session
    app.dependency_overrides[get_current_user] = get_mock_superuser

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        yield client

    app.dependency_overrides.clear()


@pytest.fixture
async def client_admin():
    """Client authenticated as regular admin."""
    app.dependency_overrides[get_session] = get_mock_session
    app.dependency_overrides[get_current_user] = get_mock_admin_user

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        yield client

    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_get_audit_logs_superuser(client_superuser, mock_audit_service):
    """Test get audit logs with superuser."""
    from datetime import UTC, datetime

    log_item = {
        "id": 1,
        "action": "login",
        "message": "User logged in",
        "timestamp": datetime(2026, 1, 1, tzinfo=UTC),
        "severity": "info",
        "actor_username": None,
        "actor_ip": None,
        "resource_type": None,
        "resource_id": None,
        "details": {},
    }
    mock_audit_service.get_recent_logs.return_value = [log_item]
    mock_audit_service.get_logs_count.return_value = 1

    response = await client_superuser.get("/api/v1/audit/logs")

    assert response.status_code == status.HTTP_200_OK, response.text
    # [2026-08-21] Envelope: {status, data:{items,total,...}} — unwrap first.
    data = response.json()["data"]
    assert "items" in data
    assert len(data["items"]) == 1
    assert data["total"] == 1


@pytest.mark.asyncio
async def test_get_audit_logs_forbidden(client_admin):
    """Test get audit logs forbids non-superuser."""
    response = await client_admin.get("/api/v1/audit/logs")
    assert response.status_code == status.HTTP_403_FORBIDDEN, response.text


@pytest.mark.asyncio
async def test_get_logs_count(client_superuser, mock_audit_service):
    """Test get logs count."""
    mock_audit_service.get_logs_count.return_value = 100

    response = await client_superuser.get("/api/v1/audit/logs/count")

    assert response.status_code == status.HTTP_200_OK, response.text
    # Envelope unwrap (NAS-TEST-ENVELOPE-2026-08-21)
    assert response.json()["data"]["count"] == 100


@pytest.mark.asyncio
async def test_get_ip_rules(client_superuser, mock_audit_service):
    """Test get IP rules."""
    mock_audit_service.get_ip_rules.return_value = [
        {"ip": "10.0.0.1", "type": "whitelist"},
    ]

    response = await client_superuser.get("/api/v1/audit/ip-rules")

    assert response.status_code == status.HTTP_200_OK, response.text
    # Envelope unwrap: endpoint dict {status, data:[rules]}
    assert len(response.json()["data"]["data"]) == 1


@pytest.mark.asyncio
async def test_create_ip_rule_success(client_superuser, mock_audit_service):
    """Test create IP rule success."""
    payload = {
        "ip_address": "10.0.0.1",
        "rule_type": "whitelist",
        "description": "Test IP",
    }
    mock_audit_service.add_ip_rule.return_value = {"id": 1, **payload}

    response = await client_superuser.post("/api/v1/audit/ip-rules", params=payload)

    assert response.status_code == status.HTTP_201_CREATED, response.text
    # Envelope unwrap: created rule lives at data.data
    assert response.json()["data"]["data"]["ip_address"] == "10.0.0.1"

    # Verify service call
    mock_audit_service.add_ip_rule.assert_called_once()
    call_kwargs = mock_audit_service.add_ip_rule.call_args[1]
    assert call_kwargs["ip_address"] == "10.0.0.1"


@pytest.mark.asyncio
async def test_create_ip_rule_invalid(client_superuser, mock_audit_service):
    """Test create IP rule with invalid data handling."""
    mock_audit_service.add_ip_rule.side_effect = ValueError("Invalid IP")

    payload = {"ip_address": "invalid", "rule_type": "whitelist"}
    response = await client_superuser.post("/api/v1/audit/ip-rules", params=payload)

    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert "Invalid IP" in response.text


@pytest.mark.asyncio
async def test_delete_ip_rule_success(client_superuser, mock_audit_service):
    """Test delete IP rule success."""
    mock_audit_service.remove_ip_rule.return_value = True

    response = await client_superuser.delete("/api/v1/audit/ip-rules/1")

    assert response.status_code == status.HTTP_200_OK, response.text
    assert response.json()["status"] == "success"


@pytest.mark.asyncio
async def test_delete_ip_rule_not_found(client_superuser, mock_audit_service):
    """Test delete IP rule not found."""
    mock_audit_service.remove_ip_rule.return_value = False

    response = await client_superuser.delete("/api/v1/audit/ip-rules/999")

    assert response.status_code == status.HTTP_404_NOT_FOUND, response.text


@pytest.mark.asyncio
async def test_check_rate_limit(client_superuser, mock_audit_service):
    """Test check rate limit."""
    mock_audit_service.is_rate_limited.return_value = (True, "Too many requests")

    response = await client_superuser.get(
        "/api/v1/audit/rate-limit/check",
        params={"ip_address": "1.2.3.4"},
    )

    assert response.status_code == status.HTTP_200_OK, response.text
    data = response.json()["data"]
    assert data["is_rate_limited"] is True
    assert data["reason"] == "Too many requests"
