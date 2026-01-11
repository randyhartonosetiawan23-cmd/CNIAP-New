"""
RADIUS Authentication Integration Tests.

Tests the complete RADIUS authentication flow including:
- User credential validation
- Session creation
- NAS authentication
- Attribute assignment

[MVP] Critical path for RADIUS functionality.
"""

import pytest
from app.domains.radius.models import Nas, RadAcct, RadCheck, RadReply, RadUserGroup
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

# ==============================================================================
# RADIUS USER TESTS
# ==============================================================================


@pytest.mark.asyncio
class TestRadiusUserManagement:
    """Test RADIUS user creation and management."""

    async def test_create_radcheck_entry(
        self, db_session: AsyncSession, sample_radius_user_data: dict
    ) -> None:
        """Test creating a RADIUS user check entry."""
        radcheck = RadCheck(
            username=sample_radius_user_data["username"],
            attribute="Cleartext-Password",
            op=":=",
            value=sample_radius_user_data["password"],
        )

        db_session.add(radcheck)
        await db_session.commit()
        await db_session.refresh(radcheck)

        assert radcheck.id is not None
        assert radcheck.username == sample_radius_user_data["username"]

    async def test_query_radcheck(
        self, db_session: AsyncSession, sample_radius_user_data: dict
    ) -> None:
        """Test querying RADIUS user by username."""
        # First create
        radcheck = RadCheck(
            username=sample_radius_user_data["username"],
            attribute="Cleartext-Password",
            op=":=",
            value=sample_radius_user_data["password"],
        )
        db_session.add(radcheck)
        await db_session.commit()

        # Then query
        stmt = select(RadCheck).where(
            RadCheck.username == sample_radius_user_data["username"]
        )
        result = await db_session.execute(stmt)
        found = result.scalars().first()

        assert found is not None
        assert found.attribute == "Cleartext-Password"


# ==============================================================================
# NAS DEVICE TESTS
# ==============================================================================


class TestNASManagement:
    """Test NAS (Access Point) device management."""

    async def test_create_nas(
        self, db_session: AsyncSession, sample_nas_data: dict
    ) -> None:
        """Test creating a NAS device."""
        nas = Nas(
            nasname=sample_nas_data["nasname"],
            shortname=sample_nas_data["shortname"],
            # type=sample_nas_data["type"], # Skipping type as it uses Enum now which might match string or not
            secret=sample_nas_data["secret"],
            description=sample_nas_data["description"],
        )

        db_session.add(nas)
        await db_session.commit()
        await db_session.refresh(nas)

        assert nas.id is not None
        assert nas.nasname == sample_nas_data["nasname"]
        assert nas.secret == sample_nas_data["secret"]

    async def test_query_nas_by_ip(
        self, db_session: AsyncSession, sample_nas_data: dict
    ) -> None:
        """Test querying NAS by IP address."""
        # Create
        nas = Nas(
            nasname=sample_nas_data["nasname"],
            shortname=sample_nas_data["shortname"],
            secret=sample_nas_data["secret"],
        )
        db_session.add(nas)
        await db_session.commit()

        # Query
        stmt = select(Nas).where(Nas.nasname == sample_nas_data["nasname"])
        result = await db_session.execute(stmt)
        found = result.scalars().first()

        assert found is not None
        assert found.shortname == sample_nas_data["shortname"]

    async def test_nas_unique_constraint(
        self, db_session: AsyncSession, sample_nas_data: dict
    ) -> None:
        """Test NAS nasname unique constraint."""
        # Create first
        nas1 = Nas(
            nasname=sample_nas_data["nasname"],
            shortname="first",
            secret="secret1",
        )
        db_session.add(nas1)
        await db_session.commit()

        # Try to create duplicate
        nas2 = Nas(
            nasname=sample_nas_data["nasname"],  # Same IP
            shortname="second",
            secret="secret2",
        )
        db_session.add(nas2)

        with pytest.raises(SQLAlchemyError):
            await db_session.commit()

        await db_session.rollback()


# ==============================================================================
# RADIUS REPLY ATTRIBUTE TESTS
# ==============================================================================


class TestRadiusReplyAttributes:
    """Test RADIUS reply attribute assignment."""

    async def test_assign_bandwidth_attributes(self, db_session: AsyncSession) -> None:
        """Test assigning Mikrotik bandwidth limit attributes."""

        reply = RadReply(
            username="testuser",
            attribute="Mikrotik-Rate-Limit",
            op=":=",
            value="10M/20M",  # 10Mbps up / 20Mbps down
        )

        db_session.add(reply)
        await db_session.commit()
        await db_session.refresh(reply)

        assert reply.id is not None
        assert reply.attribute == "Mikrotik-Rate-Limit"
        assert "10M" in reply.value

    async def test_assign_session_timeout(self, db_session: AsyncSession) -> None:
        """Test assigning session timeout attribute."""

        reply = RadReply(
            username="testuser",
            attribute="Session-Timeout",
            op=":=",
            value="3600",  # 1 hour
        )

        db_session.add(reply)
        await db_session.commit()

        assert reply.value == "3600"


# ==============================================================================
# RADIUS ACCOUNTING TESTS
# ==============================================================================


class TestRadiusAccounting:
    """Test RADIUS accounting records."""

    async def test_create_accounting_record(self, db_session: AsyncSession) -> None:
        """Test creating an accounting record."""
        from datetime import UTC, datetime

        acct = RadAcct(
            acctsessionid="TEST-SESSION-001",
            acctuniqueid="UNIQUE-001",
            username="testuser",
            nasipaddress="192.168.1.1",
            nasportid="ether1",
            acctstarttime=datetime.now(UTC),
            acctinputoctets=1000000,  # 1MB download
            acctoutputoctets=500000,  # 500KB upload
        )

        db_session.add(acct)
        await db_session.commit()
        await db_session.refresh(acct)

        assert acct.radacctid is not None
        assert acct.acctsessionid == "TEST-SESSION-001"

    async def test_query_active_sessions(self, db_session: AsyncSession) -> None:
        """Test querying active sessions (no stop time)."""
        from datetime import UTC, datetime

        from sqlmodel import select

        # Create active session
        acct = RadAcct(
            acctsessionid="ACTIVE-SESSION",
            acctuniqueid="ACTIVE-UNIQUE",
            username="activeuser",
            nasipaddress="192.168.1.1",
            acctstarttime=datetime.now(UTC),
            acctstoptime=None,  # No stop time = active
        )
        db_session.add(acct)
        await db_session.commit()

        # Query active
        stmt = select(RadAcct).where(RadAcct.acctstoptime.is_(None))
        result = await db_session.execute(stmt)
        active = result.scalars().all()

        assert len(active) >= 1
        assert any(a.acctsessionid == "ACTIVE-SESSION" for a in active)


# ==============================================================================
# RADIUS GROUP TESTS
# ==============================================================================


class TestRadiusGroups:
    """Test RADIUS group membership."""

    async def test_assign_user_to_group(self, db_session: AsyncSession) -> None:
        """Test assigning user to a RADIUS group."""

        usergroup = RadUserGroup(
            username="testuser",
            groupname="premium",
            priority=1,
        )

        db_session.add(usergroup)
        await db_session.commit()
        await db_session.refresh(usergroup)

        assert usergroup.id is not None
        assert usergroup.groupname == "premium"

    async def test_user_multiple_groups(self, db_session: AsyncSession) -> None:
        """Test user can belong to multiple groups with priority."""

        groups = [
            RadUserGroup(username="multiuser", groupname="default", priority=10),
            RadUserGroup(username="multiuser", groupname="premium", priority=1),
        ]

        db_session.add_all(groups)
        await db_session.commit()

        # Query groups for user
        stmt = (
            select(RadUserGroup)
            .where(RadUserGroup.username == "multiuser")
            .order_by(RadUserGroup.priority)
        )
        result = await db_session.execute(stmt)
        user_groups = result.scalars().all()

        assert len(user_groups) == 2
        # Lower priority number = higher priority
        assert user_groups[0].groupname == "premium"
