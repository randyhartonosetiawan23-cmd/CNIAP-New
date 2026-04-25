from datetime import UTC, date, datetime, timedelta
from typing import TYPE_CHECKING

import pytest
from app.domains.analytics.models.analytics_meta_model import AnalyticsUserDailyUsage
from app.domains.analytics.services.traffic_aggregation_service import (
    traffic_aggregation_service,
)
from app.domains.radius.models.radius_models import RadAcct
from sqlmodel import select

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession


@pytest.mark.asyncio
class TestAnalyticsPipeline:
    async def test_full_aggregation_flow(self, db_session: AsyncSession) -> None:
        """Video: Verify Raw -> Aggregated flow with realistic data."""
        # 1. Setup: Define Target Date
        target_date = date(2025, 5, 1)
        start_utc = datetime(2025, 5, 1, 0, 0, 0, tzinfo=UTC)
        datetime(2025, 5, 2, 0, 0, 0, tzinfo=UTC)

        # Cleanup previous run remnants
        # (Assuming integration DB might be reused, usually transaction rollback handles this but explicit delete is safer for pipeline logic verification)
        # Note: In pytest-asyncio with transaction fixture, cleanup is automatic.

        # 2. Seed Raw Data (RadAcct)
        # User 1: 2 sessions, total 1GB up, 2GB down
        # User 2: 1 session, total 500MB up, 500MB down

        sessions = [
            RadAcct(
                radacctid=123001,
                acctuniqueid="u1-s1",
                acctsessionid="sess-1",
                username="analytics_user_1",
                acctstarttime=start_utc + timedelta(hours=10),
                acctstoptime=start_utc + timedelta(hours=11),
                acctsessiontime=3600,
                acctinputoctets=500_000_000,
                acctoutputoctets=1_000_000_000,
                nasipaddress="10.200.0.10",
                calledstationid="AP-01",
                callingstationid="AA-BB-CC-DD-EE-01",
            ),
            RadAcct(
                radacctid=123002,
                acctuniqueid="u1-s2",
                acctsessionid="sess-2",
                username="analytics_user_1",
                acctstarttime=start_utc + timedelta(hours=12),
                acctstoptime=start_utc + timedelta(hours=13),
                acctsessiontime=3600,
                acctinputoctets=500_000_000,
                acctoutputoctets=1_000_000_000,
                nasipaddress="10.200.0.10",
                calledstationid="AP-01",
                callingstationid="AA-BB-CC-DD-EE-01",
            ),
            RadAcct(
                radacctid=123003,
                acctuniqueid="u2-s1",
                acctsessionid="sess-3",
                username="analytics_user_2",
                acctstarttime=start_utc + timedelta(hours=15),
                acctstoptime=start_utc + timedelta(hours=16),
                acctsessiontime=3600,
                acctinputoctets=500_000_000,
                acctoutputoctets=500_000_000,
                nasipaddress="10.200.0.11",
                calledstationid="AP-02",
                callingstationid="AA-BB-CC-DD-EE-02",
            ),
        ]
        db_session.add_all(sessions)
        await db_session.commit()

        # 3. Run Aggregation
        processed_count = await traffic_aggregation_service.aggregate_daily(
            db_session,
            target_date,
        )

        assert processed_count == 2  # 2 Distinct users

        # 4. Verify User Daily Usage (High Level)
        check_date = datetime(2025, 5, 1, 0, 0, 0, tzinfo=UTC)
        stmt = (
            select(AnalyticsUserDailyUsage)
            .where(AnalyticsUserDailyUsage.usage_date == check_date)
            .order_by(AnalyticsUserDailyUsage.username)
        )
        res = await db_session.execute(stmt)
        rows = res.scalars().all()

        assert len(rows) == 2

        # User 1
        u1 = rows[0]
        assert u1.username == "analytics_user_1"
        assert u1.total_upload_bytes == 1_000_000_000  # 500M + 500M
        assert u1.total_download_bytes == 2_000_000_000
        assert u1.session_count == 2
        assert u1.avg_session_duration_sec == 3600

        # User 2
        u2 = rows[1]
        assert u2.username == "analytics_user_2"
        assert u2.total_upload_bytes == 500_000_000

        # 5. Verify Detailed Daily Usage (AnalyticsDailyUsage - table used for timeseries per NAS)
        # Note: The service might populate this too if extended, but current implementation in `traffic_aggregation_service`
        # focuses on `AnalyticsUserDailyUsage`.
        # Let's check `traffic_aggregation_service.py` logic again to see if it populates `AnalyticsDailyUsage`.

        # Re-check service code...
        # It calls `aggregate_usage_daily` SQL function or logic.
        # Based on my previous view, it populates `AnalyticsUserDailyUsage`.
        # `AnalyticsDailyUsage` might be a View or populated differently.
        # If it's the latter, we skip verifying it here unless we know for sure.

        # 6. Idempotency Check (Run again)
        # Add a new session for User 2 (Late Arrival)
        late_session = RadAcct(
            radacctid=123004,
            acctuniqueid="u2-s2",
            acctsessionid="sess-4",
            username="analytics_user_2",
            acctstarttime=start_utc + timedelta(hours=20),
            acctstoptime=start_utc + timedelta(hours=21),
            acctsessiontime=3600,
            acctinputoctets=100_000_000,
            acctoutputoctets=100_000_000,
            nasipaddress="10.200.0.11",
            calledstationid="AP-02",
            callingstationid="AA-BB-CC-DD-EE-02",
        )
        db_session.add(late_session)
        await db_session.commit()

        # Re-run
        await traffic_aggregation_service.aggregate_daily(db_session, target_date)

        # Verify User 2 Updated
        await db_session.refresh(u2)
        assert u2.total_upload_bytes == 600_000_000  # 500M + 100M
        assert u2.session_count == 2

        # User 1 Unchanged
        await db_session.refresh(u1)
        assert u1.total_upload_bytes == 1_000_000_000

    async def test_date_boundary_isolation(self, db_session: AsyncSession) -> None:
        """Verify sessions from other days are ignored."""
        target_date = date(2025, 6, 1)
        prev_day = datetime(2025, 5, 31, 23, 59, 59, tzinfo=UTC)
        next_day = datetime(2025, 6, 2, 0, 0, 1, tzinfo=UTC)

        s1 = RadAcct(
            radacctid=124001,
            acctuniqueid="prev",
            acctsessionid="s-prev",
            username="boundary_user",
            acctstarttime=prev_day,
            acctstoptime=prev_day,  # Zero duration
            nasipaddress="1.1.1.1",
            calledstationid="AP-02",
            callingstationid="AA-BB-CC-DD-EE-02",
        )
        s2 = RadAcct(
            radacctid=124002,
            acctuniqueid="next",
            acctsessionid="s-next",
            username="boundary_user",
            acctstarttime=next_day,
            acctstoptime=next_day,
            nasipaddress="1.1.1.1",
            calledstationid=" AP-02",
            callingstationid="AA-BB-CC-DD-EE-02",
        )
        db_session.add_all([s1, s2])
        await db_session.commit()

        count = await traffic_aggregation_service.aggregate_daily(
            db_session,
            target_date,
        )
        assert count == 0
