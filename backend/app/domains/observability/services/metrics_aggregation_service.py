"""
Metrics Aggregation Service.

Aggregates device metrics for hour/day/week/month/year periods.
Calculates min/max/avg statistics and peak times.
"""


from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING, Any, ClassVar

from sqlalchemy import func, select
from structlog import get_logger

from app.domains.observability.models.monitoring_model import (
    DeviceMetrics,
    MetricsAggregate,
    PeriodType,
)

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.metrics_aggregation")


class MetricsAggregationService:
    """
    Aggregates device metrics into statistical summaries.

    [ANALYTICS] Provides min/max/avg and peak detection.
    [PERF] Runs as scheduled task, not on-demand.
    """

    # Period duration mappings
    PERIOD_DURATIONS: ClassVar[dict[PeriodType, timedelta]] = {
        PeriodType.HOUR: timedelta(hours=1),
        PeriodType.DAY: timedelta(days=1),
        PeriodType.WEEK: timedelta(weeks=1),
        PeriodType.MONTH: timedelta(days=30),
        PeriodType.YEAR: timedelta(days=365),
    }

    async def aggregate_period(
        self,
        session: AsyncSession,
        device_id: int,
        period_type: PeriodType,
        period_start: datetime,
    ) -> MetricsAggregate | None:
        """
        Aggregate metrics for a specific device and period.

        Returns the created/updated MetricsAggregate or None if no data.
        """
        period_end = period_start + self.PERIOD_DURATIONS[period_type]

        # Query raw metrics for this period
        stmt = select(
            func.count().label("sample_count"),
            # Traffic totals
            func.sum(DeviceMetrics.bytes_in).label("total_bytes_in"),
            func.sum(DeviceMetrics.bytes_out).label("total_bytes_out"),
            func.sum(DeviceMetrics.packets_in).label("total_packets_in"),
            func.sum(DeviceMetrics.packets_out).label("total_packets_out"),
            # Speed stats
            func.min(DeviceMetrics.speed_in).label("speed_in_min"),
            func.max(DeviceMetrics.speed_in).label("speed_in_max"),
            func.avg(DeviceMetrics.speed_in).label("speed_in_avg"),
            func.min(DeviceMetrics.speed_out).label("speed_out_min"),
            func.max(DeviceMetrics.speed_out).label("speed_out_max"),
            func.avg(DeviceMetrics.speed_out).label("speed_out_avg"),
            # Client stats
            func.min(DeviceMetrics.client_count).label("client_count_min"),
            func.max(DeviceMetrics.client_count).label("client_count_max"),
            func.avg(DeviceMetrics.client_count).label("client_count_avg"),
        ).where(
            DeviceMetrics.device_id == device_id,
            DeviceMetrics.time >= period_start,
            DeviceMetrics.time < period_end,
        )

        result = (await session.execute(stmt)).one_or_none()

        if not result or result.sample_count == 0:
            logger.debug(
                "metrics.aggregate.no_data",
                device_id=device_id,
                period=period_type.value,
            )
            return None

        # Find peak times
        peak_in_time = await self._find_peak_time(
            session,
            device_id,
            period_start,
            period_end,
            "speed_in",
        )
        peak_out_time = await self._find_peak_time(
            session,
            device_id,
            period_start,
            period_end,
            "speed_out",
        )

        # Create or update aggregate
        aggregate = MetricsAggregate(
            device_id=device_id,
            period_type=period_type,
            period_start=period_start,
            period_end=period_end,
            total_bytes_in=result.total_bytes_in or 0,
            total_bytes_out=result.total_bytes_out or 0,
            total_packets_in=result.total_packets_in or 0,
            total_packets_out=result.total_packets_out or 0,
            speed_in_min=result.speed_in_min or 0,
            speed_in_max=result.speed_in_max or 0,
            speed_in_avg=float(result.speed_in_avg or 0),
            speed_out_min=result.speed_out_min or 0,
            speed_out_max=result.speed_out_max or 0,
            speed_out_avg=float(result.speed_out_avg or 0),
            peak_in_time=peak_in_time,
            peak_out_time=peak_out_time,
            client_count_min=result.client_count_min,
            client_count_max=result.client_count_max,
            client_count_avg=(
                float(result.client_count_avg) if result.client_count_avg else None
            ),
            sample_count=result.sample_count,
        )

        session.add(aggregate)
        await session.flush()

        logger.info(
            "metrics.aggregate.created",
            device_id=device_id,
            period=period_type.value,
            samples=result.sample_count,
            peak_in=result.speed_in_max,
        )

        return aggregate

    async def _find_peak_time(
        self,
        session: AsyncSession,
        device_id: int,
        start: datetime,
        end: datetime,
        field: str,
    ) -> datetime | None:
        """Find when peak speed occurred."""
        column = getattr(DeviceMetrics, field)

        # Get max value first
        max_stmt = select(func.max(column)).where(
            DeviceMetrics.device_id == device_id,
            DeviceMetrics.time >= start,
            DeviceMetrics.time < end,
        )
        max_val = (await session.execute(max_stmt)).scalar()

        if not max_val:
            return None

        # Find first occurrence of max
        time_stmt = (
            select(DeviceMetrics.time)
            .where(
                DeviceMetrics.device_id == device_id,
                DeviceMetrics.time >= start,
                DeviceMetrics.time < end,
                column == max_val,
            )
            .limit(1)
        )

        return (await session.execute(time_stmt)).scalar()

    async def aggregate_hourly(
        self,
        session: AsyncSession,
        target_hour: datetime | None = None,
    ) -> int:
        """
        Aggregate metrics for the previous hour.

        [TASK] Run every hour at :05.
        """
        if target_hour is None:
            now = datetime.now(UTC)
            target_hour = now.replace(minute=0, second=0, microsecond=0) - timedelta(
                hours=1,
            )

        # Get all devices with data in this hour
        device_ids = await self._get_devices_with_data(session, target_hour)

        count = 0
        for device_id in device_ids:
            result = await self.aggregate_period(
                session,
                device_id,
                PeriodType.HOUR,
                target_hour,
            )
            if result:
                count += 1

        await session.commit()
        logger.info("metrics.aggregate.hourly.complete", count=count, hour=target_hour)
        return count

    async def aggregate_daily(
        self,
        session: AsyncSession,
        target_date: datetime | None = None,
    ) -> int:
        """
        Aggregate metrics for the previous day.

        [TASK] Run once daily at 00:15.
        """
        if target_date is None:
            now = datetime.now(UTC)
            target_date = now.replace(
                hour=0,
                minute=0,
                second=0,
                microsecond=0,
            ) - timedelta(days=1)

        device_ids = await self._get_devices_with_data(session, target_date)

        count = 0
        for device_id in device_ids:
            result = await self.aggregate_period(
                session,
                device_id,
                PeriodType.DAY,
                target_date,
            )
            if result:
                count += 1

        await session.commit()
        logger.info("metrics.aggregate.daily.complete", count=count, date=target_date)
        return count

    async def _get_devices_with_data(
        self,
        session: AsyncSession,
        period_start: datetime,
    ) -> list[int]:
        """Get list of device IDs with metrics in the period."""
        stmt = select(DeviceMetrics.device_id.distinct()).where(
            DeviceMetrics.time >= period_start,
        )
        result = await session.execute(stmt)
        return [row[0] for row in result.all()]

    async def get_aggregates(
        self,
        session: AsyncSession,
        device_id: int,
        period_type: PeriodType,
        limit: int = 30,
    ) -> list[MetricsAggregate]:
        """Get aggregated metrics for a device."""
        stmt = (
            select(MetricsAggregate)
            .where(
                MetricsAggregate.device_id == device_id,
                MetricsAggregate.period_type == period_type,
            )
            .order_by(MetricsAggregate.period_start.desc())
            .limit(limit)
        )

        result = await session.execute(stmt)
        return list(result.scalars().all())

    async def get_peak_speeds(
        self,
        session: AsyncSession,
        device_id: int,
        period_type: PeriodType = PeriodType.DAY,
        limit: int = 7,
    ) -> list[dict[str, Any]]:
        """Get peak speeds for a device."""
        aggregates = await self.get_aggregates(session, device_id, period_type, limit)

        return [
            {
                "period_start": agg.period_start.isoformat(),
                "period_end": agg.period_end.isoformat(),
                "peak_download_bps": agg.speed_in_max,
                "peak_download_time": (
                    agg.peak_in_time.isoformat() if agg.peak_in_time else None
                ),
                "peak_upload_bps": agg.speed_out_max,
                "peak_upload_time": (
                    agg.peak_out_time.isoformat() if agg.peak_out_time else None
                ),
                "avg_download_bps": agg.speed_in_avg,
                "avg_upload_bps": agg.speed_out_avg,
            }
            for agg in aggregates
        ]


# Singleton instance
metrics_aggregation_service = MetricsAggregationService()
