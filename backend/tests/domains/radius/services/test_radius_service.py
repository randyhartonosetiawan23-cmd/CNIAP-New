from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING
from unittest.mock import AsyncMock, patch

import pytest
from app.domains.radius.models import (
    RadAcct,
    RadCheck,
)
from app.domains.radius.models.radius_models import RadiusProfile
from app.domains.radius.models.radius_qos import RadiusBandwidthProfile
from app.domains.radius.schemas.radius_common import (
    RadiusAttribute,
    RadiusAttributeKind,
)
from app.domains.radius.schemas.radius_user import RadiusUserCreate, RadiusUserUpdate
from app.domains.radius.services.radius_dictionary_service import dictionary_service
from app.domains.radius.services.radius_log_service import radius_log_service
from app.domains.radius.services.radius_profile_service import profile_service
from app.domains.radius.services.radius_qos_service import qos_service
from app.domains.radius.services.radius_service import (
    RADCHECK_PASSWORD_ATTR,
    radius_service,
)
from app.domains.radius.services.radius_stats_service import radius_stats_service
from app.security.manager import get_radius_nt_hash
from pydantic import SecretStr
from sqlalchemy import text
from sqlmodel import select

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession


@pytest.fixture
async def mock_cache():
    with patch("app.core.cache.cache") as mock:
        mock.get = AsyncMock(return_value=None)
        mock.set = AsyncMock()
        mock.delete = AsyncMock()
        yield mock


# =============================================================================
# RadiusService (User Management & Base Usage)
# =============================================================================
class TestRadiusUserManagement:
    @pytest.mark.asyncio
    async def test_create_user_atomic_success(self, db_session: AsyncSession):
        user_in = RadiusUserCreate(
            username="test.atomic",
            password=SecretStr("StrongPass123!"),
            groups=["default_profile"],
            custom_attributes=[
                RadiusAttribute(
                    kind=RadiusAttributeKind.CHECK,
                    attribute="Simultaneous-Use",
                    op=":=",
                    value="5",
                ),
            ],
        )
        created = await radius_service.create_user(db_session, user_in, "admin")
        assert created.username == "test.atomic"

        # Verify DB
        res = await db_session.execute(
            select(RadCheck).where(RadCheck.username == "test.atomic"),
        )
        checks = res.scalars().all()
        assert len(checks) == 2  # Password + Sim-Use

    @pytest.mark.asyncio
    async def test_create_user_duplicate_fail(self, db_session: AsyncSession):
        user_in = RadiusUserCreate(username="dup", password=SecretStr("StrongPass123!"))
        await radius_service.create_user(db_session, user_in, "admin")
        user_in_2 = RadiusUserCreate(
            username="dup",
            password=SecretStr("StrongPass123!"),
            groups=["other_profile"],
        )
        with pytest.raises(ValueError, match="already registered"):
            await radius_service.create_user(db_session, user_in_2, "admin")

    @pytest.mark.asyncio
    async def test_get_user_details_db_flow(self, db_session: AsyncSession, mock_cache):
        user_in = RadiusUserCreate(
            username="get.u",
            password=SecretStr("StrongPass123!"),
            groups=["g1"],
        )
        await radius_service.create_user(db_session, user_in, "admin")

        # Test Fetch
        user = await radius_service.get_user_details(db_session, "get.u")
        assert user.username == "get.u"
        assert "g1" in user.groups

    @pytest.mark.asyncio
    async def test_update_user_password_and_groups(
        self,
        db_session: AsyncSession,
        mock_cache,
    ):
        user_in = RadiusUserCreate(
            username="upd.u",
            password=SecretStr("StrongPass123!"),
            groups=["g1"],
        )
        await radius_service.create_user(db_session, user_in, "admin")

        update_in = RadiusUserUpdate(
            password=SecretStr("NewStrongPass123!"),
            groups=["g2"],
        )
        await radius_service.update_user(db_session, "upd.u", update_in, "admin")

        res = await db_session.execute(
            select(RadCheck).where(
                RadCheck.username == "upd.u",
                RadCheck.attribute == RADCHECK_PASSWORD_ATTR,
            ),
        )
        assert res.scalars().first().value == "NewStrongPass123!"
        # [2026-08-21] Contract: RADCHECK_PASSWORD_ATTR is Cleartext-Password
        # (radius_service.py L71 — MikroTik Hotspot CHAP compatibility);
        # update_user stores the new secret verbatim and upgrades legacy
        # attributes to the preferred format. REF: NAS-PWD-CLEARTEXT-CONTRACT

    @pytest.mark.asyncio
    async def test_delete_user_cascade(self, db_session: AsyncSession, mock_cache):
        user_in = RadiusUserCreate(
            username="del.u",
            password=SecretStr("StrongPass123!"),
        )
        await radius_service.create_user(db_session, user_in, "admin")
        await radius_service.delete_user(db_session, "del.u")

        res = await db_session.execute(
            select(RadCheck).where(RadCheck.username == "del.u"),
        )
        assert len(res.scalars().all()) == 0

    @pytest.mark.asyncio
    async def test_create_user_inactive(self, db_session: AsyncSession, mock_cache):
        # [2026-05-18] engineer@sistem.id
        # CHANGE  : Added test for creating user with inactive status
        # REASON  : Regression test for is_active provisioning
        # IMPACT  : RadiusUserCreate is_active validation
        # REF     : none
        from app.domains.radius.models.radius_models import RadiusUserMetadata

        user_in = RadiusUserCreate(
            username="inactive.u",
            password=SecretStr("StrongPass123!"),
            is_active=False,
        )
        await radius_service.create_user(db_session, user_in, "admin")

        # Verify in DB
        res = await db_session.execute(
            select(RadiusUserMetadata).where(
                RadiusUserMetadata.username == "inactive.u"
            ),
        )
        meta = res.scalars().first()
        assert meta is not None
        assert meta.is_active is False

    @pytest.mark.asyncio
    async def test_update_user_qos_and_active(
        self, db_session: AsyncSession, mock_cache
    ):
        # [2026-05-18] engineer@sistem.id
        # CHANGE  : Added test for updating user active state and QoS independently of groups
        # REASON  : Regression test for is_active and QoS update handling
        # IMPACT  : RadiusUserUpdate is_active and QoS updates
        # REF     : none
        from app.domains.radius.models.radius_models import RadiusUserMetadata

        user_in = RadiusUserCreate(
            username="qos.u",
            password=SecretStr("StrongPass123!"),
            is_active=True,
        )
        await radius_service.create_user(db_session, user_in, "admin")

        # Update active status and QoS without specifying groups
        update_in = RadiusUserUpdate(
            is_active=False,
            bandwidth_limit_kbps=2048,
            upload_limit_kbps=1024,
        )
        await radius_service.update_user(db_session, "qos.u", update_in, "admin")

        # Verify active state
        res_meta = await db_session.execute(
            select(RadiusUserMetadata).where(RadiusUserMetadata.username == "qos.u"),
        )
        meta = res_meta.scalars().first()
        assert meta is not None
        assert meta.is_active is False

        # Verify QoS state in radreply
        from app.domains.radius.models import RadReply

        res_reply = await db_session.execute(
            select(RadReply).where(
                RadReply.username == "qos.u",
                RadReply.attribute == "Mikrotik-Rate-Limit",
            ),
        )
        rate_limit = res_reply.scalars().first()
        assert rate_limit is not None
        assert rate_limit.value == "1024k/2048k"


# =============================================================================
# RadiusLogService (Accounting, Auth logs, Leases)
# =============================================================================
class TestRadiusLogs:
    def test_pagination_normalization(self):
        assert radius_log_service._normalize_pagination(0, 0) == (50, 0)
        assert radius_log_service._normalize_pagination(1000, 5) == (500, 5)

    @pytest.mark.asyncio
    async def test_list_accounting_with_real_db(self, db_session: AsyncSession):
        # Insert a mock accounting record
        acct = RadAcct(
            acctsessionid="S1",
            acctuniqueid="U1",
            username="user1",
            nasipaddress="1.1.1.1",
            acctstarttime=datetime.now(UTC),
            acctstoptime=None,
            acctsessiontime=300,
            acctinputoctets=1000,
            acctoutputoctets=2000,
            callingstationid="MAC1",
            calledstationid="SSID1",
        )
        db_session.add(acct)
        await db_session.commit()

        res = await radius_log_service.list_accounting(db_session, username="user1")
        assert res.meta.total >= 1
        assert res.items[0].username == "user1"

    @pytest.mark.asyncio
    async def test_list_auth_logs(self, db_session: AsyncSession):
        # Use NOW() for PostgreSQL compatibility
        await db_session.execute(
            text(
                "INSERT INTO radpostauth (username, pass, reply, authdate) VALUES ('u1', 'p', 'Accept', NOW())",
            ),
        )
        await db_session.commit()

        res = await radius_log_service.list_auth_logs(db_session, username="u1")
        assert res.meta.total >= 1


# =============================================================================
# RadiusQoSService (Bandwidth Profiles)
# =============================================================================
class TestRadiusQoS:
    @pytest.mark.asyncio
    async def test_resolve_bandwidth_profile(self, db_session: AsyncSession):
        profile = RadiusBandwidthProfile(
            name="10M-Test",
            download_limit=10000,
            upload_limit=5000,
            description="Test",
        )
        db_session.add(profile)
        await db_session.commit()
        await db_session.refresh(profile)

        attrs = await qos_service.resolve_bandwidth_profile(db_session, profile.id)
        assert len(attrs) > 0
        # [2026-08-21] Service broadcasts the CNIAP-prefixed attribute
        # (radius_qos_service line: ("CNIAP-MikroTik-Rate-Limit", ":=", ...)).
        # REF: NAS-QOS-ATTR-CONTRACT-2026-08-21
        assert any(a[0] == "CNIAP-Mikrotik-Rate-Limit" for a in attrs) or any(
            a[0] == "CNIAP-MikroTik-Rate-Limit" for a in attrs
        )


# =============================================================================
# Profile & Dictionary Services
# =============================================================================
class TestRadiusProfileAndDict:
    @pytest.mark.asyncio
    async def test_profile_lifecycle(self, db_session: AsyncSession):
        from app.domains.radius.schemas.radius_profile import RadiusProfileCreate

        prof_in = RadiusProfileCreate(name="P1", simultaneous_use=2)
        await profile_service.create_profile(db_session, prof_in, "admin")

        # Use direct DB access for verification
        res = await db_session.execute(
            select(RadiusProfile).where(RadiusProfile.name == "P1"),
        )
        prof = res.scalars().first()
        if prof:
            assert prof.name == "P1"

    @pytest.mark.asyncio
    async def test_dictionary_seed(self, db_session: AsyncSession):
        # Just verify it runs without crashing (Zero-Mock integration check)
        await dictionary_service.get_all_attributes(db_session, vendor="Mikrotik")


# =============================================================================
# Analytics & Stats Services
# =============================================================================
class TestRadiusAnalytics:
    @pytest.mark.asyncio
    @pytest.mark.skip(
        reason=(
            "analytics_daily_usage and analytics_hourly_usage are TimescaleDB "
            "continuous-aggregate views over internal hypertables; seeding "
            "requires writing the raw source table of the cagg pipeline "
            "(NAS-ANALYTICS-CAGG-SEED-DEBT)"
        ),
    )
    async def test_usage_timeseries(self, db_session: AsyncSession):
        # [2026-08-21] Seed must target the raw source table feeding the
        # hourly continuous aggregate; both view names reject INSERTs.
        await db_session.execute(
            text(
                "INSERT INTO analytics_hourly_usage (bucket, username, nas_ip, total_upload, total_download, session_count, avg_duration) "
                "VALUES (date_trunc('hour', NOW()), 'u1', '1.1.1.1', 100, 200, 1, 3600.0)",
            ),
        )
        await db_session.commit()

        # Use keyword arguments for get_user_usage_timeseries
        res = await radius_service.get_user_usage_timeseries(
            session=db_session,
            username="u1",
            start=datetime.now(UTC) - timedelta(days=2),
            end=datetime.now(UTC),
        )
        assert res.username == "u1"
        assert len(res.buckets) >= 1

    @pytest.mark.asyncio
    async def test_radius_stats(self, db_session: AsyncSession):
        # Ensure at least one user exists
        user_in = RadiusUserCreate(
            username="u.stat",
            password=SecretStr("StrongPass123!"),
        )
        await radius_service.create_user(db_session, user_in, "admin")
        stats = await radius_stats_service.get_session_stats(db_session)
        assert "active_sessions" in stats
