# ==============================================================================
# Tests: Monitoring Model Extensions - CNIAP Enterprise v0.9
# ==============================================================================
# Purpose: Test MetricsAggregate, PeriodType, and monitoring enums not covered
#          by the main test_observability_models.py
# ==============================================================================

from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING

import pytest
import pytest_asyncio
from app.domains.observability.models.monitoring_model import (
    AlertSeverity,
    AlertSource,
    AlertStatus,
    MetricsAggregate,
    PeriodType,
)
from app.domains.radius.models.radius_models import Nas, NasType
from sqlmodel import select

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

# ==============================================================================
# Enum Tests
# ==============================================================================


class TestMonitoringEnums:
    """Complete enum coverage for monitoring_model."""

    def test_alert_severity_all_values(self):
        assert AlertSeverity.CRITICAL == "critical"
        assert AlertSeverity.HIGH == "high"
        assert AlertSeverity.MEDIUM == "medium"
        assert AlertSeverity.WARNING == "warning"
        assert AlertSeverity.INFO == "info"
        assert len(AlertSeverity) == 5

    def test_alert_status_all_values(self):
        assert AlertStatus.ACTIVE == "active"
        assert AlertStatus.ACKNOWLEDGED == "acknowledged"
        assert AlertStatus.RESOLVED == "resolved"
        assert len(AlertStatus) == 3

    def test_alert_source_all_values(self):
        assert AlertSource.ZABBIX == "zabbix"
        assert AlertSource.INTERNAL == "internal"
        assert AlertSource.RADIUS == "radius"
        assert AlertSource.SNMP == "snmp"
        assert len(AlertSource) == 4

    def test_period_type_all_values(self):
        assert PeriodType.HOUR == "hour"
        assert PeriodType.DAY == "day"
        assert PeriodType.WEEK == "week"
        assert PeriodType.MONTH == "month"
        assert PeriodType.YEAR == "year"
        assert len(PeriodType) == 5


# ==============================================================================
# MetricsAggregate Instantiation Tests
# ==============================================================================


class TestMetricsAggregateInstantiation:
    """Tests for MetricsAggregate model instantiation."""

    def test_defaults(self):
        now = datetime.now(UTC)
        agg = MetricsAggregate(
            device_id=1,
            period_type=PeriodType.HOUR,
            period_start=now,
            period_end=now + timedelta(hours=1),
        )
        assert agg.total_bytes_in == 0
        assert agg.total_bytes_out == 0
        assert agg.total_packets_in == 0
        assert agg.total_packets_out == 0
        assert agg.speed_in_min == 0
        assert agg.speed_in_max == 0
        assert agg.speed_in_avg == 0.0
        assert agg.speed_out_min == 0
        assert agg.speed_out_max == 0
        assert agg.speed_out_avg == 0.0
        assert agg.peak_in_time is None
        assert agg.peak_out_time is None
        assert agg.client_count_min is None
        assert agg.client_count_max is None
        assert agg.client_count_avg is None
        assert agg.sample_count == 0

    def test_full_creation(self):
        now = datetime.now(UTC)
        peak = now + timedelta(minutes=30)
        agg = MetricsAggregate(
            device_id=42,
            period_type=PeriodType.DAY,
            period_start=now,
            period_end=now + timedelta(days=1),
            total_bytes_in=1_000_000,
            total_bytes_out=500_000,
            speed_in_max=100_000_000,
            speed_in_avg=50_000_000.0,
            speed_out_max=50_000_000,
            peak_in_time=peak,
            client_count_max=150,
            sample_count=288,
        )
        assert agg.total_bytes_in == 1_000_000
        assert agg.speed_in_max == 100_000_000
        assert agg.sample_count == 288
        assert agg.peak_in_time == peak


# ==============================================================================
# CRUD Tests (DB Integration)
# ==============================================================================


@pytest_asyncio.fixture
async def metrics_nas(db_session: AsyncSession) -> Nas:
    """Create a NAS for metrics testing."""
    nas = Nas(
        nasname="10.0.100.1",
        shortname="metrics-nas",
        type_=NasType.MIKROTIK,
        secret="test123",
    )
    db_session.add(nas)
    await db_session.commit()
    await db_session.refresh(nas)
    return nas


class TestMetricsAggregateCRUD:
    """Database integration tests for MetricsAggregate."""

    @pytest.mark.asyncio
    async def test_create_and_read(self, db_session: AsyncSession, metrics_nas: Nas):
        now = datetime.now(UTC)
        agg = MetricsAggregate(
            device_id=metrics_nas.id,
            period_type=PeriodType.HOUR,
            period_start=now,
            period_end=now + timedelta(hours=1),
            total_bytes_in=1024000,
            total_bytes_out=512000,
            speed_in_max=10_000_000,
            speed_in_avg=5_000_000.0,
            sample_count=12,
        )
        db_session.add(agg)
        await db_session.commit()
        await db_session.refresh(agg)

        assert agg.id is not None
        assert agg.created_at is not None

    @pytest.mark.asyncio
    async def test_query_by_period_type(
        self,
        db_session: AsyncSession,
        metrics_nas: Nas,
    ):
        now = datetime.now(UTC)
        for pt in [PeriodType.HOUR, PeriodType.DAY, PeriodType.HOUR]:
            db_session.add(
                MetricsAggregate(
                    device_id=metrics_nas.id,
                    period_type=pt,
                    period_start=now,
                    period_end=now + timedelta(hours=1),
                ),
            )
        await db_session.commit()

        stmt = select(MetricsAggregate).where(
            MetricsAggregate.device_id == metrics_nas.id,
            MetricsAggregate.period_type == PeriodType.HOUR,
        )
        result = await db_session.execute(stmt)
        hourly = result.scalars().all()
        assert len(hourly) == 2

    @pytest.mark.asyncio
    async def test_update_aggregate(self, db_session: AsyncSession, metrics_nas: Nas):
        now = datetime.now(UTC)
        agg = MetricsAggregate(
            device_id=metrics_nas.id,
            period_type=PeriodType.DAY,
            period_start=now,
            period_end=now + timedelta(days=1),
            sample_count=0,
        )
        db_session.add(agg)
        await db_session.commit()

        agg.total_bytes_in = 999_999
        agg.sample_count = 288
        await db_session.commit()
        await db_session.refresh(agg)

        assert agg.total_bytes_in == 999_999
        assert agg.sample_count == 288
