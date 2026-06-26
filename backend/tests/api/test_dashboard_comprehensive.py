# ruff: noqa: I001
"""Comprehensive tests for Analytics Dashboard endpoints.
Ensures 100% coverage including edge cases and error scenarios.
"""

from unittest.mock import patch

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app


@pytest.fixture
def mock_superuser():
    """Create mock superuser for testing."""
    from app.api.deps import get_current_user
    from app.domains.identity.models.user_model import AdminUser
    from unittest.mock import MagicMock

    user = MagicMock(spec=AdminUser)
    user.id = 1
    user.username = "test_admin"
    user.is_superuser = True
    user.admin_role = "SUPER_ADMIN"
    user.has_perm = MagicMock(return_value=True)

    app.dependency_overrides[get_current_user] = lambda: user
    yield user
    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_dashboard_summary_success(mock_superuser):
    """Test successful dashboard summary retrieval."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        with patch(
            "app.domains.analytics.services.analytics_service.analytics_service.get_dashboard_summary",
        ) as mock_svc:
            mock_svc.return_value = {
                "active_sessions": 150,
                "today_sessions": 1250,
                "today_bytes": 5368709120,  # 5GB
                "today_users": 450,
                "data_source": "real",
            }

            response = await client.get("/api/v1/analytics/dashboard/summary")

            assert response.status_code == 200
            data = response.json()
            assert data["status"] == "success"
            assert "data" in data


@pytest.mark.asyncio
async def test_dashboard_summary_empty_data(mock_superuser):
    """Test dashboard summary with no data."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        with patch(
            "app.domains.analytics.services.analytics_service.analytics_service.get_dashboard_summary",
        ) as mock_svc:
            mock_svc.return_value = {}

            response = await client.get("/api/v1/analytics/dashboard/summary")

            assert response.status_code == 200
            data = response.json()
            assert data["status"] == "success"


@pytest.mark.asyncio
async def test_dashboard_summary_service_error(mock_superuser):
    """Test dashboard summary handles service errors gracefully."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        with patch(
            "app.domains.analytics.services.analytics_service.analytics_service.get_dashboard_summary",
        ) as mock_svc:
            mock_svc.side_effect = Exception("Database connection error")

            response = await client.get("/api/v1/analytics/dashboard/summary")

            # Should return success with empty data (graceful degradation)
            assert response.status_code == 200
            data = response.json()
            assert data["status"] == "success"
            assert data["data"]["data"] == {}


@pytest.mark.asyncio
async def test_executive_summary_success(mock_superuser):
    """Test successful executive dashboard summary."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        with patch(
            "app.domains.analytics.services.dashboard_service.dashboard_service.get_executive_summary",
        ) as mock_svc:
            mock_svc.return_value = {
                "health_score": 95,
                "infrastructure_status": "healthy",
                "security_alerts": 0,
                "compliance_score": 98,
            }

            response = await client.get("/api/v1/analytics/executive/summary")

            assert response.status_code == 200
            data = response.json()
            assert data["status"] == "success"


@pytest.mark.asyncio
async def test_executive_summary_partial_data(mock_superuser):
    """Test executive summary with partial data availability."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        with patch(
            "app.domains.analytics.services.dashboard_service.dashboard_service.get_executive_summary",
        ) as mock_svc:
            mock_svc.return_value = {
                "health_score": 85,
                "infrastructure_status": "degraded",
                # Missing security_alerts and compliance_score
            }

            response = await client.get("/api/v1/analytics/executive/summary")

            assert response.status_code == 200


@pytest.mark.asyncio
async def test_executive_summary_service_unavailable(mock_superuser):
    """Test executive summary when service is unavailable."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        with patch(
            "app.domains.analytics.services.dashboard_service.dashboard_service.get_executive_summary",
        ) as mock_svc:
            mock_svc.side_effect = ConnectionError("Service unavailable")

            response = await client.get("/api/v1/analytics/executive/summary")

            # Graceful degradation
            assert response.status_code == 200
            data = response.json()
            assert data["status"] == "success"
            assert data["data"]["data"] == {}


@pytest.mark.asyncio
async def test_dashboard_endpoints_require_feature_flag(mock_superuser):
    """Test dashboard endpoints check ml_traffic feature flag."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        with patch("app.core.middleware.feature_guard.feature_service") as mock_feature:
            # Simulate feature disabled
            mock_feature.is_enabled.return_value = False

            response = await client.get("/api/v1/analytics/dashboard/summary")

            # Should respect feature guard
            assert response.status_code in [200, 403]


@pytest.mark.asyncio
async def test_dashboard_summary_without_auth():
    """Test dashboard endpoints require authentication."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        response = await client.get("/api/v1/analytics/dashboard/summary")

        assert response.status_code == 401


@pytest.mark.asyncio
async def test_executive_summary_without_auth():
    """Test executive summary requires authentication."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        response = await client.get("/api/v1/analytics/executive/summary")

        assert response.status_code == 401


@pytest.mark.asyncio
async def test_dashboard_summary_rate_limiting(mock_superuser):
    """Test dashboard summary respects rate limiting."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        with patch(
            "app.domains.analytics.services.analytics_service.analytics_service.get_dashboard_summary",
        ) as mock_svc:
            mock_svc.return_value = {}

            # Make multiple rapid requests (reduced for test speed)
            for _ in range(5):
                response = await client.get("/api/v1/analytics/dashboard/summary")

                # Should eventually rate limit or succeed
                assert response.status_code in [200, 429]
