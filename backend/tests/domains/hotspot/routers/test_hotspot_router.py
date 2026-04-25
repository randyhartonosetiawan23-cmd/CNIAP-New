from typing import TYPE_CHECKING
from unittest.mock import AsyncMock, patch

import pytest

if TYPE_CHECKING:
    from httpx import AsyncClient

pytestmark = pytest.mark.asyncio


@pytest.fixture
def mock_hotspot_service():
    with patch("app.domains.hotspot.router.hotspot_service") as mock_srv:
        mock_srv.get_identity_by_email = AsyncMock()
        mock_srv.create_identity = AsyncMock()
        mock_srv.deactivate_identity = AsyncMock()
        mock_srv.get_user_devices = AsyncMock()
        mock_srv.register_device = AsyncMock()
        mock_srv.remove_device = AsyncMock()
        mock_srv.get_device_by_mac = AsyncMock()
        mock_srv.delete_user_data = AsyncMock()
        yield mock_srv


@pytest.fixture
def mock_voucher_service():
    with patch("app.domains.hotspot.router.voucher_service") as mock_srv:
        mock_srv.generate_vouchers = AsyncMock()
        mock_srv.list_vouchers = AsyncMock()
        mock_srv.get_voucher = AsyncMock()
        mock_srv.update_voucher = AsyncMock()
        mock_srv.void_voucher = AsyncMock()
        yield mock_srv


async def test_identities_unauthorized(async_client: AsyncClient):
    resp = await async_client.get("/api/v1/hotspot/identities")
    assert resp.status_code == 401


async def test_list_identities_admin(auth_async_client: AsyncClient):
    resp = await auth_async_client.get("/api/v1/hotspot/identities")
    assert resp.status_code == 200
    assert resp.json()["data"]["status"] == "success"


async def test_get_identity_by_email_success(
    auth_async_client: AsyncClient,
    mock_hotspot_service,
):
    mock_hotspot_service.get_identity_by_email.return_value = {
        "id": 1,
        "email": "test@example.com",
    }
    resp = await auth_async_client.get(
        "/api/v1/hotspot/identities/by-email?email=test@example.com",
    )
    assert resp.status_code == 200
    assert resp.json()["data"]["email"] == "test@example.com"


async def test_get_identity_by_email_not_found(
    auth_async_client: AsyncClient,
    mock_hotspot_service,
):
    mock_hotspot_service.get_identity_by_email.return_value = None
    resp = await auth_async_client.get(
        "/api/v1/hotspot/identities/by-email?email=missing@example.com",
    )
    assert resp.status_code == 404


async def test_create_identity_success(
    auth_async_client: AsyncClient,
    mock_hotspot_service,
):
    mock_hotspot_service.get_identity_by_email.return_value = None
    mock_hotspot_service.create_identity.return_value = {
        "id": 1,
        "email": "new@example.com",
    }
    payload = {
        "provider": "google",
        "provider_user_id": "12345",
        "email": "new@example.com",
        "email_verified": True,
        "consent_given": True,
    }
    resp = await auth_async_client.post("/api/v1/hotspot/identities", json=payload)
    assert resp.status_code == 201
    assert resp.json()["data"]["email"] == "new@example.com"


async def test_create_identity_conflict(
    auth_async_client: AsyncClient,
    mock_hotspot_service,
):
    mock_hotspot_service.get_identity_by_email.return_value = {"id": 1}
    payload = {
        "provider": "google",
        "provider_user_id": "12345",
        "email": "exists@example.com",
    }
    resp = await auth_async_client.post("/api/v1/hotspot/identities", json=payload)
    assert resp.status_code == 409


async def test_deactivate_identity(
    auth_async_client: AsyncClient,
    mock_hotspot_service,
):
    mock_hotspot_service.deactivate_identity.return_value = True
    resp = await auth_async_client.delete("/api/v1/hotspot/identities/1")
    assert resp.status_code == 200
    # dict returned by endpoint: {"status": "success", "message": "Identity deactivated"}
    # Note: dicts returned from endpoints directly (without StandardJSONResponse) don't get enveloped
    assert resp.json()["message"] == "Identity deactivated"


async def test_deactivate_identity_not_found(
    auth_async_client: AsyncClient,
    mock_hotspot_service,
):
    mock_hotspot_service.deactivate_identity.return_value = False
    resp = await auth_async_client.delete("/api/v1/hotspot/identities/999")
    assert resp.status_code == 404


async def test_get_user_devices(auth_async_client: AsyncClient, mock_hotspot_service):
    mock_hotspot_service.get_user_devices.return_value = [
        {"id": 1, "mac_address": "00:11:22:33:44:55"},
    ]
    resp = await auth_async_client.get("/api/v1/hotspot/identities/1/devices")
    assert resp.status_code == 200
    assert len(resp.json()["data"]) == 1


async def test_register_device(auth_async_client: AsyncClient, mock_hotspot_service):
    mock_hotspot_service.register_device.return_value = {
        "id": 1,
        "mac_address": "AA:BB:CC:DD:EE:FF",
    }
    payload = {"mac_address": "AA:BB:CC:DD:EE:FF", "device_name": "Test Phone"}
    resp = await auth_async_client.post(
        "/api/v1/hotspot/identities/1/devices",
        json=payload,
    )
    assert resp.status_code == 201
    assert resp.json()["data"]["mac_address"] == "AA:BB:CC:DD:EE:FF"


async def test_register_device_validation_error(
    auth_async_client: AsyncClient,
    mock_hotspot_service,
):
    mock_hotspot_service.register_device.side_effect = ValueError("Invalid MAC limit")
    payload = {"mac_address": "AA:BB:CC:DD:EE:FF", "device_name": "Test Phone"}
    resp = await auth_async_client.post(
        "/api/v1/hotspot/identities/1/devices",
        json=payload,
    )
    assert resp.status_code == 400
    assert "Invalid MAC limit" in str(resp.json())


async def test_remove_device(auth_async_client: AsyncClient, mock_hotspot_service):
    mock_hotspot_service.remove_device.return_value = True
    resp = await auth_async_client.delete("/api/v1/hotspot/devices/1")
    assert resp.status_code == 200


async def test_get_device_by_mac(auth_async_client: AsyncClient, mock_hotspot_service):
    mock_hotspot_service.get_device_by_mac.return_value = {
        "id": 1,
        "mac_address": "AA:22:33:44:55:66",
    }
    resp = await auth_async_client.get(
        "/api/v1/hotspot/devices/by-mac?mac_address=AA:22:33:44:55:66",
    )
    assert resp.status_code == 200
    assert resp.json()["data"]["id"] == 1


async def test_delete_user_data(auth_async_client: AsyncClient, mock_hotspot_service):
    mock_hotspot_service.delete_user_data.return_value = {"status": "erased"}
    resp = await auth_async_client.delete("/api/v1/hotspot/identities/1/data")
    assert resp.status_code == 200


async def test_generate_vouchers(auth_async_client: AsyncClient, mock_voucher_service):
    mock_voucher_service.generate_vouchers.return_value = "BATCH-123"
    payload = {"template_id": 1, "count": 10}
    resp = await auth_async_client.post(
        "/api/v1/hotspot/vouchers/generate",
        json=payload,
    )
    assert resp.status_code == 201
    assert "BATCH-123" in resp.json()["data"]["batch_id"]


async def test_list_vouchers(auth_async_client: AsyncClient, mock_voucher_service):
    mock_voucher_service.list_vouchers.return_value = {
        "total": 5,
        "items": [{"id": 1}, {"id": 2}],
    }
    resp = await auth_async_client.get("/api/v1/hotspot/vouchers")
    assert resp.status_code == 200
    assert len(resp.json()["data"]) == 2
    assert resp.headers.get("x-total-count") == "5"


async def test_get_voucher(auth_async_client: AsyncClient, mock_voucher_service):
    mock_voucher_service.get_voucher.return_value = {"id": 99}
    resp = await auth_async_client.get("/api/v1/hotspot/vouchers/99")
    assert resp.status_code == 200
    assert resp.json()["data"]["id"] == 99


async def test_get_voucher_not_found(
    auth_async_client: AsyncClient,
    mock_voucher_service,
):
    mock_voucher_service.get_voucher.return_value = None
    resp = await auth_async_client.get("/api/v1/hotspot/vouchers/999")
    assert resp.status_code == 404


async def test_update_voucher(auth_async_client: AsyncClient, mock_voucher_service):
    mock_voucher_service.update_voucher.return_value = None
    mock_voucher_service.get_voucher.return_value = {"id": 5, "status": "active"}
    with patch("app.domains.hotspot.router.audit_service") as mock_audit:
        mock_audit.log_action = AsyncMock()
        payload = {"status": "active"}
        resp = await auth_async_client.patch("/api/v1/hotspot/vouchers/5", json=payload)
        assert resp.status_code == 200
        assert resp.json()["data"]["status"] == "active"


async def test_delete_voucher(auth_async_client: AsyncClient, mock_voucher_service):
    mock_voucher_service.void_voucher.return_value = None
    with patch("app.domains.hotspot.router.audit_service") as mock_audit:
        mock_audit.log_action = AsyncMock()
        resp = await auth_async_client.delete("/api/v1/hotspot/vouchers/12")
        assert resp.status_code == 200
        assert resp.json()["message"] == "Voucher voided and access revoked"
