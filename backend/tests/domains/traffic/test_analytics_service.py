from datetime import UTC, datetime
from typing import TYPE_CHECKING

import pytest
from app.domains.traffic.models.dns_logs import DNSTopDomainsHourly
from app.domains.traffic.models.flow_logs import NetFlowLog
from app.domains.traffic.services.analytics_service import traffic_service
from sqlalchemy import text

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession


@pytest.mark.asyncio
async def test_traffic_analytics_summary_empty(db_session: AsyncSession):
    """Test summary with empty database."""
    summary = await traffic_service.get_summary(db_session)
    assert summary.total_traffic_bytes == 0
    assert summary.active_users == 0
    assert summary.top_domains == []
    assert summary.top_talkers == []


@pytest.mark.asyncio
async def test_top_domains(db_session: AsyncSession):
    """Test top domains retrieval."""
    # Add dummy data
    log = DNSTopDomainsHourly(
        domain="google.com",
        category="Search",
        hit_count=100,
        unique_clients=5,
        bytes_estimate=1024,
        hour=datetime.now(UTC),
    )
    db_session.add(log)
    await db_session.commit()

    domains = await traffic_service.get_top_domains(db_session)
    assert len(domains) == 1
    assert domains[0].domain == "google.com"
    assert domains[0].hits == 100


@pytest.mark.asyncio
async def test_top_talkers_and_chart(db_session: AsyncSession):
    """Test top talkers and traffic chart with radacct data."""
    # Ensure radacct table exists (preloaded in conftest)
    # RadAcct is usually created in Radius tests, let's manually insert here for isolation
    # Note: Using RAW SQL here to reach coverage in text() queries
    await db_session.execute(
        text("""
        INSERT INTO radacct (acctsessionid, acctuniqueid, nasipaddress, acctstarttime, username, framedipaddress, callingstationid, calledstationid, acctinputoctets, acctoutputoctets)
        VALUES ('session123', 'unique123', '1.1.1.1', NOW(), 'user1', '1.1.1.1', 'AA:BB:CC:DD:EE:FF', 'SSID-Test', 1000, 2000)
    """),
    )
    await db_session.commit()

    talkers = await traffic_service.get_top_talkers(db_session)
    assert len(talkers) == 1
    assert talkers[0].username == "user1"
    assert talkers[0].bytes_total == 3000

    chart = await traffic_service.get_traffic_chart(db_session)
    assert len(chart) == 1
    assert chart[0]["in"] == 1000
    assert chart[0]["out"] == 2000


@pytest.mark.asyncio
async def test_recent_flows(db_session: AsyncSession):
    """Test fetching recent NetFlow logs."""
    flow = NetFlowLog(
        src_ip="10.0.0.1",
        src_port=1234,
        dst_ip="8.8.8.8",
        dst_port=53,
        protocol=17,
        bytes=64,
        packets=1,
        timestamp=datetime.now(UTC),
    )
    db_session.add(flow)
    await db_session.commit()

    flows = await traffic_service.get_recent_flows(db_session)
    assert len(flows) == 1
    assert flows[0].src_ip == "10.0.0.1"


@pytest.mark.asyncio
async def test_analytics_service_error_handling(db_session: AsyncSession):
    """Test error handling in service methods."""
    from unittest.mock import patch

    with patch.object(db_session, "execute", side_effect=Exception("DB Error")):
        # top_domains
        domains = await traffic_service.get_top_domains(db_session)
        assert domains == []

        # top_talkers
        talkers = await traffic_service.get_top_talkers(db_session)
        assert talkers == []

        # flows
        flows = await traffic_service.get_recent_flows(db_session)
        assert flows == []

        # chart
        chart = await traffic_service.get_traffic_chart(db_session)
        assert chart == []
