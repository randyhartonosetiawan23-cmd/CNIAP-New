from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.analytics.services.analytics_service import AnalyticsService
from app.domains.observability.services.zabbix_service import ZabbixClient


@pytest.fixture
def analytics_service():
    return AnalyticsService()


@pytest.fixture
def zabbix_service():
    return ZabbixClient(url="http://mock", user="Admin", password="zabbix")


@pytest.fixture
def mock_session():
    session = AsyncMock()
    mock_res = MagicMock()
    mock_res.scalars.return_value.all.return_value = []
    session.execute.return_value = mock_res
    return session


# =============================================================================
# ANALYTICS CORE (EVENTS & TRENDS)
# =============================================================================
class TestAnalyticsCoreEvents:
    @pytest.mark.asyncio
    async def test_log_event_lifecycle(self, analytics_service, mock_session):
        with patch(
            "app.domains.analytics.services.analytics_service.UserSessionEvent",
        ) as MockEvent:
            MockEvent.return_value.username = "test.user"
            event = await analytics_service.log_event(
                mock_session,
                username="test.user",
                event_type="LOGIN",
                message="OK",
            )
            assert event.username == "test.user"
            mock_session.commit.assert_called_once()

    @pytest.mark.asyncio
    async def test_get_usage_trends_success(self, analytics_service, mock_session):
        mock_row = MagicMock(sessions=10, upload_bytes=1000, download_bytes=2000)
        # Fix: add period_date for some logic that might need it
        from datetime import datetime

        mock_row.period_date = datetime.now()
        mock_res = MagicMock()
        mock_res.all.return_value = [mock_row]
        session_res = MagicMock()
        session_res.all.return_value = [mock_row]
        mock_session.execute.return_value = session_res
        trends = await analytics_service.get_usage_trends(mock_session, period="day")
        assert len(trends) == 1


# =============================================================================
# DASHBOARD MANAGEMENT
# =============================================================================
class TestAnalyticsDashboard:
    @pytest.mark.asyncio
    async def test_create_dashboard_success(self, mock_session):
        from app.domains.analytics.services.dashboard_service import dashboard_service

        # Fix: Patch select AND DashboardConfig to avoid ArgumentError
        with (
            patch("app.domains.analytics.services.dashboard_service.select"),
            patch(
                "app.domains.analytics.services.dashboard_service.DashboardConfig",
            ) as MockConfig,
        ):
            MockConfig.return_value.name = "My Dash"
            mock_res = MagicMock()
            mock_res.scalar_one_or_none.return_value = None
            mock_session.execute.return_value = mock_res
            dash = await dashboard_service.create_dashboard(
                mock_session,
                user_id=1,
                name="My Dash",
            )
            assert dash.name == "My Dash"


# =============================================================================
# ZABBIX INTEGRATION
# =============================================================================
class TestAnalyticsZabbix:
    @pytest.mark.asyncio
    async def test_zabbix_get_host_by_ip(self, zabbix_service):
        with patch.object(zabbix_service, "_call") as mock_call:
            mock_call.return_value = [{"hostid": "10084", "host": "srv1"}]
            result = await zabbix_service.get_host_by_ip("1.2.3.4")
            assert result["hostid"] == "10084"
