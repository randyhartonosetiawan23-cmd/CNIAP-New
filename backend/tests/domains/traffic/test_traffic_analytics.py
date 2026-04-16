from datetime import UTC, datetime
from unittest import mock

import pytest
from app.domains.traffic.schemas import TopDomainMetric, TopTalkerMetric
from app.domains.traffic.services.analytics_service import TrafficAnalyticsService


@pytest.fixture
def traffic_service():
    return TrafficAnalyticsService()


@pytest.mark.asyncio
async def test_get_summary(traffic_service):
    """Test get_summary aggregates data correctly."""
    mock_session = mock.AsyncMock()

    # Mock top domains
    with (
        mock.patch.object(traffic_service, "get_top_domains") as mock_domains,
        mock.patch.object(traffic_service, "get_top_talkers") as mock_talkers,
    ):
        domain_metric = TopDomainMetric(
            domain="test.com",
            category="Test",
            hits=10,
            bytes=1000,
            users_count=5,
        )
        talker_metric = TopTalkerMetric(
            ip="1.2.3.4",
            username="u1",
            mac="aa:bb:cc",
            bytes_total=500,
        )

        mock_domains.return_value = [domain_metric]
        mock_talkers.return_value = [talker_metric]

        summary = await traffic_service.get_summary(mock_session, 24)

        assert summary.total_traffic_bytes == 1000
        assert summary.active_users == 5

        assert summary.top_domains == [domain_metric]
        assert summary.top_talkers == [talker_metric]


@pytest.mark.asyncio
async def test_get_top_domains(traffic_service):
    """Test get_top_domains query execution."""
    mock_session = mock.AsyncMock()

    mock_row = mock.Mock()
    mock_row.domain = "google.com"
    mock_row.category = "Search"
    mock_row.total_hits = 100
    mock_row.total_users = 10
    mock_row.total_bytes = 5000

    mock_result = mock.Mock()
    mock_result.all.return_value = [mock_row]
    mock_session.execute.return_value = mock_result

    domains = await traffic_service.get_top_domains(mock_session)

    assert len(domains) == 1
    assert domains[0].domain == "google.com"
    assert domains[0].hits == 100
    mock_session.execute.assert_called_once()


@pytest.mark.asyncio
async def test_get_top_talkers(traffic_service):
    """Test get_top_talkers raw SQL execution."""
    mock_session = mock.AsyncMock()

    mock_row = mock.Mock()
    mock_row.ip = "192.168.1.5"
    mock_row.username = "user1"
    mock_row.mac = "AA:BB:CC:DD:EE:FF"
    mock_row.bytes_total = 1024 * 1024

    mock_result = mock.Mock()
    mock_result.all.return_value = [mock_row]
    mock_session.execute.return_value = mock_result

    talkers = await traffic_service.get_top_talkers(mock_session)

    assert len(talkers) == 1
    assert talkers[0].username == "user1"
    assert talkers[0].bytes_total == 1048576


@pytest.mark.asyncio
async def test_get_recent_flows(traffic_service):
    """Test get_recent_flows execution."""
    mock_session = mock.AsyncMock()
    mock_result = mock.Mock()
    mock_row = mock.Mock()

    mock_result.scalars.return_value.all.return_value = [mock_row]
    mock_session.execute.return_value = mock_result

    flows = await traffic_service.get_recent_flows(mock_session)
    assert len(flows) == 1
    mock_session.execute.assert_called_once()


@pytest.mark.asyncio
async def test_get_traffic_chart(traffic_service):
    """Test get_traffic_chart execution."""
    mock_session = mock.AsyncMock()
    mock_result = mock.Mock()
    mock_row = mock.Mock()
    mock_row.time_bucket = datetime(2026, 1, 1, 12, 0, tzinfo=UTC)
    mock_row.in_bytes = 1000
    mock_row.out_bytes = 500

    mock_result.all.return_value = [mock_row]
    mock_session.execute.return_value = mock_result

    chart = await traffic_service.get_traffic_chart(mock_session)
    assert len(chart) == 1
    assert chart[0]["time"] == "12:00"
    assert chart[0]["in"] == 1000
    mock_session.execute.assert_called_once()


@pytest.mark.asyncio
async def test_top_domains_error(traffic_service):
    """Test error handling in get_top_domains."""
    mock_session = mock.AsyncMock()
    mock_session.execute.side_effect = Exception("DB Error")

    domains = await traffic_service.get_top_domains(mock_session)
    assert domains == []


@pytest.mark.asyncio
async def test_top_talkers_error(traffic_service):
    """Test error handling in get_top_talkers."""
    mock_session = mock.AsyncMock()
    mock_session.execute.side_effect = Exception("DB Error")

    talkers = await traffic_service.get_top_talkers(mock_session)
    assert talkers == []
