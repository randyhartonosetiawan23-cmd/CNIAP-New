"""
Traffic Analytics Service.

[ENTERPRISE] Real traffic analytics from DNS and NetFlow data.
Queries aggregated data from TimescaleDB.
"""

from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING

from sqlalchemy import func, text
from sqlmodel import select
from structlog import get_logger

from app.domains.traffic.models.dns_logs import DNSTopDomainsHourly
from app.domains.traffic.models.flow_logs import NetFlowLog
from app.domains.traffic.schemas import (
    TopDomainMetric,
    TopTalkerMetric,
    TrafficAnalyticsSummary,
)

if TYPE_CHECKING:
    from sqlmodel.ext.asyncio.session import AsyncSession

logger = get_logger("traffic.analytics")


class TrafficAnalyticsService:
    """
    [PRODUCTION] Traffic Analytics Service

    Queries real data from:
    1. traffic_dns_hourly -> Top Domains
    2. RadAcct (via Rust Engine) -> Top Talkers
    """

    async def get_summary(
        self,
        session: AsyncSession,
        hours: int = 24,
    ) -> TrafficAnalyticsSummary:
        """
        Get traffic analytics summary.

        Args:
            session: Database session
            hours: Time range in hours (default 24)

        Returns:
            TrafficAnalyticsSummary with real data
        """
        top_domains = await self.get_top_domains(session, hours)
        top_talkers = await self.get_top_talkers(session, hours)

        # Calculate totals
        total_bytes = sum(d.bytes or 0 for d in top_domains)
        active_users = sum(d.users_count or 0 for d in top_domains)

        return TrafficAnalyticsSummary(
            total_traffic_bytes=total_bytes,
            active_users=active_users,
            top_domains=top_domains,
            top_talkers=top_talkers,
        )

    async def get_top_domains(
        self,
        session: AsyncSession,
        hours: int = 24,
        limit: int = 10,
    ) -> list[TopDomainMetric]:
        """
        Get top visited domains from aggregated DNS logs.

        Args:
            session: Database session
            hours: Time range in hours
            limit: Max results

        Returns:
            List of TopDomainMetric
        """
        cutoff = datetime.now(UTC) - timedelta(hours=hours)

        try:
            # Query aggregated hourly data
            result = await session.execute(
                select(
                    DNSTopDomainsHourly.domain,
                    DNSTopDomainsHourly.category,
                    func.sum(DNSTopDomainsHourly.hit_count).label("total_hits"),
                    func.sum(DNSTopDomainsHourly.unique_clients).label("total_users"),
                    func.sum(DNSTopDomainsHourly.bytes_estimate).label("total_bytes"),
                )
                .where(DNSTopDomainsHourly.hour >= cutoff)
                .group_by(DNSTopDomainsHourly.domain, DNSTopDomainsHourly.category)
                .order_by(func.sum(DNSTopDomainsHourly.hit_count).desc())
                .limit(limit),
            )

            domains = []
            for row in result.all():
                domains.append(
                    TopDomainMetric(
                        domain=row.domain,
                        category=row.category or "Uncategorized",
                        hits=int(row.total_hits or 0),
                        bytes=int(row.total_bytes or 0),
                        users_count=int(row.total_users or 0),
                    ),
                )

            logger.debug(
                "top_domains.fetched",
                count=len(domains),
                hours=hours,
            )

            return domains

        except Exception as e:
            logger.exception("top_domains.error", error=str(e))
            return []

    async def get_top_talkers(
        self,
        session: AsyncSession,
        hours: int = 24,
        limit: int = 10,
    ) -> list[TopTalkerMetric]:
        """
        Get top bandwidth consumers from RADIUS accounting.

        Note: This queries RadAcct for real user traffic data.

        Args:
            session: Database session
            hours: Time range in hours
            limit: Max results

        Returns:
            List of TopTalkerMetric
        """
        cutoff = datetime.now(UTC) - timedelta(hours=hours)

        try:
            # Query RadAcct for top talkers by bytes
            result = await session.execute(
                text(
                    """
                    SELECT
                        framedipaddress as ip,
                        username,
                        callingstationid as mac,
                        SUM(acctinputoctets + acctoutputoctets) as bytes_total
                    FROM radacct
                    WHERE acctstarttime >= :cutoff
                    GROUP BY framedipaddress, username, callingstationid
                    ORDER BY bytes_total DESC
                    LIMIT :limit
                """,
                ),
                {"cutoff": cutoff, "limit": limit},
            )

            talkers = []
            for row in result.all():
                talkers.append(
                    TopTalkerMetric(
                        ip=row.ip or "0.0.0.0",  # nosec B104
                        username=row.username or "unknown",
                        mac=row.mac or "00:00:00:00:00:00",
                        bytes_total=int(row.bytes_total or 0),
                        primary_app="Unknown",  # Need DPI/NetFlow for app detection
                    ),
                )

            logger.debug(
                "top_talkers.fetched",
                count=len(talkers),
                hours=hours,
            )

            return talkers

        except Exception as e:
            logger.exception("top_talkers.error", error=str(e))
            return []

    async def get_recent_flows(
        self,
        session: AsyncSession,
        limit: int = 50,
    ) -> list[NetFlowLog]:
        """
        [VERIFICATION] Get recent NetFlow logs to verify ingestion.
        """
        try:
            result = await session.execute(
                select(NetFlowLog).order_by(NetFlowLog.timestamp.desc()).limit(limit),
            )
            return list(result.scalars().all())
        except Exception as e:
            logger.exception("netflow.fetch_error", error=str(e))
            return []

    async def get_traffic_chart(
        self,
        session: AsyncSession,
        hours: int = 24,
    ) -> list[dict]:
        """
        Get time-series traffic data for charting.
        Aggregates RadAcct data by hour.
        """
        cutoff = datetime.now(UTC) - timedelta(hours=hours)

        try:
            # Query RadAcct aggregated by hour
            # Note: TimescaleDB 'time_bucket' is preferred if available, but date_trunc is standard PG
            query = text(
                """
                SELECT
                    date_trunc('hour', acctstarttime) as time_bucket,
                    SUM(acctinputoctets) as in_bytes,
                    SUM(acctoutputoctets) as out_bytes
                FROM radacct
                WHERE acctstarttime >= :cutoff
                GROUP BY time_bucket
                ORDER BY time_bucket ASC
            """,
            )

            result = await session.execute(query, {"cutoff": cutoff})

            chart_data = []
            for row in result.all():
                chart_data.append(
                    {
                        "time": row.time_bucket.strftime("%H:%M"),
                        "in": int(row.in_bytes or 0),
                        "out": int(row.out_bytes or 0),
                    },
                )

            return chart_data

        except Exception as e:
            logger.exception("traffic_chart.error", error=str(e))
            return []


traffic_service = TrafficAnalyticsService()
