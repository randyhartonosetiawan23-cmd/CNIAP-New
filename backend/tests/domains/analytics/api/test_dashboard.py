from typing import TYPE_CHECKING
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from pydantic import BaseModel

if TYPE_CHECKING:
    from httpx import AsyncClient

pytestmark = pytest.mark.asyncio


# Mock schemas to match what services return
class MockDashboard(BaseModel):
    id: int
    name: str
    description: str | None = None
    widgets: list = []
    layout: dict = {}
    is_default: bool = False
    is_shared: bool = False
    version: int = 1


class MockWidgetData(BaseModel):
    value: str = "Test"


@pytest.fixture
def mock_dashboard_service():
    with patch("app.api.v1.endpoints.dashboard.dashboard_service") as mock_srv:
        mock_srv.get_user_dashboards = AsyncMock()
        mock_srv.get_dashboard = AsyncMock()
        mock_srv.create_dashboard = AsyncMock()
        mock_srv.update_dashboard = AsyncMock()
        mock_srv.delete_dashboard = AsyncMock()
        mock_srv.get_available_widgets = MagicMock(return_value=[{"type": "mock"}])
        yield mock_srv


@pytest.fixture
def mock_widget_service():
    with patch(
        "app.domains.analytics.services.widget_data_service.widget_data_service",
    ) as mock_srv:
        mock_srv.get_executive_summary = AsyncMock()
        mock_srv.get_active_users_widget = AsyncMock()
        mock_srv.get_sessions_widget = AsyncMock()
        mock_srv.get_bandwidth_widget = AsyncMock()
        mock_srv.get_auth_stats_widget = AsyncMock()
        mock_srv.get_global_resource_trends = AsyncMock()
        mock_srv.get_traffic_series_widget = AsyncMock()
        mock_srv.get_sessions_summary = AsyncMock()
        mock_srv.get_quick_stats = AsyncMock()
        mock_srv.get_alerts_feed = AsyncMock()
        mock_srv.get_system_health = AsyncMock()
        mock_srv.get_radius_accounting = AsyncMock()
        mock_srv.get_policy_compliance = AsyncMock()
        mock_srv.get_threat_intelligence = AsyncMock()
        yield mock_srv


@pytest.fixture
def mock_cache():
    with patch("app.core.cache.cache") as mock_c:
        mock_c.get = AsyncMock(return_value=None)
        mock_c.set = AsyncMock()
        yield mock_c


async def test_list_dashboards(auth_async_client: AsyncClient, mock_dashboard_service):
    mock_dashboard_service.get_user_dashboards.return_value = [
        MockDashboard(id=1, name="Main"),
    ]
    resp = await auth_async_client.get("/api/v1/dashboard/configs")
    assert resp.status_code == 200
    assert resp.json()["data"][0]["name"] == "Main"


async def test_get_dashboard(auth_async_client: AsyncClient, mock_dashboard_service):
    mock_dashboard_service.get_dashboard.return_value = MockDashboard(id=1, name="Main")
    resp = await auth_async_client.get("/api/v1/dashboard/configs/1")
    assert resp.status_code == 200
    assert resp.json()["data"]["name"] == "Main"


async def test_get_dashboard_not_found(
    auth_async_client: AsyncClient,
    mock_dashboard_service,
):
    mock_dashboard_service.get_dashboard.return_value = None
    resp = await auth_async_client.get("/api/v1/dashboard/configs/99")
    assert resp.status_code == 404


async def test_create_dashboard(auth_async_client: AsyncClient, mock_dashboard_service):
    mock_dashboard_service.create_dashboard.return_value = MockDashboard(
        id=1,
        name="New",
    )
    payload = {"name": "New", "is_default": True}
    resp = await auth_async_client.post("/api/v1/dashboard/configs", json=payload)
    assert resp.status_code == 201
    assert resp.json()["data"]["name"] == "New"


async def test_update_dashboard(auth_async_client: AsyncClient, mock_dashboard_service):
    mock_dashboard_service.update_dashboard.return_value = MockDashboard(
        id=1,
        name="Updated",
    )
    payload = {"name": "Updated"}
    resp = await auth_async_client.put("/api/v1/dashboard/configs/1", json=payload)
    assert resp.status_code == 200
    assert resp.json()["data"]["id"] == 1


async def test_update_dashboard_not_found(
    auth_async_client: AsyncClient,
    mock_dashboard_service,
):
    mock_dashboard_service.update_dashboard.return_value = None
    resp = await auth_async_client.put(
        "/api/v1/dashboard/configs/99",
        json={"name": "x"},
    )
    assert resp.status_code == 404


async def test_delete_dashboard(auth_async_client: AsyncClient, mock_dashboard_service):
    mock_dashboard_service.delete_dashboard.return_value = True
    resp = await auth_async_client.delete("/api/v1/dashboard/configs/1")
    assert resp.status_code == 200


async def test_delete_dashboard_not_found(
    auth_async_client: AsyncClient,
    mock_dashboard_service,
):
    mock_dashboard_service.delete_dashboard.return_value = False
    resp = await auth_async_client.delete("/api/v1/dashboard/configs/99")
    assert resp.status_code == 404


async def test_get_widget_types(auth_async_client: AsyncClient, mock_dashboard_service):
    resp = await auth_async_client.get("/api/v1/dashboard/widgets")
    assert resp.status_code == 200
    assert len(resp.json()["data"]) == 1


# Widget Data Tests...


async def test_get_executive_summary(
    auth_async_client: AsyncClient,
    mock_widget_service,
    mock_cache,
):
    mock_widget_service.get_executive_summary.return_value = MockWidgetData(
        value="Exec",
    )
    resp = await auth_async_client.get("/api/v1/dashboard/data/summary")
    assert resp.status_code == 200
    assert resp.json()["data"]["value"] == "Exec"


async def test_get_executive_summary_cached(
    auth_async_client: AsyncClient,
    mock_widget_service,
    mock_cache,
):
    mock_cache.get.return_value = {"value": "CachedExec"}
    resp = await auth_async_client.get("/api/v1/dashboard/data/summary")
    assert resp.status_code == 200
    assert resp.json()["data"]["value"] == "CachedExec"


async def test_get_executive_summary_error(
    auth_async_client: AsyncClient,
    mock_widget_service,
    mock_cache,
):
    mock_widget_service.get_executive_summary.side_effect = Exception("DB Error")
    resp = await auth_async_client.get("/api/v1/dashboard/data/summary")
    assert resp.status_code == 200
    assert resp.json()["data"] == {}


async def test_get_active_users(
    auth_async_client: AsyncClient,
    mock_widget_service,
    mock_cache,
):
    mock_widget_service.get_active_users_widget.return_value = MockWidgetData(
        value="Users",
    )
    resp = await auth_async_client.get("/api/v1/dashboard/data/active-users")
    assert resp.status_code == 200


async def test_get_sessions(
    auth_async_client: AsyncClient,
    mock_widget_service,
    mock_cache,
):
    mock_widget_service.get_sessions_widget.return_value = MockWidgetData(
        value="Sessions",
    )
    resp = await auth_async_client.get("/api/v1/dashboard/data/sessions")
    assert resp.status_code == 200


async def test_get_bandwidth(
    auth_async_client: AsyncClient,
    mock_widget_service,
    mock_cache,
):
    mock_widget_service.get_bandwidth_widget.return_value = MockWidgetData(value="BW")
    resp = await auth_async_client.get("/api/v1/dashboard/data/bandwidth")
    assert resp.status_code == 200


async def test_get_auth_stats(
    auth_async_client: AsyncClient,
    mock_widget_service,
    mock_cache,
):
    mock_widget_service.get_auth_stats_widget.return_value = MockWidgetData(
        value="Auth",
    )
    resp = await auth_async_client.get("/api/v1/dashboard/data/auth-stats")
    assert resp.status_code == 200


async def test_get_resource_trends(
    auth_async_client: AsyncClient,
    mock_widget_service,
    mock_cache,
):
    mock_widget_service.get_global_resource_trends.return_value = {"cpu": []}
    resp = await auth_async_client.get("/api/v1/dashboard/data/resource-trends")
    assert resp.status_code == 200


async def test_get_traffic(
    auth_async_client: AsyncClient,
    mock_widget_service,
    mock_cache,
):
    mock_widget_service.get_traffic_series_widget.return_value = MockWidgetData(
        value="Traffic",
    )
    resp = await auth_async_client.get("/api/v1/dashboard/data/traffic")
    assert resp.status_code == 200


async def test_get_sessions_summary(
    auth_async_client: AsyncClient,
    mock_widget_service,
    mock_cache,
):
    mock_widget_service.get_sessions_summary.return_value = {"total_active": 5}
    resp = await auth_async_client.get("/api/v1/dashboard/data/sessions-summary")
    assert resp.status_code == 200


async def test_get_quick_stats(
    auth_async_client: AsyncClient,
    mock_widget_service,
    mock_cache,
):
    mock_widget_service.get_quick_stats.return_value = {"stats": []}
    resp = await auth_async_client.get("/api/v1/dashboard/data/quick-stats")
    assert resp.status_code == 200


async def test_get_alerts_feed(
    auth_async_client: AsyncClient,
    mock_widget_service,
    mock_cache,
):
    mock_widget_service.get_alerts_feed.return_value = {"alerts": []}
    resp = await auth_async_client.get("/api/v1/dashboard/data/alerts-feed")
    assert resp.status_code == 200


async def test_get_system_health(
    auth_async_client: AsyncClient,
    mock_widget_service,
    mock_cache,
):
    mock_widget_service.get_system_health.return_value = {"healthScore": 100}
    resp = await auth_async_client.get("/api/v1/dashboard/data/system-health")
    assert resp.status_code == 200


async def test_get_radius_accounting(
    auth_async_client: AsyncClient,
    mock_widget_service,
    mock_cache,
):
    mock_widget_service.get_radius_accounting.return_value = {"activeSessions": 10}
    resp = await auth_async_client.get("/api/v1/dashboard/data/radius-accounting")
    assert resp.status_code == 200


async def test_get_policy_compliance(
    auth_async_client: AsyncClient,
    mock_widget_service,
    mock_cache,
):
    mock_widget_service.get_policy_compliance.return_value = {"compliant": 10}
    resp = await auth_async_client.get("/api/v1/dashboard/data/policy-compliance")
    assert resp.status_code == 200


async def test_get_threat_intelligence(
    auth_async_client: AsyncClient,
    mock_widget_service,
    mock_cache,
):
    mock_widget_service.get_threat_intelligence.return_value = {"riskScore": 0}
    resp = await auth_async_client.get("/api/v1/dashboard/data/threat-intelligence")
    assert resp.status_code == 200


async def test_get_threat_intelligence_error(
    auth_async_client: AsyncClient,
    mock_widget_service,
    mock_cache,
):
    mock_widget_service.get_threat_intelligence.side_effect = Exception("DB")
    resp = await auth_async_client.get("/api/v1/dashboard/data/threat-intelligence")
    assert resp.status_code == 200
    assert "riskScore" in resp.json()["data"]
