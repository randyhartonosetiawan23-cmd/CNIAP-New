# [DATE: 2026-09-02] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Isolate CoA router tests from the durable audit database while
#           verifying the public idempotency-header contract.
# REASON  : Audit-first dispatch now persists outside the request dependency;
#           router tests must not mutate shared runtime data.
# IMPACT  : FastAPI CoA router tests only; production behavior is unchanged.
# REF     : COA-API-IDEMPOTENCY-PUBLISH-FAILURE

from unittest.mock import AsyncMock, MagicMock

import pytest
from app.api.deps import get_current_user, get_session
from app.api.v1.endpoints import coa_api
from app.api.v1.endpoints.coa_api import DisconnectRequest, _DispatchReference
from app.domains.identity.models.user_model import AdminRole, AdminUser
from app.domains.radius.models.radius_models import Nas, RadAcct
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
        is_superuser=True,
    )


# Mock Session
async def get_mock_session():
    mock_session = AsyncMock()
    # Mock execute for _resolve_nas_context
    mock_session.execute = AsyncMock()
    yield mock_session


@pytest.fixture
def mock_nas_service(monkeypatch):
    """Mock the nas_service."""
    mock = MagicMock()
    # Return a dummy NAS object with a secret
    mock_nas = MagicMock(spec=Nas)
    mock_nas.secret = "testing123"
    mock.get_by_nasname = AsyncMock(return_value=mock_nas)

    monkeypatch.setattr("app.api.v1.endpoints.coa_api.nas_service", mock)
    return mock


@pytest.fixture
def mock_messaging(monkeypatch):
    """Mock send_to_go_engine and wait_for_result."""
    mock_send = AsyncMock()
    mock_wait = AsyncMock(return_value={"success": True, "latency_ms": 10})
    mock_audit = AsyncMock(
        return_value=_DispatchReference(task_id="router-test-task"),
    )
    mock_preflight = AsyncMock(return_value=None)

    monkeypatch.setattr("app.api.v1.endpoints.coa_api.send_to_go_engine", mock_send)
    monkeypatch.setattr("app.api.v1.endpoints.coa_api.wait_for_result", mock_wait)
    monkeypatch.setattr("app.api.v1.endpoints.coa_api._audit_dispatch", mock_audit)
    monkeypatch.setattr(
        "app.api.v1.endpoints.coa_api._preflight_replay",
        mock_preflight,
    )

    return mock_send, mock_wait, mock_audit, mock_preflight


@pytest.fixture
async def client_superuser(mock_nas_service, mock_messaging):
    """Client authenticated as superuser."""
    app.dependency_overrides[get_session] = get_mock_session
    app.dependency_overrides[get_current_user] = get_mock_superuser

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        yield client

    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_change_bandwidth_success(
    client_superuser,
    mock_nas_service,
    mock_messaging,
):
    """Test successful bandwidth change."""
    _send, _wait, audit, _preflight = mock_messaging

    payload = {
        "username": "user1",
        "nas_ip": "10.0.0.1",
        "max_down_kbps": 10000,
        "max_up_kbps": 5000,
    }

    response = await client_superuser.post(
        "/api/v1/radius/coa/bandwidth",
        json=payload,
        headers={"Idempotency-Key": "router-retry-001"},
    )

    assert response.status_code == status.HTTP_200_OK, response.text
    data = response.json()
    # Handle envelope
    inner_data = data["data"] if "data" in data else data
    assert inner_data["success"] is True
    _send.assert_not_called()
    audit.assert_awaited_once()
    assert audit.await_args is not None
    assert audit.await_args.kwargs["idempotency_key"] == "router-retry-001"
    _wait.assert_called_once()


@pytest.mark.asyncio
async def test_change_vlan_success(client_superuser, mock_nas_service, mock_messaging):
    """Test successful VLAN change."""
    # We mock _resolve_nas_context implicitly via nas_service default setup
    # If nas_ip is provided, it skips session lookup, just checks nas_service

    payload = {
        "username": "user1",
        "nas_ip": "10.0.0.1",
        "vlan_id": 100,
    }

    response = await client_superuser.post("/api/v1/radius/coa/vlan", json=payload)
    assert response.status_code == status.HTTP_200_OK, response.text
    data = response.json()
    assert (data["data"] if "data" in data else data)["success"] is True


@pytest.mark.asyncio
async def test_disconnect_user_success(client_superuser, mock_messaging, monkeypatch):
    """Test disconnect user (PoD)."""
    _send, wait, audit, preflight = mock_messaging
    mock_session_obj = MagicMock(spec=RadAcct)
    mock_session_obj.acctsessionid = "session123"
    mock_session_obj.radacctid = 999
    mock_session_obj.framedipaddress = "192.0.2.50"
    mock_session_obj.callingstationid = "AA-BB-CC-50-50-50"
    mock_session_obj.nasipaddress = "10.0.0.1"
    mock_result = MagicMock()
    mock_result.scalars.return_value.first.return_value = mock_session_obj
    session = MagicMock()
    session.execute = AsyncMock(return_value=mock_result)

    result = await coa_api.disconnect_user(
        DisconnectRequest(username="user1", nas_ip="10.0.0.1"),
        session,
        "router-disconnect-key",
    )

    assert result["success"] is True
    assert "user1" in result["message"]
    preflight.assert_awaited_once()
    audit.assert_awaited_once()
    wait.assert_awaited_once()


@pytest.mark.asyncio
async def test_coa_timeout(client_superuser, mock_messaging, monkeypatch):
    """Test COA timeout handling."""
    _send, _wait, _audit, _preflight = mock_messaging
    _wait.return_value = None  # Timeout returns None or empty dict
    durable_audit = AsyncMock(return_value=None)
    monkeypatch.setattr(coa_api, "_load_audit_by_request_id", durable_audit)

    payload = {
        "username": "user1",
        "nas_ip": "10.0.0.1",
        "max_down_kbps": 1000,
        "max_up_kbps": 1000,
    }

    response = await client_superuser.post("/api/v1/radius/coa/bandwidth", json=payload)

    assert response.status_code == status.HTTP_502_BAD_GATEWAY, response.text
    # Check both detail and message to be safe, or just message if that's the standard
    body = response.json()
    error_msg = body.get("detail") or body.get("message") or ""
    assert "rejected" in error_msg or "Timeout" in error_msg
    assert durable_audit.await_count == 3


@pytest.mark.asyncio
async def test_nas_not_found(client_superuser, mock_nas_service):
    """Test COA when NAS not found."""
    mock_nas_service.get_by_nasname.return_value = None

    payload = {
        "username": "user1",
        "nas_ip": "10.0.0.1",
        "max_down_kbps": 1000,
        "max_up_kbps": 1000,
    }

    response = await client_superuser.post("/api/v1/radius/coa/bandwidth", json=payload)

    assert response.status_code == status.HTTP_404_NOT_FOUND, response.text
    body = response.json()
    error_msg = body.get("detail") or body.get("message") or ""
    assert "not found" in error_msg


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("username", "u" * 65),
        ("nas_ip", "n" * 46),
    ],
)
async def test_coa_rejects_values_longer_than_audit_columns(
    client_superuser,
    mock_messaging,
    field,
    value,
):
    """Reject values that cannot be persisted before attempting dispatch."""
    payload = {
        "username": "valid-user",
        "nas_ip": "10.0.0.1",
        "max_down_kbps": 1000,
        "max_up_kbps": 1000,
    }
    payload[field] = value

    response = await client_superuser.post(
        "/api/v1/radius/coa/bandwidth",
        json=payload,
    )

    assert response.status_code == status.HTTP_422_UNPROCESSABLE_ENTITY
    _send, _wait, audit, _preflight = mock_messaging
    audit.assert_not_awaited()
