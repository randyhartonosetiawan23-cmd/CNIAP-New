from datetime import UTC, datetime, time, timedelta

import pytest
from app.domains.analytics.models.analytics_meta_model import AnalyticsUserDailyUsage
from app.domains.analytics.services.traffic_aggregation_service import (
    traffic_aggregation_service,
)
from app.domains.radius.models.radius_models import RadAcct
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession


@pytest.mark.asyncio
async def test_aggregate_daily_traffic(db_session: AsyncSession) -> None:
    """
    [SIMULATION] Test full traffic aggregation flow.

    Scenario:
    1. Create 'Yesterday' dummy RadAcct logs for multiple users.
    2. Create 'Today' logs (should be ignored).
    3. Run service.
    4. Verify accumulation logic and idempotency.
    """
    # 1. Setup Timestamps
    # Use explicit UTC dates
    now_utc = datetime.now(UTC)
    today_date = now_utc.date()
    yesterday_date = today_date - timedelta(days=1)

    start_yesterday = datetime.combine(yesterday_date, time.min, tzinfo=UTC)

    # 2. Seed Simulation Data
    # User A: High usage, multiple sessions
    rad_a1 = RadAcct(
        acctsessionid="sess_a1",
        acctuniqueid="u_a1",
        username="user_a",
        nasipaddress="192.168.1.10",
        acctstarttime=start_yesterday,
        acctstoptime=start_yesterday + timedelta(hours=2),  # Ends 02:00
        acctinputoctets=100_000,
        acctoutputoctets=200_000,
        acctsessiontime=7200,
        calledstationid="Ap1",
        callingstationid="MacA",
    )
    rad_a2 = RadAcct(
        acctsessionid="sess_a2",
        acctuniqueid="u_a2",
        username="user_a",
        nasipaddress="192.168.1.10",
        acctstarttime=start_yesterday + timedelta(hours=5),
        acctstoptime=start_yesterday + timedelta(hours=6),  # Ends 06:00
        acctinputoctets=50_000,
        acctoutputoctets=50_000,
        acctsessiontime=3600,
        calledstationid="Ap1",
        callingstationid="MacA",
    )

    # User B: Single massive session
    rad_b1 = RadAcct(
        acctsessionid="sess_b1",
        acctuniqueid="u_b1",
        username="user_b",
        nasipaddress="10.10.10.1",
        acctstarttime=start_yesterday,
        acctstoptime=start_yesterday
        + timedelta(hours=23),  # Ends 23:00 (Still yesterday)
        acctinputoctets=1_000_000,
        acctoutputoctets=5_000_000,
        acctsessiontime=82800,
        calledstationid="Gateway",
        callingstationid="MacB",
    )

    # User C: Session Ends TODAY (Should be ignored by yesterday's run)
    start_today = datetime.combine(today_date, time.min, tzinfo=UTC)
    rad_c1 = RadAcct(
        acctsessionid="sess_c1",
        acctuniqueid="u_c1",
        username="user_c",
        nasipaddress="192.168.1.10",
        acctstarttime=start_today,
        acctstoptime=start_today + timedelta(minutes=30),
        acctinputoctets=999,
        acctoutputoctets=999,
        acctsessiontime=1800,
        calledstationid="Ap1",
        callingstationid="MacC",
    )

    db_session.add_all([rad_a1, rad_a2, rad_b1, rad_c1])
    await db_session.commit()

    # 3. Run Aggregation Service
    processed_count = await traffic_aggregation_service.aggregate_daily(
        db_session, yesterday_date
    )

    # 4. Verify Results
    assert processed_count == 2, "Should process User A and User B only"

    # Verify User A Summary
    stmt_a = select(AnalyticsUserDailyUsage).where(
        AnalyticsUserDailyUsage.username == "user_a",
        AnalyticsUserDailyUsage.usage_date == start_yesterday,
    )
    res_a = (await db_session.execute(stmt_a)).scalar_one()

    assert res_a.total_upload_bytes == 150_000  # 100k + 50k
    assert res_a.total_download_bytes == 250_000  # 200k + 50k
    assert res_a.session_count == 2
    assert res_a.is_finalized is True

    # Verify User B Summary
    stmt_b = select(AnalyticsUserDailyUsage).where(
        AnalyticsUserDailyUsage.username == "user_b",
        AnalyticsUserDailyUsage.usage_date == start_yesterday,
    )
    res_b = (await db_session.execute(stmt_b)).scalar_one()

    assert res_b.total_download_bytes == 5_000_000
    assert res_b.avg_session_duration_sec == 82800

    # Verify User C (Should NOT exist for yesterday)
    stmt_c = select(AnalyticsUserDailyUsage).where(
        AnalyticsUserDailyUsage.username == "user_c",
        AnalyticsUserDailyUsage.usage_date == start_yesterday,
    )
    res_c = (await db_session.execute(stmt_c)).scalar_one_or_none()
    assert res_c is None

    # 5. Idempotency Test (Run again)
    # The numbers should remain same, not double.
    re_run_count = await traffic_aggregation_service.aggregate_daily(
        db_session, yesterday_date
    )
    assert re_run_count == 2

    # Re-fetch User A
    # Don't use same object res_a, fetch fresh
    db_session.expire_all()
    res_a_2 = (await db_session.execute(stmt_a)).scalar_one()

    assert res_a_2.total_upload_bytes == 150_000, (
        "Idempotency failed: upload bytes doubled?"
    )
    assert res_a_2.session_count == 2

    # 6. Verify Retention Safety
    # Just logical verification: The record exists in AnalyticsUserDailyUsage.
    # The cleanup service targets UserSessionEvent.
    # So this record is safe.
    assert res_a_2.username == "user_a"
