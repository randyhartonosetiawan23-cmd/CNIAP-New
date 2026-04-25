from datetime import datetime
from typing import TYPE_CHECKING
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.billing.models.billing import VoucherStatus
from app.domains.billing.schemas.billing import (
    BandwidthProfilePublic,
    InternetPlanPublic,
    VoucherBatchPublic,
    VoucherPublic,
)

if TYPE_CHECKING:
    from httpx import AsyncClient

pytestmark = pytest.mark.asyncio


@pytest.fixture
def mock_bandwidth_profile_service():
    with patch(
        "app.domains.billing.routers.billing.bandwidth_profile_service",
    ) as mock_srv:
        mock_srv.get_multi = AsyncMock(return_value=[])
        mock_srv.create = AsyncMock()
        mock_srv.get = AsyncMock()
        mock_srv.update = AsyncMock()
        mock_srv.remove = AsyncMock()
        yield mock_srv


@pytest.fixture
def mock_internet_plan_service():
    with patch("app.domains.billing.routers.billing.internet_plan_service") as mock_srv:
        mock_srv.get_multi = AsyncMock(return_value=[])
        mock_srv.create = AsyncMock()
        mock_srv.get = AsyncMock()
        mock_srv.update = AsyncMock()
        mock_srv.remove = AsyncMock()
        yield mock_srv


@pytest.fixture
def mock_voucher_service_billing():
    with patch("app.domains.billing.routers.billing.voucher_service") as mock_srv:
        mock_srv.generate_batch = AsyncMock()
        mock_srv.list_vouchers = AsyncMock(return_value=[])
        mock_srv.revoke_voucher = AsyncMock()
        mock_srv.reactivate_voucher = AsyncMock()
        mock_srv.get_voucher_by_id = AsyncMock()
        mock_srv.get_voucher_by_code = AsyncMock()
        yield mock_srv


@pytest.fixture
def mock_quota_service_billing():
    with patch("app.domains.billing.services.quota_service.quota_service") as mock_srv:
        mock_srv.check_voucher_quota = AsyncMock(return_value={"data": 100})
        mock_srv.get_user_usage = AsyncMock(return_value={"data": 200})
        yield mock_srv


# Bandwidth Profiles Tests
async def test_read_bandwidth_profiles(
    auth_async_client: AsyncClient,
    mock_bandwidth_profile_service,
):
    resp = await auth_async_client.get("/api/v1/billing/bandwidth-profiles")
    assert resp.status_code == 200


async def test_create_bandwidth_profile(
    auth_async_client: AsyncClient,
    mock_bandwidth_profile_service,
):
    mock_bandwidth_profile_service.create.return_value = BandwidthProfilePublic(
        id=1,
        name="test-profile",
        upload_limit_kbps=10,
        download_limit_kbps=10,
        allow_burst=False,
        priority=8,
        version=1,
        created_at=datetime.now(),
    )
    payload = {
        "name": "test-profile",
        "download_limit_kbps": 10,
        "upload_limit_kbps": 10,
    }
    resp = await auth_async_client.post(
        "/api/v1/billing/bandwidth-profiles",
        json=payload,
    )
    assert resp.status_code == 201


async def test_read_bandwidth_profile(
    auth_async_client: AsyncClient,
    mock_bandwidth_profile_service,
):
    mock_bandwidth_profile_service.get.return_value = BandwidthProfilePublic(
        id=1,
        name="test-profile",
        upload_limit_kbps=10,
        download_limit_kbps=10,
        allow_burst=False,
        priority=8,
        version=1,
        created_at=datetime.now(),
    )
    resp = await auth_async_client.get("/api/v1/billing/bandwidth-profiles/1")
    assert resp.status_code == 200


async def test_read_bandwidth_profile_not_found(
    auth_async_client: AsyncClient,
    mock_bandwidth_profile_service,
):
    mock_bandwidth_profile_service.get.return_value = None
    resp = await auth_async_client.get("/api/v1/billing/bandwidth-profiles/99")
    assert resp.status_code == 404


async def test_update_bandwidth_profile(
    auth_async_client: AsyncClient,
    mock_bandwidth_profile_service,
):
    mock_bandwidth_profile_service.get.return_value = BandwidthProfilePublic(
        id=1,
        name="test-profile",
        upload_limit_kbps=10,
        download_limit_kbps=10,
        allow_burst=False,
        priority=8,
        version=1,
        created_at=datetime.now(),
    )
    mock_bandwidth_profile_service.update.return_value = BandwidthProfilePublic(
        id=1,
        name="updated-profile",
        upload_limit_kbps=10,
        download_limit_kbps=10,
        allow_burst=False,
        priority=8,
        version=1,
        created_at=datetime.now(),
    )
    resp = await auth_async_client.patch(
        "/api/v1/billing/bandwidth-profiles/1",
        json={"name": "updated-profile"},
    )
    assert resp.status_code == 200


async def test_delete_bandwidth_profile(
    auth_async_client: AsyncClient,
    mock_bandwidth_profile_service,
):
    mock_bandwidth_profile_service.get.return_value = BandwidthProfilePublic(
        id=1,
        name="test-profile",
        upload_limit_kbps=10,
        download_limit_kbps=10,
        allow_burst=False,
        priority=8,
        version=1,
        created_at=datetime.now(),
    )
    mock_bandwidth_profile_service.remove.return_value = BandwidthProfilePublic(
        id=1,
        name="test-profile",
        upload_limit_kbps=10,
        download_limit_kbps=10,
        allow_burst=False,
        priority=8,
        version=1,
        created_at=datetime.now(),
    )
    resp = await auth_async_client.delete("/api/v1/billing/bandwidth-profiles/1")
    assert resp.status_code == 200


# Internet Plans Tests
async def test_read_internet_plans(
    auth_async_client: AsyncClient,
    mock_internet_plan_service,
):
    resp = await auth_async_client.get("/api/v1/billing/internet-plans")
    assert resp.status_code == 200


async def test_create_internet_plan(
    auth_async_client: AsyncClient,
    mock_internet_plan_service,
):
    mock_internet_plan_service.create.return_value = InternetPlanPublic(
        id=1,
        name="Basic",
        slug="basic",
        price=10.0,
        currency="IDR",
        validity_days=1,
        simultaneous_use=1,
        is_active=True,
        version=1,
        created_at=datetime.now(),
    )
    payload = {
        "name": "Basic",
        "slug": "basic",
        "price": 10.0,
        "is_active": True,
        "type": "prepaid_quota",
    }
    resp = await auth_async_client.post("/api/v1/billing/internet-plans", json=payload)
    assert resp.status_code == 201


async def test_read_internet_plan(
    auth_async_client: AsyncClient,
    mock_internet_plan_service,
):
    mock_internet_plan_service.get.return_value = InternetPlanPublic(
        id=1,
        name="Basic",
        slug="basic",
        price=10.0,
        currency="IDR",
        validity_days=1,
        simultaneous_use=1,
        is_active=True,
        version=1,
        created_at=datetime.now(),
    )
    resp = await auth_async_client.get("/api/v1/billing/internet-plans/1")
    assert resp.status_code == 200


async def test_update_internet_plan(
    auth_async_client: AsyncClient,
    mock_internet_plan_service,
):
    mock_internet_plan_service.get.return_value = InternetPlanPublic(
        id=1,
        name="Basic",
        slug="basic",
        price=10.0,
        currency="IDR",
        validity_days=1,
        simultaneous_use=1,
        is_active=True,
        version=1,
        created_at=datetime.now(),
    )
    mock_internet_plan_service.update.return_value = InternetPlanPublic(
        id=1,
        name="Updated Plan",
        slug="basic",
        price=10.0,
        currency="IDR",
        validity_days=1,
        simultaneous_use=1,
        is_active=True,
        version=1,
        created_at=datetime.now(),
    )
    resp = await auth_async_client.patch(
        "/api/v1/billing/internet-plans/1",
        json={"name": "Updated Plan"},
    )
    assert resp.status_code == 200


async def test_delete_internet_plan(
    auth_async_client: AsyncClient,
    mock_internet_plan_service,
):
    mock_internet_plan_service.get.return_value = InternetPlanPublic(
        id=1,
        name="Basic",
        slug="basic",
        price=10.0,
        currency="IDR",
        validity_days=1,
        simultaneous_use=1,
        is_active=True,
        version=1,
        created_at=datetime.now(),
    )
    mock_internet_plan_service.remove.return_value = InternetPlanPublic(
        id=1,
        name="Basic",
        slug="basic",
        price=10.0,
        currency="IDR",
        validity_days=1,
        simultaneous_use=1,
        is_active=True,
        version=1,
        created_at=datetime.now(),
    )
    resp = await auth_async_client.delete("/api/v1/billing/internet-plans/1")
    assert resp.status_code == 200


# Vouchers Tests
async def test_generate_vouchers(
    auth_async_client: AsyncClient,
    mock_voucher_service_billing,
):
    mock_voucher_service_billing.generate_batch.return_value = VoucherBatchPublic(
        id=1,
        batch_code="BATCH1",
        plan_id=1,
        quantity=10,
        generated_by="test",
        note=None,
        created_at=datetime.now(),
    )
    payload = {"plan_id": 1, "quantity": 10, "code_prefix": "A"}
    resp = await auth_async_client.post(
        "/api/v1/billing/vouchers/generate",
        json=payload,
    )
    assert resp.status_code == 200


async def test_generate_bulk_vouchers(auth_async_client: AsyncClient):
    with patch(
        "app.tasks.generation.generate_bulk_vouchers.kiq",
        new_callable=AsyncMock,
    ) as mock_kiq:
        mock_kiq.return_value = MagicMock(task_id="t123")
        resp = await auth_async_client.post(
            "/api/v1/billing/vouchers/generate-bulk?plan_id=1&quantity=100",
        )
        assert resp.status_code == 200
        assert "task_id" in resp.json()


async def test_list_vouchers(
    auth_async_client: AsyncClient,
    mock_voucher_service_billing,
):
    resp = await auth_async_client.get("/api/v1/billing/vouchers")
    assert resp.status_code == 200


async def test_revoke_voucher(
    auth_async_client: AsyncClient,
    mock_voucher_service_billing,
):
    mock_voucher_service_billing.revoke_voucher.return_value = VoucherPublic(
        id=1,
        code="V123",
        status=VoucherStatus.BLOCKED,
        plan_id=1,
        batch_id=None,
        first_login_at=None,
        expired_at=None,
        total_upload_bytes=0,
        total_download_bytes=0,
        created_at=datetime.now(),
        updated_at=None,
        updated_by=None,
    )
    resp = await auth_async_client.post("/api/v1/billing/vouchers/1/revoke")
    assert resp.status_code == 200


async def test_reactivate_voucher(
    auth_async_client: AsyncClient,
    mock_voucher_service_billing,
):
    mock_voucher_service_billing.reactivate_voucher.return_value = VoucherPublic(
        id=1,
        code="V123",
        status=VoucherStatus.GENERATED,
        plan_id=1,
        batch_id=None,
        first_login_at=None,
        expired_at=None,
        total_upload_bytes=0,
        total_download_bytes=0,
        created_at=datetime.now(),
        updated_at=None,
        updated_by=None,
    )
    resp = await auth_async_client.post("/api/v1/billing/vouchers/1/reactivate")
    assert resp.status_code == 200


# Quota Tests
async def test_check_voucher_quota(
    auth_async_client: AsyncClient,
    mock_quota_service_billing,
):
    resp = await auth_async_client.get("/api/v1/billing/vouchers/V123/quota")
    assert resp.status_code == 200


async def test_get_user_usage_billing(
    auth_async_client: AsyncClient,
    mock_quota_service_billing,
):
    resp = await auth_async_client.get("/api/v1/billing/users/bob/usage")
    assert resp.status_code == 200


# QR code tests
async def test_get_voucher_qr(
    auth_async_client: AsyncClient,
    mock_voucher_service_billing,
):
    mock_voucher_service_billing.get_voucher_by_id.return_value = MagicMock(
        id=1,
        code="V123",
    )
    resp = await auth_async_client.get("/api/v1/billing/vouchers/1/qr")
    assert resp.status_code == 200
    assert resp.headers["content-type"] == "image/png"


async def test_get_voucher_qr_by_code(
    auth_async_client: AsyncClient,
    mock_voucher_service_billing,
):
    mock_voucher_service_billing.get_voucher_by_code.return_value = MagicMock(
        id=1,
        code="V123",
    )
    resp = await auth_async_client.get("/api/v1/billing/vouchers/code/V123/qr")
    assert resp.status_code == 200
    assert resp.headers["content-type"] == "image/png"
