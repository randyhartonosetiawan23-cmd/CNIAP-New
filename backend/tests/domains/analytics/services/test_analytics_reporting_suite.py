from datetime import datetime
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.analytics.schemas.report_schema import (
    ReportFormat,
    ReportRequest,
    ReportType,
)
from app.domains.analytics.services.report_service import ReportService


@pytest.fixture
def report_service():
    return ReportService()


@pytest.fixture
def mock_session():
    return AsyncMock()


# =============================================================================
# REPORT GENERATION (PDF/CSV)
# =============================================================================
class TestAnalyticsReports:
    @pytest.mark.asyncio
    async def test_generate_usage_csv_success(self, report_service, mock_session):
        with patch.object(
            report_service,
            "_fetch_usage_data",
            new_callable=AsyncMock,
        ) as m:
            m.return_value = [{"username": "u1", "total_mb": 100}]
            req = ReportRequest(
                report_type=ReportType.USAGE,
                start_date=datetime.now(),
                end_date=datetime.now(),
                format=ReportFormat.CSV,
            )
            res = await report_service.generate_report(mock_session, req)
            assert res.content_type == "text/csv"
            assert b"u1" in res.data

    @pytest.mark.asyncio
    async def test_sla_data_fetch(self, report_service, mock_session):
        mock_result1 = MagicMock()
        mock_result1.scalar.return_value = 100
        # side_effect for multiple queries if needed, but here simple
        mock_session.execute.return_value = mock_result1
        with patch(
            "app.domains.observability.services.zabbix_service.zabbix_service",
        ) as mock_z:
            mock_z.client.get_sla_report = AsyncMock(
                return_value={"availability": 99.9},
            )
            data = await report_service._fetch_sla_data(
                mock_session,
                datetime.now(),
                datetime.now(),
            )
            assert data["uptime_percent"] == 99.9


# =============================================================================
# WIDGET DATA RESOLUTION
# =============================================================================
class TestAnalyticsWidgets:
    @pytest.mark.asyncio
    async def test_active_users_widget_caching(self, mock_session):
        from app.domains.analytics.services.widget_data_service import (
            widget_data_service,
        )

        with patch("app.core.cache.cache.get", new_callable=AsyncMock) as mock_get:
            mock_get.return_value = {
                "current_active": 50,
                "peak_today": 60,
                "avg_today": 40.0,
                "change_percent": 0.0,
            }
            res = await widget_data_service.get_active_users_widget(mock_session)
            assert res.current_active == 50
