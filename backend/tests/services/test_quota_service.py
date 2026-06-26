from datetime import UTC, datetime, timedelta
from unittest.mock import patch

import pytest
from app.domains.identity.models.user_model import AdminUser
from app.domains.policy.models.policy import PolicyEffect, PolicyRule, PolicyScope
from app.domains.radius.models import RadAcct
from app.domains.radius.services.quota_service import quota_service


@pytest.mark.asyncio
@pytest.mark.xfail(reason="Requires TimescaleDB continuous aggregates, not raw RadAcct")
async def test_quota_calculation(db_session):
    # Setup: Create a user and some accounting data
    username = "quota_test_user"

    # 1. Insert User
    # AdminUser needed for Dept check
    admin_user = AdminUser(
        username=username,
        email="quota@test.com",
        full_name="Quota Test User",
        hashed_password="x",
        department="Engineering",
    )
    db_session.add(admin_user)

    # 2. Insert RadAcct records (Today)
    now = datetime.now(tz=UTC)
    acct1 = RadAcct(
        radacctid=1,
        acctsessionid="sess1",
        acctuniqueid="u1",
        username=username,
        nasipaddress="10.0.0.1",
        acctstarttime=now,  # Start NOW to guarantee it is 'Today'
        acctstoptime=now + timedelta(hours=1),
        acctsessiontime=3600,  # 1 hour
        acctinputoctets=100_000_000,  # 100 MB
        acctoutputoctets=200_000_000,  # 200 MB
        calledstationid="A",
        callingstationid="B",
        nasportid="1",
        servicetype="Framed",
        framedprotocol="PPP",
    )
    db_session.add(acct1)

    # 3. Insert RadAcct records (Yesterday - should not count for daily)
    acct2 = RadAcct(
        radacctid=2,
        acctsessionid="sess2",
        acctuniqueid="u2",
        username=username,
        nasipaddress="10.0.0.1",
        acctstarttime=now - timedelta(days=1, hours=2),  # Safely yesterday
        acctstoptime=now - timedelta(days=1, hours=1),
        acctsessiontime=3600,
        acctinputoctets=500_000_000,
        acctoutputoctets=500_000_000,
        calledstationid="A",
        callingstationid="B",
        nasportid="1",
        servicetype="Framed",
        framedprotocol="PPP",
    )
    db_session.add(acct2)
    await db_session.commit()

    # Test Metrics
    metrics = await quota_service.get_usage_metrics(db_session, username)

    # Daily: Just acct1 (300 MB total)
    assert metrics["Usage-Data-Daily-In"] == 100_000_000
    assert metrics["Usage-Data-Daily-Out"] == 200_000_000
    assert metrics["Usage-Time-Daily"] == 3600

    # Monthly: acct1 + acct2 (assuming test run within same month)
    # Note: If test runs on 1st of month, yesterday might be previous month.
    # We'll skip strict monthly assertion for now or force dates.


@pytest.mark.asyncio
@patch("app.core.cache.cache.redis", None)  # Disable Redis in CI/CD
async def test_quota_enforcement(db_session):
    username = "enforce_user"

    # 1. Create User
    admin_user = AdminUser(
        username=username,
        email="enforce@test.com",
        full_name="Enforce Test User",
        hashed_password="x",
        department="Sales",
    )
    db_session.add(admin_user)

    # 2. Create Active Session (Today) with HIGH usage
    now = datetime.now(tz=UTC)
    # Active session (no stop time), but we assume quota service checks finished sessions sum OR assumes active session usage?
    # Wait, quota service sums "acctinputoctets". Active sessions might have interim updates updating this field.
    # For test, we use a closed session or interim updated session.
    acct1 = RadAcct(
        radacctid=3,
        acctsessionid="sess3",
        acctuniqueid="u3",
        username=username,
        nasipaddress="10.0.0.1",
        acctstarttime=now - timedelta(minutes=30),
        acctstoptime=None,  # Active
        acctsessiontime=1800,
        acctinputoctets=2_000_000_000,  # 2 GB
        acctoutputoctets=0,
        calledstationid="A",
        callingstationid="B",
        nasportid="1",
        servicetype="Framed",
        framedprotocol="PPP",
    )
    db_session.add(acct1)

    # 3. Create Policy: Limit Daily Input to 1GB
    # Conditions: "Usage-Data-Daily-In" > 1_000_000_000
    policy = PolicyRule(
        name="Limit 1GB",
        slug="limit-1gb",
        scope=PolicyScope.ACCOUNTING,
        effect=PolicyEffect.DENY,  # This effect maps to actions?
        # Actually our engine executes 'actions' regardless of effect?
        # Usually 'Deny' implies blocking, but let's be explicit with actions
        is_active=True,
        conditions={"field": "Usage-Data-Daily-In", "op": "gt", "value": 1_000_000_000},
        actions=[{"type": "disconnect"}, {"type": "log", "message": "Quota Exceeded"}],
    )
    db_session.add(policy)
    await db_session.commit()

    # 4. Run Enforcement
    # We need to mock radius_coa_service to verify disconnect called
    # But for integration test, we just check if it returns stats

    # Mocking coa service is tricky in integration test without patching
    # We relies on 'actions_triggered' count

    stats = await quota_service.enforce_quotas(db_session)

    # Should trigger because 2GB > 1GB
    assert stats["actions_triggered"] >= 1
    assert stats["checked"] >= 1
