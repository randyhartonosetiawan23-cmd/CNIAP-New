from typing import TYPE_CHECKING
from unittest import mock

import pytest

if TYPE_CHECKING:
    from httpx import AsyncClient


@pytest.mark.asyncio
async def test_get_executive_summary(auth_async_client: AsyncClient):
    """
    Test the executive summary endpoint.
    Should return standardized keys for the dashboard.
    """
    mock_data = {
        "active_alerts": 5,
        "online_devices": 42,
        "active_sessions": 120,
        "security_score": 95,
        "system_health": "healthy",
    }

    # Helper to mock Pydantic model behavior
    class MockModel:
        def model_dump(self):
            return mock_data

    # [FIX] Mock the Correct Service (WidgetDataService, not DashboardService)
    # The endpoint calls widget_data_service.get_executive_summary
    with mock.patch(
        "app.domains.analytics.services.widget_data_service.widget_data_service",
    ) as mock_service:
        # Use AsyncMock returning an object with model_dump()
        mock_service.get_executive_summary = mock.AsyncMock(return_value=MockModel())

        response = await auth_async_client.get("/api/v1/dashboard/data/summary")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "success"
        assert "data" in data
        assert data["data"] == mock_data


@pytest.mark.asyncio
async def test_get_active_users_widget(auth_async_client: AsyncClient):
    """Test active users widget data."""
    mock_users = {"count": 100, "trend": 5}

    class MockModel:
        def model_dump(self):
            return mock_users

    with mock.patch(
        "app.domains.analytics.services.widget_data_service.widget_data_service",
    ) as mock_service:
        mock_service.get_active_users_widget = mock.AsyncMock(return_value=MockModel())

        response = await auth_async_client.get("/api/v1/dashboard/data/active-users")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "success"
        assert data["data"] == mock_users


@pytest.mark.asyncio
async def test_get_sessions_widget(auth_async_client: AsyncClient):
    """Test sessions widget data."""
    mock_sessions = {"active": 50, "peak": 60}

    class MockModel:
        def model_dump(self):
            return mock_sessions

    with mock.patch(
        "app.domains.analytics.services.widget_data_service.widget_data_service",
    ) as mock_service:
        mock_service.get_sessions_widget = mock.AsyncMock(return_value=MockModel())

        response = await auth_async_client.get("/api/v1/dashboard/data/sessions")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "success"


@pytest.mark.asyncio
async def test_get_traffic_widget(auth_async_client: AsyncClient):
    """Test traffic widget data."""
    mock_traffic = {"upload": [], "download": []}

    class MockModel:
        def model_dump(self):
            return mock_traffic

    with mock.patch(
        "app.domains.analytics.services.widget_data_service.widget_data_service",
    ) as mock_service:
        # Correct method name: get_traffic_series_widget
        mock_service.get_traffic_series_widget = mock.AsyncMock(
            return_value=MockModel(),
        )

        response = await auth_async_client.get("/api/v1/dashboard/data/traffic")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "success"


@pytest.mark.asyncio
async def test_get_resource_trends(auth_async_client: AsyncClient):
    """Test resource trends widget."""
    mock_resources = {"cpu": [], "memory": []}
    # get_global_resource_trends returns a dict directly, NOT a model!
    # Check services/widget_data_service.py:336 -> return data (dict)
    # BUT wait, endpoint logic:
    # dashboard.py:434: data = await widget_data_service.get_global_resource_trends(session)
    # Then: await cache.set(...)
    # return {"status": "success", "data": data}
    # It does NOT call .model_dump() for resource trends!

    with mock.patch(
        "app.domains.analytics.services.widget_data_service.widget_data_service",
    ) as mock_service:
        # Correct method name: get_global_resource_trends
        # This one returns a dict directly
        mock_service.get_global_resource_trends = mock.AsyncMock(
            return_value=mock_resources,
        )

        response = await auth_async_client.get("/api/v1/dashboard/data/resource-trends")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "success"
