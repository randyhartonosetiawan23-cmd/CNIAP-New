from typing import TYPE_CHECKING
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.ai.schemas import ForecastMetric
from app.domains.ai.services.forecasting_service import forecasting_service

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession


@pytest.mark.asyncio
async def test_get_active_users_forecast_success(db_session: AsyncSession):
    """Test active users forecast with mocked DB results."""
    # Mocking DB session.execute for three queries (current, prev, peak)
    mock_result_current = MagicMock()
    mock_result_current.scalar.return_value = 100

    mock_result_prev = MagicMock()
    mock_result_prev.scalar.return_value = 80

    mock_result_peak = MagicMock()
    mock_result_peak.scalar.return_value = 120

    db_session.execute = AsyncMock(
        side_effect=[mock_result_current, mock_result_prev, mock_result_peak],
    )

    metric = await forecasting_service._get_active_users_forecast(db_session)

    assert metric.metric_name == "Active Users"
    assert metric.current_value == 100
    assert metric.predicted_value == 125  # 100 * (1 + 25%)
    assert metric.trend_percentage == 25.0
    assert metric.is_growth is True


@pytest.mark.asyncio
async def test_get_active_users_forecast_error(db_session: AsyncSession):
    """Test error handling in active users forecast."""
    db_session.execute = AsyncMock(side_effect=Exception("DB Error"))

    metric = await forecasting_service._get_active_users_forecast(db_session)
    assert metric.current_value == 0
    assert metric.predicted_value == 0


@pytest.mark.asyncio
async def test_get_incident_forecast_via_zabbix():
    """Test incident forecast using Zabbix mock."""
    from app.domains.observability.services.zabbix_service import zabbix_client

    with patch.object(zabbix_client, "get_problems", new_callable=AsyncMock) as m_z:
        m_z.return_value = [{"eventid": "1"}, {"eventid": "2"}]  # 2 problems

        metric = await forecasting_service._get_incident_forecast(None)
        assert metric.metric_name == "Incident Rate"
        assert metric.current_value == 2
        assert metric.average_value == 5  # Baseline
        assert metric.trend_percentage == -60.0  # ((2-5)/5)*100
        assert metric.is_growth is False


@pytest.mark.asyncio
async def test_get_storage_forecast_success(db_session: AsyncSession):
    """Test storage forecast with Zabbix and DB fallback."""
    from app.domains.observability.services.zabbix_service import zabbix_client

    # Case 1: Zabbix has data
    with (
        patch.object(zabbix_client, "get_hosts", new_callable=AsyncMock) as m_hosts,
        patch.object(zabbix_client, "get_items", new_callable=AsyncMock) as m_items,
    ):
        m_hosts.return_value = [{"hostid": "1001"}]
        m_items.return_value = [
            {"key_": "vfs.fs.size[/,total]", "lastvalue": str(20 * 1e12)},  # 20 TB
            {"key_": "vfs.fs.size[/,used]", "lastvalue": str(10 * 1e12)},  # 10 TB
        ]

        metric = await forecasting_service._get_storage_forecast(db_session)
        assert metric.current_value == 10.0
        assert metric.predicted_value == 10.5  # 10 * 1.05


@pytest.mark.asyncio
async def test_get_growth_forecast_integration():
    """Test main get_growth_forecast orchestrator."""
    with (
        patch(
            "app.domains.analytics.services.analytics_service.analytics_service.get_capacity_forecast",
            new_callable=AsyncMock,
        ) as m_cap,
        patch.object(
            forecasting_service,
            "_get_active_users_forecast",
            new_callable=AsyncMock,
        ) as m_users,
        patch.object(
            forecasting_service,
            "_get_storage_forecast",
            new_callable=AsyncMock,
        ) as m_storage,
        patch.object(
            forecasting_service,
            "_get_incident_forecast",
            new_callable=AsyncMock,
        ) as m_inc,
    ):
        # Use a mock context manager for AsyncSessionLocal
        mock_session = AsyncMock()
        mock_cm = MagicMock()
        mock_cm.__aenter__.return_value = mock_session

        with patch("app.db.session.AsyncSessionLocal", return_value=mock_cm):
            m_cap.return_value = {
                "forecast_next_30_days": [
                    {"predicted_mb": 1000 * 24 * 3600 / 8},  # Results in 1 Gbps
                    {"predicted_mb": 1100 * 24 * 3600 / 8},  # Results in 1.1 Gbps
                ],
            }
            m_users.return_value = ForecastMetric(
                metric_name="Active Users",
                current_value=10,
                predicted_value=11,
                trend_percentage=10,
                is_growth=True,
            )
            m_storage.return_value = ForecastMetric(
                metric_name="Storage",
                current_value=5,
                predicted_value=5.5,
                trend_percentage=10,
                is_growth=True,
            )
            m_inc.return_value = ForecastMetric(
                metric_name="Incidents",
                current_value=2,
                predicted_value=1,
                trend_percentage=-50,
                is_growth=False,
            )

            metrics = await forecasting_service.get_growth_forecast()

            assert len(metrics) == 4
            assert metrics[0].metric_name == "Bandwidth Utilization (Daily Avg)"
            assert metrics[0].current_value == 1.0
            assert metrics[0].predicted_value == 1.1
