from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.api.v1.endpoints.coa_api import (
    CoABandwidthRequest,
    CoAVlanRequest,
    DisconnectRequest,
    change_bandwidth_live,
    change_vlan_live,
    disconnect_user,
)


# Mock dependencies
@pytest.fixture
def mock_session():
    mock = AsyncMock()
    # Mock execute result for active session lookup
    mock_result = MagicMock()
    mock_result.scalars().first.return_value = None  # Default no session found
    mock.execute.return_value = mock_result
    return mock


@pytest.fixture
def mock_messaging():
    with (
        patch("app.api.v1.endpoints.coa_api.send_to_go_engine") as mock_send,
        patch("app.api.v1.endpoints.coa_api.wait_for_result") as mock_wait,
    ):
        mock_send.return_value = "msg-123"
        mock_wait.return_value = {
            "success": True,
            "latency_ms": 10.5,
            "task_id": "msg-123",
        }
        yield mock_send, mock_wait


@pytest.fixture
def mock_nas_service():
    with patch("app.api.v1.endpoints.coa_api.nas_service") as mock:
        nas = MagicMock()
        nas.secret = "testing123"
        # Use AsyncMock for async methods
        mock.get_by_nasname = AsyncMock(return_value=nas)
        yield mock


@pytest.mark.asyncio
async def test_change_bandwidth_explicit_ip(
    mock_session, mock_messaging, mock_nas_service
):
    request = CoABandwidthRequest(
        username="testuser", nas_ip="10.0.0.1", max_down_kbps=5000, max_up_kbps=1000
    )

    mock_send, _mock_wait = mock_messaging

    response = await change_bandwidth_live(request, mock_session)

    assert response["success"] is True
    assert response["engine"] == "go"

    mock_nas_service.get_by_nasname.assert_called_with(mock_session, nasname="10.0.0.1")

    # Verify generic message sent
    mock_send.assert_called_once()
    _args, kwargs = mock_send.call_args
    assert kwargs["queue"] == "go.coa.generic"
    assert kwargs["message"].nas_ip == "10.0.0.1"
    assert kwargs["message"].attributes["User-Name"] == "testuser"
    assert kwargs["message"].attributes["WISPr-Bandwidth-Max-Down"] == 5000 * 1024


@pytest.mark.asyncio
async def test_change_vlan_explicit_ip(mock_session, mock_messaging, mock_nas_service):
    request = CoAVlanRequest(username="testuser", nas_ip="10.0.0.2", vlan_id=100)

    mock_send, _mock_wait = mock_messaging

    response = await change_vlan_live(request, mock_session)

    assert response["success"] is True

    mock_send.assert_called_once()
    _args, kwargs = mock_send.call_args
    assert kwargs["queue"] == "go.coa.generic"
    assert kwargs["message"].attributes["Tunnel-Private-Group-Id"] == "100"


@pytest.mark.asyncio
async def test_disconnect_user(mock_session, mock_messaging, mock_nas_service):
    # Mock active session lookup for disconnect (required for Acct-Session-Id)
    mock_result = MagicMock()
    active_session = MagicMock()
    active_session.nasipaddress = "10.0.0.3"
    active_session.acctsessionid = "sess-123"
    active_session.radacctid = 999
    mock_result.scalars().first.return_value = active_session
    mock_session.execute.return_value = mock_result

    request = DisconnectRequest(username="kicked_user", nas_ip=None)  # Auto detect

    mock_send, _mock_wait = mock_messaging

    response = await disconnect_user(request, mock_session)

    assert response["success"] is True

    mock_send.assert_called_once()
    _args, kwargs = mock_send.call_args
    assert kwargs["queue"] == "go.coa.requests"
    # Verify CoARequest (Legacy Disconnect)
    assert kwargs["message"].action == "disconnect"
    assert kwargs["message"].acct_session_id == "sess-123"
    assert kwargs["message"].secret == "testing123"  # Schema updated!
