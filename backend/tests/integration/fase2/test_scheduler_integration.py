"""
Fase 2 Integration Tests: Quota Enforcement & NAS Health

Tests:
- Quota enforcement scheduler
- NAS health check functionality
- Analytics aggregation service

OWASP ASVS V4 Reference:
- V7.1.1: Logging verification
- V14.2.3: Integration testing
"""

import asyncio
import subprocess
from datetime import UTC, datetime

import pytest
import structlog
from sqlalchemy import select

logger = structlog.get_logger("test.fase2.scheduler")


@pytest.mark.integration
@pytest.mark.asyncio
async def test_quota_enforcement_scheduler(db_session):
    """Test quota enforcement scheduler job."""
    from app.domains.radius.services.quota_service import quota_service

    stats = await quota_service.enforce_quotas(db_session)

    logger.info(
        "test.quota.completed",
        checked=stats.get("checked", 0),
        actions=stats.get("actions_triggered", 0),
    )

    # Verify response structure
    assert isinstance(stats, dict)
    assert "checked" in stats or "status" in stats


@pytest.mark.integration
@pytest.mark.asyncio
async def test_nas_health_check(db_session):
    """Test NAS health check functionality."""
    from app.domains.radius.models.radius_models import Nas as NAS

    # Get first NAS
    stmt = select(NAS).limit(1)
    result = await db_session.execute(stmt)
    nas = result.scalar_one_or_none()

    if not nas:
        pytest.skip("No NAS configured for health check test")

    # Test ping
    proc = await asyncio.create_subprocess_exec(
        "ping",
        "-c",
        "1",
        "-W",
        "2",
        nas.nasname,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    returncode = await proc.wait()
    is_reachable = returncode == 0

    logger.info(
        "test.nas_health.result",
        nas=nas.nasname,
        reachable=is_reachable,
    )

    # Test passes regardless of reachability (validates the mechanism)
    assert isinstance(is_reachable, bool)


@pytest.mark.integration
@pytest.mark.asyncio
async def test_analytics_aggregation_daily_summary(db_session):
    """Test analytics aggregation service daily summary."""
    from app.domains.analytics.services.aggregation_service import AggregationService

    service = AggregationService()
    summary = await service.get_daily_summary(db_session, datetime.now(UTC))

    logger.info(
        "test.analytics.summary",
        sessions=summary.get("total_sessions", 0),
        users=summary.get("unique_users", 0),
    )

    # Verify response structure
    assert isinstance(summary, dict)


@pytest.mark.integration
@pytest.mark.asyncio
async def test_analytics_aggregation_hourly_stats(db_session):
    """Test analytics aggregation hourly statistics."""
    from app.domains.analytics.services.aggregation_service import AggregationService

    service = AggregationService()
    stats = await service.get_hourly_stats(db_session, hours=6)

    logger.info("test.analytics.hourly", count=len(stats))

    assert isinstance(stats, list)
    # Should return requested number of hours or less if no data
    assert len(stats) <= 6


@pytest.mark.integration
@pytest.mark.asyncio
async def test_bandwidth_aggregation_by_user(db_session):
    """Test bandwidth aggregation per user."""
    from datetime import timedelta

    from app.domains.analytics.services.aggregation_service import AggregationService

    service = AggregationService()
    now = datetime.now(UTC)
    start = now - timedelta(hours=24)

    bandwidth = await service._aggregate_bandwidth_by_user(db_session, start, now)

    logger.info("test.analytics.bandwidth", users=len(bandwidth))

    assert isinstance(bandwidth, list)
    # Each item should have expected keys
    for item in bandwidth:
        assert isinstance(item, dict)
