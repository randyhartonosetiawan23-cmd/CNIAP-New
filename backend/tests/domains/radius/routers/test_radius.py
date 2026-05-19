from typing import TYPE_CHECKING
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

if TYPE_CHECKING:
    from httpx import AsyncClient

pytestmark = pytest.mark.asyncio


@pytest.fixture
def mock_nas_service():
    with patch("app.domains.radius.router.nas_service") as mock_srv:
        mock_srv.get_multi = AsyncMock(return_value=[])
        mock_srv.get_multi_with_total = AsyncMock(return_value=([], 0))
        mock_srv.create = AsyncMock()
        mock_srv.get = AsyncMock()
        mock_srv.update = AsyncMock()
        mock_srv.remove = AsyncMock()
        mock_srv.get_by_ip = AsyncMock()
        mock_srv.get_nas_telemetry_summary = AsyncMock(return_value={
            "total": 10,
            "online": 8,
            "offline": 2,
            "degraded": 1,
            "sessions": 150,
            "traffic_in_bps": 5000000,
            "traffic_out_bps": 3000000,
            "average_latency_ms": 12.5,
            "availability_pct": 80.0,
            "failed_auth": 5,
        })
        yield mock_srv


@pytest.fixture
def mock_radius_service():
    with patch("app.domains.radius.router.radius_service") as mock_srv:
        mock_srv.get_users_details_bulk = AsyncMock(return_value=[])
        mock_srv.get_user_details = AsyncMock(return_value=MagicMock(username="test", full_name="Test User"))
        mock_srv.create_user = AsyncMock()
        mock_srv.update_user = AsyncMock(return_value=True)
        mock_srv.delete_user = AsyncMock()
        mock_srv.get_user_usage_total = AsyncMock(
            return_value={
                "bytes_in": 100,
                "bytes_out": 200,
                "total_sessions": 5,
                "total_duration_seconds": 3600,
            },
        )
        mock_srv.get_radius_stats = AsyncMock(return_value={"total_users": 10})
        mock_srv.get_user_metadata = AsyncMock(return_value=MagicMock(full_name="Test User"))
        yield mock_srv


@pytest.fixture
def mock_audit_service():
    with patch("app.domains.radius.router.audit_service") as mock_srv:
        mock_srv.log_action = AsyncMock()
        yield mock_srv


@pytest.fixture
def mock_radius_coa_service():
    with patch("app.domains.radius.router.radius_coa_service") as mock_srv:
        mock_srv.send_disconnect_request = AsyncMock(return_value=True)
        mock_srv.change_bandwidth = AsyncMock(return_value=True)
        yield mock_srv


@pytest.fixture
def mock_nas_health_service():
    with patch(
        "app.domains.radius.services.nas_health_service.nas_health_service",
    ) as mock_srv:
        mock_srv.check_all_nas = AsyncMock()
        mock_srv.check_nas = AsyncMock()
        yield mock_srv


@pytest.fixture
def mock_nas_import_service():
    with patch(
        "app.domains.radius.services.nas_import_service.nas_import_service",
    ) as mock_srv:
        mock_srv.import_nas_from_csv = AsyncMock()
        mock_srv.generate_sample_csv = MagicMock(return_value="sample,csv")
        mock_srv.generate_sample_xlsx = MagicMock(return_value=b"mockxlsxbytes")
        yield mock_srv


@pytest.fixture
def mock_import_service():
    with patch("app.domains.radius.services.import_service.import_service") as mock_srv:
        mock_srv.import_users_from_csv = AsyncMock()
        mock_srv.generate_sample_csv = MagicMock(return_value="user,csv")
        mock_srv.generate_sample_xlsx = MagicMock(return_value=b"mockxlsxbytes")
        yield mock_srv


@pytest.fixture
def mock_quota_service():
    with patch("app.domains.radius.services.quota_service.quota_service") as mock_srv:
        mock_srv.enforce_quotas = AsyncMock(return_value={"checked": 10})
        mock_srv.get_usage_metrics = AsyncMock(return_value={"data": 100})
        yield mock_srv


@pytest.fixture
def mock_radius_stats_service():
    with patch(
        "app.domains.radius.services.radius_stats_service.radius_stats_service",
    ) as mock_srv:
        mock_srv.get_session_stats = AsyncMock(return_value={"active": 5})
        yield mock_srv


@pytest.fixture
def mock_cache():
    with patch("app.core.cache.cache") as mock_c:
        mock_c.redis = MagicMock()
        mock_c.redis.get = AsyncMock(return_value=None)
        mock_c.redis.setex = AsyncMock()
        yield mock_c


# Tests for NAS
async def test_read_nas_list(auth_async_client: AsyncClient, mock_nas_service):
    resp = await auth_async_client.get("/api/v1/radius/nas")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "success"
    assert isinstance(data["data"], list)


async def test_create_nas(
    auth_async_client: AsyncClient,
    mock_nas_service,
    mock_audit_service,
):
    class MockNAS:
        id = 1
        shortname = "test"
        nasname = "1.1.1.1"
        type = "mikrotik"
        description = None
        secret = "secret"

    mock_nas_service.create.return_value = MockNAS()
    payload = {
        "nasname": "1.1.1.1",
        "shortname": "test",
        "type": "mikrotik",
        "secret": "Secret123",
    }
    resp = await auth_async_client.post("/api/v1/radius/nas", json=payload)
    assert resp.status_code == 201


async def test_read_nas_by_id(auth_async_client: AsyncClient, mock_nas_service):
    class MockNAS:
        id = 1
        shortname = "test"
        nasname = "1.1.1.1"
        type = "mikrotik"
        description = None
        secret = "secret"

    mock_nas_service.get.return_value = MockNAS()
    resp = await auth_async_client.get("/api/v1/radius/nas/1")
    assert resp.status_code == 200


async def test_read_nas_not_found(auth_async_client: AsyncClient, mock_nas_service):
    mock_nas_service.get.return_value = None
    resp = await auth_async_client.get("/api/v1/radius/nas/99")
    assert resp.status_code == 404


async def test_update_nas(
    auth_async_client: AsyncClient,
    mock_nas_service,
    mock_audit_service,
):
    class MockNAS:
        id = 1
        shortname = "test"
        nasname = "1.1.1.1"
        type = "mikrotik"
        description = None
        secret = "secret"

    mock_nas_service.get.return_value = MockNAS()
    mock_nas_service.update.return_value = MockNAS()
    resp = await auth_async_client.patch(
        "/api/v1/radius/nas/1",
        json={"shortname": "updated"},
    )
    assert resp.status_code == 200


async def test_delete_nas(
    auth_async_client: AsyncClient,
    mock_nas_service,
    mock_audit_service,
):
    class MockNAS:
        id = 1
        shortname = "test"
        nasname = "1.1.1.1"

    mock_nas_service.get.return_value = MockNAS()
    mock_nas_service.remove.return_value = MockNAS()
    resp = await auth_async_client.delete("/api/v1/radius/nas/1")
    assert resp.status_code == 200


async def test_check_nas_health(
    auth_async_client: AsyncClient,
    mock_nas_service,
    mock_nas_health_service,
):
    mock_nas_service.get.return_value = MagicMock()
    mock_nas_health_service.check_nas.return_value = MagicMock(
        model_dump=MagicMock(return_value={"status": "online"}),
    )
    resp = await auth_async_client.get("/api/v1/radius/nas/1/health")
    assert resp.status_code == 200


async def test_check_all_nas_health(
    auth_async_client: AsyncClient,
    mock_nas_health_service,
):
    mock_nas_health_service.check_all_nas.return_value = MagicMock(
        model_dump=MagicMock(return_value={"status": "all_online"}),
    )
    resp = await auth_async_client.get("/api/v1/radius/nas/health")
    assert resp.status_code == 200


async def test_get_nas_telemetry_summary(
    auth_async_client: AsyncClient,
    mock_nas_service,
    mock_cache,
):
    mock_cache.redis = None  # Bypass redis cache
    resp = await auth_async_client.get("/api/v1/radius/nas/telemetry/summary")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "success"
    assert data["data"]["total"] == 10
    assert data["data"]["online"] == 8
    assert data["data"]["sessions"] == 150


# Tests for Users
async def test_read_radius_users(auth_async_client: AsyncClient, mock_radius_service):
    resp = await auth_async_client.get("/api/v1/radius/users")
    assert resp.status_code == 200


async def test_read_radius_user(auth_async_client: AsyncClient, mock_radius_service):
    mock_radius_service.get_user_details.return_value = {
        "id": 1,
        "username": "bob",
        "groups": [],
    }
    resp = await auth_async_client.get("/api/v1/radius/users/bob")
    assert resp.status_code == 200


async def test_create_radius_user(
    auth_async_client: AsyncClient,
    mock_radius_service,
    mock_audit_service,
):
    payload = {"username": "bob", "password": "Password123!", "groups": []}
    resp = await auth_async_client.post("/api/v1/radius/users", json=payload)
    # The router uses StandardJSONResponse which defaults to 200 if not specified
    assert resp.status_code in {200, 201}


async def test_update_radius_user(
    auth_async_client: AsyncClient,
    mock_radius_service,
    mock_audit_service,
):
    payload = {"password": "NewPassword123!"}
    resp = await auth_async_client.patch("/api/v1/radius/users/bob", json=payload)
    assert resp.status_code == 200


async def test_delete_radius_user(
    auth_async_client: AsyncClient,
    mock_radius_service,
    mock_audit_service,
):
    resp = await auth_async_client.delete("/api/v1/radius/users/bob")
    assert resp.status_code == 200


# Tests for CoA
async def test_disconnect_session(
    auth_async_client: AsyncClient,
    mock_radius_coa_service,
    mock_audit_service,
):
    payload = {"nas_ip": "1.1.1.1", "nas_secret": "secret", "username": "bob"}
    resp = await auth_async_client.post(
        "/api/v1/radius/sessions/disconnect",
        json=payload,
    )
    assert resp.status_code == 200


async def test_change_bandwidth(
    auth_async_client: AsyncClient,
    mock_radius_coa_service,
    mock_audit_service,
):
    payload = {
        "nas_ip": "1.1.1.1",
        "nas_secret": "secret",
        "username": "bob",
        "max_down_kbps": 2000,
        "max_up_kbps": 1000,
    }
    resp = await auth_async_client.post(
        "/api/v1/radius/sessions/bandwidth",
        json=payload,
    )
    assert resp.status_code == 200


# Tests for Quotas
async def test_enforce_quotas(
    auth_async_client: AsyncClient,
    mock_quota_service,
    mock_audit_service,
):
    resp = await auth_async_client.post("/api/v1/radius/quotas/enforce")
    assert resp.status_code == 200


async def test_get_user_quota_usage(auth_async_client: AsyncClient, mock_quota_service):
    resp = await auth_async_client.get("/api/v1/radius/quotas/bob")
    assert resp.status_code == 200


async def test_get_user_usage(auth_async_client: AsyncClient, mock_radius_service):
    resp = await auth_async_client.get("/api/v1/radius/users/bob/usage")
    assert resp.status_code == 200
    data = resp.json()
    # Check if data is enveloped
    if "data" in data:
        assert data["data"]["total_bytes_in"] == 100
    else:
        assert data["total_bytes_in"] == 100


# Tests for Sessions Count / Stats
async def test_get_session_counts(
    auth_async_client: AsyncClient,
    mock_radius_stats_service,
):
    resp = await auth_async_client.get("/api/v1/radius/sessions/count")
    assert resp.status_code == 200


async def test_get_radius_stats(
    auth_async_client: AsyncClient,
    mock_radius_service,
    mock_cache,
):
    mock_cache.redis = None  # bypass redis
    resp = await auth_async_client.get("/api/v1/radius/stats")
    assert resp.status_code == 200
    data = resp.json()
    if "data" in data:
        assert data["data"]["total_users"] == 10
    else:
        assert data["total_users"] == 10


# Imports — template download: verify binary XLSX integrity and correct Content-Type
# [2026-05-18] engineer@sistem.id
# CHANGE  : Strengthened template download tests to assert binary XLSX content and correct MIME type.
# REASON  : Reported bug of corrupt XLSX — tests now catch if StandardJSONResponse wraps binary content
#           as JSON or if Content-Type is wrong, causing file corruption on client download.
# IMPACT  : radius.router template endpoints, import_service, nas_import_service
# REF     : none
async def test_get_nas_import_template(
    auth_async_client: AsyncClient,
    mock_nas_import_service,
):
    # Default format = xlsx
    mock_nas_import_service.generate_sample_xlsx.return_value = b"PK\x03\x04fakeXLSX"
    resp = await auth_async_client.get("/api/v1/radius/nas/import/template?format=xlsx")
    assert resp.status_code == 200
    assert "spreadsheetml" in resp.headers.get("content-type", "")
    assert resp.content[:2] == b"PK"  # OOXML ZIP magic bytes must be present

    # CSV format
    resp_csv = await auth_async_client.get("/api/v1/radius/nas/import/template?format=csv")
    assert resp_csv.status_code == 200
    assert "text/csv" in resp_csv.headers.get("content-type", "")


async def test_get_import_template(auth_async_client: AsyncClient, mock_import_service):
    # Default format = xlsx
    mock_import_service.generate_sample_xlsx.return_value = b"PK\x03\x04fakeXLSX"
    resp = await auth_async_client.get("/api/v1/radius/users/import/template?format=xlsx")
    assert resp.status_code == 200
    assert "spreadsheetml" in resp.headers.get("content-type", "")
    assert resp.content[:2] == b"PK"  # OOXML ZIP magic bytes must be present

    # CSV format
    resp_csv = await auth_async_client.get("/api/v1/radius/users/import/template?format=csv")
    assert resp_csv.status_code == 200
    assert "text/csv" in resp_csv.headers.get("content-type", "")


async def test_import_nas_csv(
    auth_async_client: AsyncClient,
    mock_nas_import_service,
    mock_audit_service,
):
    mock_nas_import_service.import_nas_from_csv.return_value = MagicMock(
        model_dump=MagicMock(return_value={"imported": 1}),
    )
    files = {"file": ("test.csv", b"nasname,shortname\n1.1.1.1,test", "text/csv")}
    resp = await auth_async_client.post("/api/v1/radius/nas/import", files=files)
    assert resp.status_code == 200


async def test_import_users_csv(
    auth_async_client: AsyncClient,
    mock_import_service,
    mock_audit_service,
):
    mock_import_service.import_users_from_csv.return_value = MagicMock(
        model_dump=MagicMock(return_value={"imported": 1}),
    )
    files = {"file": ("test.csv", b"username,password\nbob,Pass123!", "text/csv")}
    resp = await auth_async_client.post("/api/v1/radius/users/import", files=files)
    assert resp.status_code == 200
