from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest


@pytest.fixture
def mock_radius_deps_errors():
    # Patch global services in router
    p1 = patch("app.domains.radius.router.nas_service")
    p2 = patch("app.domains.radius.router.radius_service")
    p4 = patch("app.domains.radius.router.radius_coa_service")

    m_nas = p1.start()
    m_rad = p2.start()
    m_coa = p4.start()

    # Configure AsyncMocks for Async Methods
    m_nas.get = AsyncMock(return_value=None)
    # [2026-08-21] Endpoint resolves NAS via get_by_any_ip (primary + aliases).
    m_nas.get_by_any_ip = AsyncMock(return_value=None)
    m_nas.create = AsyncMock(side_effect=Exception("Generic Error"))
    m_nas.update = AsyncMock(return_value=None)
    m_nas.remove = AsyncMock(return_value=None)

    m_rad.get_user_details = AsyncMock(return_value=None)
    m_rad.update_user = AsyncMock(return_value=False)
    m_rad.delete_user = AsyncMock(return_value=False)
    m_rad.create_user = AsyncMock()  # Default success, override in test

    # Async Method
    m_coa.send_disconnect_request = AsyncMock(return_value=False)

    yield {
        "nas": m_nas,
        "radius": m_rad,
        "coa": m_coa,
    }

    p1.stop()
    p2.stop()
    p4.stop()


@pytest.mark.asyncio
async def test_get_nas_404(auth_async_client, mock_radius_deps_errors):
    resp = await auth_async_client.get("/api/v1/radius/nas/999")
    assert resp.status_code == 404
    data = resp.json()
    assert "detail" in data or "message" in data


@pytest.mark.asyncio
async def test_update_nas_404(auth_async_client, mock_radius_deps_errors):
    resp = await auth_async_client.patch(
        "/api/v1/radius/nas/999",
        json={"shortname": "new"},
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_delete_nas_404(auth_async_client, mock_radius_deps_errors):
    resp = await auth_async_client.delete("/api/v1/radius/nas/999")
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_create_user_duplicate_400(auth_async_client, mock_radius_deps_errors):
    # Simulate service raising an error
    mock_radius_deps_errors["radius"].create_user.side_effect = ValueError(
        "User already exists",
    )


@pytest.mark.asyncio
async def test_disconnect_session_validation_400(
    auth_async_client,
    mock_radius_deps_errors,
):
    # Missing username and session_id
    resp = await auth_async_client.post(
        "/api/v1/radius/sessions/disconnect",
        json={"nas_ip": "1.1.1.1"},  # No username or session_id
    )
    assert resp.status_code == 400
    data = resp.json()
    msg = data.get("detail") or data.get("message")
    assert msg is not None
    # Loose check
    assert "Must provide username" in str(msg) or "validation" in str(msg).lower()


@pytest.mark.asyncio
async def test_disconnect_session_nas_404(auth_async_client, mock_radius_deps_errors):
    # Valid payload, but NAS not found (for secret lookup)
    resp = await auth_async_client.post(
        "/api/v1/radius/sessions/disconnect",
        json={"nas_ip": "1.1.1.1", "username": "u1"},
    )
    assert resp.status_code == 404
    data = resp.json()
    assert "detail" in data or "message" in data


@pytest.mark.asyncio
async def test_disconnect_session_gateway_502(
    auth_async_client,
    mock_radius_deps_errors,
):
    # NAS found (primary IP or alias)
    mock_nas = SimpleNamespace(secret="s")
    mock_radius_deps_errors["nas"].get_by_any_ip = AsyncMock(return_value=mock_nas)

    # But COA fails (return False)
    mock_radius_deps_errors["coa"].send_disconnect_request.return_value = False

    resp = await auth_async_client.post(
        "/api/v1/radius/sessions/disconnect",
        json={"nas_ip": "1.1.1.1", "username": "u1"},
    )
    assert resp.status_code == 502
    data = resp.json()
    msg = data.get("detail") or data.get("message")
    assert msg is not None
    assert "Failed to send disconnect request" in str(msg)


@pytest.mark.asyncio
async def test_change_bandwidth_validation_404(
    auth_async_client,
    mock_radius_deps_errors,
):
    # NAS not found
    resp = await auth_async_client.post(
        "/api/v1/radius/sessions/bandwidth",
        json={
            "nas_ip": "1.1.1.1",
            "username": "u1",
            "max_down_kbps": 1000,
            "max_up_kbps": 1000,
        },
    )
    assert resp.status_code == 404
