# ==============================================================================
# Tests: ZTP Models - CNIAP Enterprise v0.9
# ==============================================================================
# Purpose: Test ZtpProfile, ZtpProfileCreate, ZtpProfileUpdate + enums
# ==============================================================================

from datetime import datetime
from typing import TYPE_CHECKING
from uuid import UUID

import pytest
import pytest_asyncio
from app.domains.automation.models.ztp_model import (
    ZtpProfile,
    ZtpProfileBase,
    ZtpProfileCreate,
    ZtpProfileUpdate,
    ZtpStatus,
    ZtpVendor,
)
from sqlmodel import select

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

# ==============================================================================
# Enum Tests
# ==============================================================================


class TestZtpEnums:
    """Tests for ZTP enums."""

    def test_ztp_status_values(self):
        assert ZtpStatus.PENDING == "pending"
        assert ZtpStatus.PROVISIONING == "provisioning"
        assert ZtpStatus.COMPLETED == "completed"
        assert ZtpStatus.FAILED == "failed"
        assert len(ZtpStatus) == 4

    def test_ztp_vendor_values(self):
        assert ZtpVendor.NETGEAR == "netgear"
        assert ZtpVendor.MIKROTIK == "mikrotik"
        assert ZtpVendor.GENERIC == "generic"
        assert len(ZtpVendor) == 3


# ==============================================================================
# Schema Tests
# ==============================================================================


class TestZtpProfileBase:
    """Tests for ZtpProfileBase schema."""

    def test_create(self):
        base = ZtpProfileBase(
            name="Switch-Floor1",
            mac_address="AABBCCDDEEFF",
            template_id=1,
        )
        assert base.vendor == ZtpVendor.GENERIC
        assert base.target_ip is None
        assert base.description is None

    def test_full(self):
        base = ZtpProfileBase(
            name="AP-Building-A",
            mac_address="112233445566",
            template_id=5,
            target_ip="10.0.1.100",
            vendor=ZtpVendor.MIKROTIK,
            description="Access point on floor 3",
        )
        assert base.vendor == ZtpVendor.MIKROTIK
        assert base.target_ip == "10.0.1.100"


class TestZtpProfileCreate:
    """Tests for ZtpProfileCreate schema."""

    def test_inherits_base(self):
        create = ZtpProfileCreate(
            name="New Device",
            mac_address="FFEEDDCCBBAA",
            template_id=2,
        )
        assert create.name == "New Device"
        assert create.vendor == ZtpVendor.GENERIC


class TestZtpProfileUpdate:
    """Tests for ZtpProfileUpdate schema."""

    def test_all_optional(self):
        update = ZtpProfileUpdate()
        assert update.name is None
        assert update.mac_address is None
        assert update.template_id is None
        assert update.target_ip is None
        assert update.vendor is None
        assert update.description is None
        assert update.status is None

    def test_partial_update(self):
        update = ZtpProfileUpdate(name="Updated", status=ZtpStatus.COMPLETED)
        assert update.name == "Updated"
        assert update.status == ZtpStatus.COMPLETED


# ==============================================================================
# ZtpProfile Instantiation Tests
# ==============================================================================


class TestZtpProfileInstantiation:
    """Tests for ZtpProfile model."""

    def test_defaults(self):
        profile = ZtpProfile(
            name="Test",
            mac_address="AABBCCDDEEFF",
            template_id=1,
        )
        assert isinstance(profile.id, UUID)
        assert profile.status == ZtpStatus.PENDING
        assert profile.last_seen is None
        assert profile.provisioning_log is None

    def test_uuid_unique(self):
        p1 = ZtpProfile(name="A", mac_address="111111111111", template_id=1)
        p2 = ZtpProfile(name="B", mac_address="222222222222", template_id=1)
        assert p1.id != p2.id


# ==============================================================================
# CRUD Tests (DB Integration)
# ==============================================================================


class TestZtpProfileCRUD:
    """Database integration tests for ZtpProfile."""

    @pytest_asyncio.fixture
    async def ztp_template(self, db_session: AsyncSession):
        """Create a ConfigTemplate for FK reference."""
        from app.domains.automation.models.automation_model import ConfigTemplate

        tpl = ConfigTemplate(name="ZTP-TPL", slug="ztp-tpl", content="test config")
        db_session.add(tpl)
        await db_session.commit()
        await db_session.refresh(tpl)
        return tpl

    @pytest.mark.asyncio
    async def test_create_and_read(self, db_session: AsyncSession, ztp_template):
        profile = ZtpProfile(
            name="Switch-Floor1",
            mac_address="AABB01020304",
            template_id=ztp_template.id,
        )
        db_session.add(profile)
        await db_session.commit()
        await db_session.refresh(profile)

        assert profile.id is not None
        assert profile.created_at is not None

    @pytest.mark.asyncio
    async def test_query_by_status(self, db_session: AsyncSession, ztp_template):
        db_session.add(
            ZtpProfile(
                name="P1",
                mac_address="AA0000000001",
                template_id=ztp_template.id,
                status=ZtpStatus.PENDING,
            ),
        )
        db_session.add(
            ZtpProfile(
                name="P2",
                mac_address="AA0000000002",
                template_id=ztp_template.id,
                status=ZtpStatus.COMPLETED,
            ),
        )
        await db_session.commit()

        stmt = select(ZtpProfile).where(ZtpProfile.status == ZtpStatus.PENDING)
        result = await db_session.execute(stmt)
        pending = result.scalars().all()
        assert all(p.status == ZtpStatus.PENDING for p in pending)

    @pytest.mark.asyncio
    async def test_update_status_and_log(self, db_session: AsyncSession, ztp_template):
        profile = ZtpProfile(
            name="Prov",
            mac_address="BB0000000001",
            template_id=ztp_template.id,
        )
        db_session.add(profile)
        await db_session.commit()

        profile.status = ZtpStatus.COMPLETED
        profile.provisioning_log = "Applied config OK"
        profile.last_seen = datetime.now()
        await db_session.commit()
        await db_session.refresh(profile)

        assert profile.status == ZtpStatus.COMPLETED
        assert "Applied" in profile.provisioning_log
