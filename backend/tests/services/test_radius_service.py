from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING
from unittest.mock import AsyncMock, patch

import pytest
from app.domains.radius.models import Nas, RadAcct, RadUserGroup
from app.domains.radius.schemas.radius_user import RadiusUserCreate, RadiusUserUpdate
from app.domains.radius.services.radius_coa_service import radius_coa_service
from app.domains.radius.services.radius_service import radius_service
from pydantic import SecretStr
from sqlmodel import select

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

# ==============================================================================
# RadiusService Tests
# ==============================================================================


class TestRadiusService:
    """Tests for RadiusService (CRUD, Usage, Logic)."""

    @pytest.mark.asyncio
    async def test_create_user_basic(self, db_session: AsyncSession) -> None:
        """Test creating a basic RADIUS user."""
        user_in = RadiusUserCreate(
            username="test_radius_basic",
            password="BasicPassword123!",
            groups=["default_users"],
            comment="Basic Test User",
        )

        user = await radius_service.create_user(
            db_session,
            user_in,
            created_by="test_admin",
        )

        assert user.username == "test_radius_basic"
        assert user.attribute == "Cleartext-Password"
        assert user.value == "BasicPassword123!"

        # Verify Group
        stmt = select(RadUserGroup).where(RadUserGroup.username == "test_radius_basic")
        res = await db_session.execute(stmt)
        group = res.scalars().first()
        assert group is not None
        assert group.groupname == "default_users"

    @pytest.mark.asyncio
    async def test_create_user_duplicate_is_idempotent(self, db_session: AsyncSession) -> None:
        """Test duplicate user creation with identical input is idempotent."""
        user_in = RadiusUserCreate(username="dup_user", password="StrongPassword1!")
        first = await radius_service.create_user(db_session, user_in, created_by="admin")

        second = await radius_service.create_user(db_session, user_in, created_by="admin")
        assert second.id == first.id

        conflicting = RadiusUserCreate(username="dup_user", password="OtherPassword1!")
        with pytest.raises(ValueError, match="RADIUS username already registered"):
            await radius_service.create_user(db_session, conflicting, created_by="admin")

    @pytest.mark.asyncio
    async def test_get_user_details(self, db_session: AsyncSession) -> None:
        """Test retrieving full user details including custom attributes."""
        # 1. Create User
        user_in = RadiusUserCreate(
            username="detail_user",
            password="StrongPassword1!",
            groups=["grp1", "grp2"],
        )
        await radius_service.create_user(db_session, user_in, created_by="admin")

        # 2. Add some manual custom attributes to DB to verify retrieval logic
        # (Although create_user supports custom attrs, we want to ensure db reading is correct)
        # Using service.create_user with custom attributes

        # Mock Cache
        with patch("app.core.cache.cache") as mock_cache:
            mock_cache.get = AsyncMock(return_value=None)
            mock_cache.set = AsyncMock(return_value=True)

            details = await radius_service.get_user_details(db_session, "detail_user")

            assert details is not None
            assert details.username == "detail_user"
            assert details.groups == ["grp1", "grp2"]
            # No custom attrs yet
            assert len(details.custom_attributes) == 0

    @pytest.mark.asyncio
    async def test_update_user(self, db_session: AsyncSession) -> None:
        """Test updating user password and groups."""
        # Create
        user_in = RadiusUserCreate(username="update_user", password="StrongPassword1!")
        await radius_service.create_user(db_session, user_in, created_by="admin")

        # Update
        update_in = RadiusUserUpdate(
            password="NewPassword123",
            groups=["new_group"],
            comment="Updated Comment",
        )

        # Mock Cache invalidation
        with patch("app.core.cache.cache") as mock_cache:
            mock_cache.delete = AsyncMock(return_value=True)

            updated = await radius_service.update_user(
                db_session,
                "update_user",
                update_in,
                updated_by="updater",
            )

            assert updated is not None
            assert updated.value == "NewPassword123"
            assert updated.comment == "Updated Comment"

            # Verify Groups changed
            stmt = select(RadUserGroup).where(RadUserGroup.username == "update_user")
            res = await db_session.execute(stmt)
            groups = res.scalars().all()
            assert len(groups) == 1
            assert groups[0].groupname == "new_group"

    @pytest.mark.asyncio
    async def test_delete_user(self, db_session: AsyncSession) -> None:
        """Test deleting user removes records from all tables."""
        user_in = RadiusUserCreate(username="del_user", password="StrongPassword1!")
        await radius_service.create_user(db_session, user_in, created_by="admin")

        with patch("app.core.cache.cache") as mock_cache:
            mock_cache.delete = AsyncMock(return_value=True)
            await radius_service.delete_user(db_session, "del_user")

            # Verify
            assert not await radius_service.user_exists(db_session, "del_user")

            # Check Group table
            stmt = select(RadUserGroup).where(RadUserGroup.username == "del_user")
            res = await db_session.execute(stmt)
            assert res.scalars().first() is None

    @pytest.mark.asyncio
    async def test_usage_analytics(self, db_session: AsyncSession) -> None:
        """Test usage aggregation logic.

        NOTE: get_user_usage_total queries AnalyticsDailyUsage, a materialized
        view populated by background aggregation jobs. Since we can't insert
        directly into views during tests, we only validate the function
        does not error and returns the correct structure.
        """
        username = "usage_user"
        now = datetime.now(UTC)
        yesterday = now - timedelta(days=1)

        # Insert raw accounting data (for documentation/future RadAcct-based tests)
        acct1 = RadAcct(
            radacctid=123,
            acctsessionid="sess1",
            acctuniqueid="uniq1",
            username=username,
            acctstarttime=yesterday,
            acctstoptime=yesterday + timedelta(hours=1),
            acctsessiontime=3600,
            acctinputoctets=1000,  # 1KB
            acctoutputoctets=2000,  # 2KB
            nasipaddress="10.0.0.1",
        )
        acct2 = RadAcct(
            radacctid=124,
            acctsessionid="sess2",
            acctuniqueid="uniq2",
            username=username,
            acctstarttime=now,
            acctstoptime=now + timedelta(hours=1),
            acctsessiontime=3600,
            acctinputoctets=5000,
            acctoutputoctets=5000,
            nasipaddress="10.0.0.1",
        )
        db_session.add(acct1)
        db_session.add(acct2)
        await db_session.commit()

        # Test Total Usage - validates structure only (view is empty in tests)
        total = await radius_service.get_user_usage_total(
            db_session,
            username=username,
            start=yesterday - timedelta(hours=1),
            end=now + timedelta(hours=2),
        )
        # Structural assertions (view will return 0 in test environment)
        assert "bytes_in" in total
        assert "bytes_out" in total
        assert "total_bytes" in total
        assert "total_mib" in total
        assert total["username"] == username

        # Test Timeseries (Granularity=day)
        ts = await radius_service.get_user_usage_timeseries(
            db_session,
            username=username,
            start=yesterday - timedelta(hours=1),
            end=now + timedelta(hours=2),
            granularity="day",
        )
        # Validate structure exists
        assert hasattr(ts, "buckets")


# ==============================================================================
# RadiusCoAService Tests
# ==============================================================================


class TestRadiusCoAService:
    """Tests for CoA integration and safety."""

    @pytest.mark.asyncio
    async def test_send_coa_request_async(self) -> None:
        """Test sending generic CoA request via RabbitMQ."""
        with patch(
            "app.domains.radius.services.radius_coa_service.send_to_go_engine",
            new_callable=AsyncMock,
        ) as mock_send:
            mock_send.return_value = "msg-1"

            success = await radius_coa_service.send_coa_request_async(
                nas_ip="192.168.1.1",
                secret=SecretStr("secret"),
                task_id="task1",
                vendor_strategy="mikrotik",
            )

            assert success is True
            mock_send.assert_called_once()
            kwargs = mock_send.call_args.kwargs
            assert kwargs["queue"] == "go.coa.generic"
            assert kwargs["message"].nas_ip == "192.168.1.1"
            assert kwargs["message"].secret == "secret"

    @pytest.mark.asyncio
    async def test_change_bandwidth_mikrotik(self) -> None:
        """Test specific bandwidth change logic for MikroTik."""
        with patch(
            "app.domains.radius.services.radius_coa_service.send_to_go_engine",
            new_callable=AsyncMock,
        ) as mock_send:
            mock_send.return_value = "msg-1"

            await radius_coa_service.change_bandwidth(
                nas_ip="10.0.0.1",
                secret=SecretStr("s"),
                username="bw_user",
                max_down_kbps=5000,
                max_up_kbps=1000,
                vendor="mikrotik",
            )

            payload = mock_send.call_args.kwargs["message"]
            attrs = payload.attributes

            # Check Vendor Attribute for MikroTik Rate-Limit (14988, 8)
            vsa = next(a for a in attrs if a.get("vendor_id") == 14988)
            assert vsa["value"] == "1000k/5000k"  # Up/Down format

    @pytest.mark.asyncio
    async def test_disconnect_user_logic(self, db_session: AsyncSession) -> None:
        """Test finding active sessions and sending disconnects."""
        # 1. Setup NAS and Active Session
        nas = Nas(nasname="192.168.88.1", secret="nas_secret", shortname="mikrotik")
        db_session.add(nas)

        session_id = "uniq_sess_123"
        acct = RadAcct(
            radacctid=999,
            acctsessionid=session_id,
            acctuniqueid="uniq999",
            username="disconnect_target",
            nasipaddress="192.168.88.1",
            acctstarttime=datetime.now(),
            acctstoptime=None,  # Active
        )
        db_session.add(acct)
        await db_session.commit()

        # 2. Mock RabbitMQ publish (Sync Wrapper inside Async function)
        # Because disconnect_user calls send_disconnect_request which is a sync wrapper
        # that schedules a task on the running loop.

        # We need to mock rabbitmq_publisher logic to verify it was called.
        # Since send_disconnect_request creates a Task on the loop, we can't easily mock return value of the Task
        # unless we mock publish itself.

        with patch(
            "app.domains.radius.services.radius_coa_service.send_to_go_engine",
            new_callable=AsyncMock,
        ) as mock_send, patch(
            "app.domains.radius.services.redis_session_validator.filter_active_sessions_redis",
            new_callable=AsyncMock,
        ) as mock_filter:
            mock_send.return_value = "msg-1"
            mock_filter.side_effect = lambda _username, sessions: sessions

            count = await radius_coa_service.disconnect_user(
                db_session,
                "disconnect_target",
            )

            assert count == 1

            mock_send.assert_called_once()
            payload = mock_send.call_args.kwargs["message"]
            assert payload.nas_ip == "192.168.88.1"
            assert payload.username == "disconnect_target"
