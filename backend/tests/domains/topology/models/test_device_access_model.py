# ==============================================================================
# Tests: MAC Access Control Model - CNIAP Enterprise v0.9
# ==============================================================================
# Purpose: Test MACAccessControl CRUD, defaults, blacklist/whitelist logic
# ==============================================================================

from datetime import datetime, timedelta
from typing import TYPE_CHECKING

import pytest
from app.domains.topology.models.device_access_model import MACAccessControl
from sqlmodel import select

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

# ==============================================================================
# Instantiation Tests
# ==============================================================================


class TestMACAccessControlInstantiation:
    """Tests for MACAccessControl model instantiation."""

    def test_defaults(self):
        mac = MACAccessControl(
            mac_address="AA:BB:CC:DD:EE:FF",
            rule_type="blacklist",
        )
        assert mac.is_active is True
        assert mac.reason is None
        assert mac.username is None
        assert mac.description is None
        assert mac.expires_at is None
        assert mac.created_by is None

    def test_blacklist_entry(self):
        mac = MACAccessControl(
            mac_address="11:22:33:44:55:66",
            rule_type="blacklist",
            reason="Stolen device",
            username="student01",
            created_by="admin",
        )
        assert mac.rule_type == "blacklist"
        assert mac.reason == "Stolen device"

    def test_whitelist_entry(self):
        mac = MACAccessControl(
            mac_address="AA:BB:CC:11:22:33",
            rule_type="whitelist",
            description="Server room approved device",
        )
        assert mac.rule_type == "whitelist"

    def test_repr(self):
        mac = MACAccessControl(
            mac_address="FF:EE:DD:CC:BB:AA",
            rule_type="blacklist",
            is_active=True,
        )
        r = repr(mac)
        assert "blacklist" in r
        assert "FF:EE:DD:CC:BB:AA" in r


# ==============================================================================
# CRUD Tests (DB Integration)
# ==============================================================================


class TestMACAccessControlCRUD:
    """Database integration tests for MACAccessControl."""

    @pytest.mark.asyncio
    async def test_create_and_read(self, db_session: AsyncSession):
        mac = MACAccessControl(
            mac_address="AA:BB:CC:DD:EE:01",
            rule_type="blacklist",
            reason="Malware detected",
            created_by="admin",
        )
        db_session.add(mac)
        await db_session.commit()
        await db_session.refresh(mac)

        assert mac.id is not None
        assert mac.created_at is not None

    @pytest.mark.asyncio
    async def test_query_blacklisted(self, db_session: AsyncSession):
        db_session.add(
            MACAccessControl(
                mac_address="AA:BB:CC:00:00:01",
                rule_type="blacklist",
            ),
        )
        db_session.add(
            MACAccessControl(
                mac_address="AA:BB:CC:00:00:02",
                rule_type="whitelist",
            ),
        )
        db_session.add(
            MACAccessControl(
                mac_address="AA:BB:CC:00:00:03",
                rule_type="blacklist",
            ),
        )
        await db_session.commit()

        stmt = select(MACAccessControl).where(
            MACAccessControl.rule_type == "blacklist",
            MACAccessControl.is_active.is_(True),
        )
        result = await db_session.execute(stmt)
        blocked = result.scalars().all()
        assert len(blocked) == 2

    @pytest.mark.asyncio
    async def test_deactivate_rule(self, db_session: AsyncSession):
        mac = MACAccessControl(
            mac_address="DE:AD:BE:EF:00:01",
            rule_type="blacklist",
        )
        db_session.add(mac)
        await db_session.commit()

        mac.is_active = False
        await db_session.commit()
        await db_session.refresh(mac)
        assert mac.is_active is False

    @pytest.mark.asyncio
    async def test_expiring_entry(self, db_session: AsyncSession):
        mac = MACAccessControl(
            mac_address="EX:PI:RE:00:00:01",
            rule_type="blacklist",
            expires_at=datetime.now() + timedelta(hours=24),
        )
        db_session.add(mac)
        await db_session.commit()
        await db_session.refresh(mac)

        assert mac.expires_at is not None

    @pytest.mark.asyncio
    async def test_query_by_username(self, db_session: AsyncSession):
        db_session.add(
            MACAccessControl(
                mac_address="US:ER:00:00:00:01",
                rule_type="blacklist",
                username="student01",
            ),
        )
        db_session.add(
            MACAccessControl(
                mac_address="US:ER:00:00:00:02",
                rule_type="blacklist",
                username="student02",
            ),
        )
        await db_session.commit()

        stmt = select(MACAccessControl).where(
            MACAccessControl.username == "student01",
        )
        result = await db_session.execute(stmt)
        found = result.scalars().all()
        assert len(found) == 1
