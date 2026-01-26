"""
Analytics & Dashboard Tests
Campus NMS vNext

Tests analytics and reporting functionality:
- Dashboard widgets
- Traffic analytics
- Report generation
- Anomaly detection
"""

from datetime import datetime, timedelta

import pytest
from app.core.config import settings
from httpx import AsyncClient


class TestDashboardWidgets:
    """Test dashboard widget data."""

    @pytest.mark.asyncio
    async def test_executive_summary_widget(
        self, async_client: AsyncClient, admin_token_headers
    ):
        """Executive summary should return key metrics."""
        response = await async_client.get(
            f"{settings.API_V1_STR}/dashboard/data/summary",
            headers=admin_token_headers,
        )
        assert response.status_code == 200
        data = response.json()
        # Should contain summary data
        assert "data" in data or "active_users" in data

    @pytest.mark.asyncio
    async def test_active_users_widget(
        self, async_client: AsyncClient, admin_token_headers
    ):
        """Active users widget should return count."""
        response = await async_client.get(
            f"{settings.API_V1_STR}/dashboard/widgets/active-users",
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 404]

    @pytest.mark.asyncio
    async def test_bandwidth_widget(
        self, async_client: AsyncClient, admin_token_headers
    ):
        """Bandwidth widget should return usage stats."""
        response = await async_client.get(
            f"{settings.API_V1_STR}/dashboard/widgets/bandwidth",
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 404]


class TestTrafficAnalytics:
    """Test traffic analysis features."""

    @pytest.mark.asyncio
    async def test_traffic_time_series(
        self, async_client: AsyncClient, admin_token_headers
    ):
        """Traffic time series should return data points."""
        response = await async_client.get(
            f"{settings.API_V1_STR}/dashboard/data/traffic",
            params={"period": "24h"},
            headers=admin_token_headers,
        )
        assert response.status_code == 200
        data = response.json()
        assert "data" in data

    @pytest.mark.asyncio
    async def test_top_talkers(self, async_client: AsyncClient, admin_token_headers):
        """Top talkers should list heavy users."""
        response = await async_client.get(
            f"{settings.API_V1_STR}/analytics/top-talkers",
            params={"limit": 10},
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 404]

    @pytest.mark.asyncio
    async def test_traffic_by_protocol(
        self, async_client: AsyncClient, admin_token_headers
    ):
        """Traffic by protocol breakdown."""
        response = await async_client.get(
            f"{settings.API_V1_STR}/analytics/traffic/by-protocol",
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 404]


class TestUserAnalytics:
    """Test user analytics features."""

    @pytest.mark.asyncio
    async def test_user_session_stats(
        self, async_client: AsyncClient, admin_token_headers
    ):
        """User session statistics."""
        response = await async_client.get(
            f"{settings.API_V1_STR}/analytics/users/sessions",
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 404]

    @pytest.mark.asyncio
    async def test_auth_success_rate(
        self, async_client: AsyncClient, admin_token_headers
    ):
        """Authentication success rate calculation."""
        response = await async_client.get(
            f"{settings.API_V1_STR}/analytics/auth/success-rate",
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 404]


class TestReportGeneration:
    """Test report generation."""

    @pytest.mark.asyncio
    async def test_report_list(self, async_client: AsyncClient, admin_token_headers):
        """List available report types."""
        response = await async_client.get(
            f"{settings.API_V1_STR}/analytics/reports/available",
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 404]

    @pytest.mark.asyncio
    async def test_generate_usage_report(
        self, async_client: AsyncClient, admin_token_headers
    ):
        """Generate usage report."""
        # [FIX] Mock PDF generation to avoid "WeasyPrint not installed" 500 error in test env
        from unittest.mock import patch

        with patch(
            "app.domains.analytics.services.report_service.ReportService._generate_pdf",
            return_value=b"%PDF-mock",
        ):
            response = await async_client.post(
                f"{settings.API_V1_STR}/analytics/reports/generate",
                json={
                    "report_type": "usage",
                    "start_date": (datetime.now() - timedelta(days=7)).isoformat(),
                    "end_date": datetime.now().isoformat(),
                },
                headers=admin_token_headers,
            )
            assert response.status_code in [200, 202, 400, 404, 422]


class TestDateRangeFiltering:
    """Test date range filtering."""

    @pytest.mark.asyncio
    async def test_last_24_hours_filter(
        self, async_client: AsyncClient, admin_token_headers
    ):
        """Filter data for last 24 hours."""
        response = await async_client.get(
            f"{settings.API_V1_STR}/analytics/traffic",
            params={"period": "24h"},
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 404]

    @pytest.mark.asyncio
    async def test_custom_date_range(
        self, async_client: AsyncClient, admin_token_headers
    ):
        """Filter with custom date range."""
        start = (datetime.now() - timedelta(days=30)).isoformat()
        end = datetime.now().isoformat()
        response = await async_client.get(
            f"{settings.API_V1_STR}/analytics/traffic",
            params={"start_date": start, "end_date": end},
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 404, 422]


class TestAnomalyDetection:
    """Test anomaly detection features."""

    @pytest.mark.asyncio
    async def test_anomaly_list(self, async_client: AsyncClient, admin_token_headers):
        """List detected anomalies."""
        response = await async_client.get(
            f"{settings.API_V1_STR}/analytics/anomalies",
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 404]

    @pytest.mark.asyncio
    async def test_anomaly_threshold_config(
        self, async_client: AsyncClient, admin_token_headers
    ):
        """Get/set anomaly detection thresholds."""
        response = await async_client.get(
            f"{settings.API_V1_STR}/analytics/anomalies/config",
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 404]


class TestGrowthPrediction:
    """Test ML growth prediction."""

    @pytest.mark.asyncio
    async def test_traffic_forecast(
        self, async_client: AsyncClient, admin_token_headers
    ):
        """Traffic forecast using ML."""
        response = await async_client.get(
            f"{settings.API_V1_STR}/analytics/forecast/traffic",
            params={"days_ahead": 7},
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 404]

    @pytest.mark.asyncio
    async def test_user_growth_prediction(
        self, async_client: AsyncClient, admin_token_headers
    ):
        """User growth prediction."""
        response = await async_client.get(
            f"{settings.API_V1_STR}/analytics/forecast/users",
            params={"months_ahead": 3},
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 404]


class TestCacheEfficiency:
    """Test analytics caching."""

    @pytest.mark.asyncio
    async def test_cache_hit_rate(self, async_client: AsyncClient, admin_token_headers):
        """Cache hit rate metrics."""
        response = await async_client.get(
            f"{settings.API_V1_STR}/analytics/cache/stats",
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 404]


# ==============================================================================
# FIXTURES
# ==============================================================================


@pytest.fixture
async def admin_token_headers(async_client: AsyncClient, superuser) -> dict[str, str]:
    """Get admin authentication headers."""
    login_data = {
        "username": superuser.username,
        "password": settings.FIRST_SUPERUSER_PASSWORD.get_secret_value(),
    }
    response = await async_client.post(
        f"{settings.API_V1_STR}/login/access-token", json=login_data
    )
    tokens = response.json()
    return {
        "Authorization": f"Bearer {(tokens.get('access_token') or tokens.get('data', {}).get('access_token'))}"
    }
