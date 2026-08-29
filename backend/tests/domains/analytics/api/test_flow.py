# [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Align flow API assertions with the standard CNIAP response envelope.
# REASON  : FastAPI configures StandardJSONResponse globally; tests previously
#           read response payloads as if the envelope were disabled.
# IMPACT  : Flow analytics API regression coverage only.
# REF     : CNIAP-FLOW-API-CONTRACT-2026-08-29

from unittest.mock import AsyncMock

import pytest
from app.api.deps import get_current_user, get_session
from app.domains.identity.models.user_model import AdminRole, AdminUser
from app.main import app
from fastapi import status
from httpx import ASGITransport, AsyncClient


async def get_mock_session():
    mock_session = AsyncMock()
    yield mock_session


def get_mock_user():
    """Return a mock superuser for auth bypass."""
    return AdminUser(
        id=1,
        public_id="00000000-0000-0000-0000-000000000001",
        username="test_admin",
        email="admin@test.local",
        hashed_password="hashed",
        is_superuser=True,
        admin_role=AdminRole.SUPER_ADMIN,
    )


@pytest.fixture
def mock_flow_service(monkeypatch):
    from app.domains.analytics.services.flow_service import flow_service

    monkeypatch.setattr(
        flow_service,
        "get_collector_status",
        AsyncMock(
            return_value={
                "flows_per_second": 100,
                "bytes_per_second": 50000,
                "active_exporters": 2,
                "dropped_packets": 0,
            },
        ),
    )

    monkeypatch.setattr(
        flow_service,
        "get_top_talkers",
        AsyncMock(
            return_value={
                "timestamp": "2026-08-29T01:00:00+00:00",
                "window_seconds": 300,
                "talkers": [
                    {
                        "ip": "192.168.1.10",
                        "bytes": 1000,
                        "packets": 10,
                        "flows": 2,
                        "rank": 1,
                    },
                ],
                "total_unique_ips": 1,
                "last_updated": "2026-08-29T01:00:00+00:00",
            },
        ),
    )

    monkeypatch.setattr(
        flow_service,
        "start_collector",
        AsyncMock(return_value="msg_start_123"),
    )
    monkeypatch.setattr(
        flow_service,
        "stop_collector",
        AsyncMock(return_value="msg_stop_123"),
    )

    return flow_service


@pytest.fixture
async def client_flow(mock_flow_service):
    app.dependency_overrides[get_session] = get_mock_session
    app.dependency_overrides[get_current_user] = get_mock_user
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        yield client
    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_get_flow_stats(client_flow):
    response = await client_flow.get("/api/v1/flow/stats")
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["data"]["flows_per_second"] == 100


@pytest.mark.asyncio
async def test_get_top_talkers(client_flow):
    response = await client_flow.get("/api/v1/flow/toptalkers")
    assert response.status_code == status.HTTP_200_OK
    payload = response.json()["data"]
    assert len(payload["talkers"]) == 1
    assert payload["talkers"][0]["packets"] == 10
    assert payload["total_unique_ips"] == 1


@pytest.mark.asyncio
async def test_start_collector(client_flow):
    response = await client_flow.post("/api/v1/flow/control/start?collector=netflow")
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["data"]["status"] == "sent"


@pytest.mark.asyncio
async def test_stop_collector(client_flow):
    response = await client_flow.post("/api/v1/flow/control/stop?collector=netflow")
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["data"]["status"] == "sent"


@pytest.mark.asyncio
async def test_control_start_error(client_flow, mock_flow_service):
    mock_flow_service.start_collector.side_effect = Exception("Service Down")
    response = await client_flow.post("/api/v1/flow/control/start")
    assert response.status_code == 503
    body = response.json()
    assert "unavailable" in body.get("message", body.get("detail", "")).lower()


@pytest.mark.asyncio
async def test_control_stop_error(client_flow, mock_flow_service):
    mock_flow_service.stop_collector.side_effect = Exception("Service Down")
    response = await client_flow.post("/api/v1/flow/control/stop")
    assert response.status_code == 503
    body = response.json()
    assert "unavailable" in body.get("message", body.get("detail", "")).lower()
