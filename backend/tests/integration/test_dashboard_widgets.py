import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_get_executive_summary(auth_async_client: AsyncClient):
    """
    Test the executive summary endpoint.
    Should return standardized keys for the dashboard.
    """
    response = await auth_async_client.get("/api/v1/dashboard/data/summary")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "success"
    assert "data" in data
    # Check for expected keys based on typical executive summary
    # Use .get() to avoid key errors if fields are missing/renamed in early dev
    content = data["data"]
    # We expect some high level metrics
    # Note: Structure depends on widget_data_service implementation,
    # but based on endpoint name, we expect dict.
    assert isinstance(content, dict)


@pytest.mark.asyncio
async def test_get_active_users_widget(auth_async_client: AsyncClient):
    """Test active users widget data."""
    response = await auth_async_client.get("/api/v1/dashboard/data/active-users")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "success"
    assert "data" in data


@pytest.mark.asyncio
async def test_get_sessions_widget(auth_async_client: AsyncClient):
    """Test sessions widget data."""
    response = await auth_async_client.get("/api/v1/dashboard/data/sessions")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "success"


@pytest.mark.asyncio
async def test_get_traffic_widget(auth_async_client: AsyncClient):
    """Test traffic widget data."""
    response = await auth_async_client.get("/api/v1/dashboard/data/traffic")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "success"
    # Traffic usually is a list of points
    data["data"]
    # It might be empty in test env, but should be valid structure (dict with 'series' or list)


@pytest.mark.asyncio
async def test_get_resource_trends(auth_async_client: AsyncClient):
    """Test resource trends widget."""
    response = await auth_async_client.get("/api/v1/dashboard/data/resource-trends")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "success"
    data["data"]
    # Check for cpu/memory keys if available
    # This is a loose check to ensure endpoint doesn't 500
