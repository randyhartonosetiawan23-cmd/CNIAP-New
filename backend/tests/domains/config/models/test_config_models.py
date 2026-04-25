# ==============================================================================
# Tests: Config Snapshot Models - CNIAP Enterprise v0.9
# ==============================================================================
# Purpose: Test ConfigSnapshot, ConfigDiff, ConfigType enum
# ==============================================================================

import uuid
from typing import TYPE_CHECKING

import pytest
from app.domains.config.models.config_models import (
    ConfigDiff,
    ConfigSnapshot,
    ConfigType,
)
from sqlmodel import select

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

# ==============================================================================
# Enum Tests
# ==============================================================================


class TestConfigTypeEnum:
    """Tests for ConfigType enum."""

    def test_values(self):
        assert ConfigType.RUNNING == "running"
        assert ConfigType.STARTUP == "startup"
        assert ConfigType.CANDIDATE == "candidate"

    def test_count(self):
        assert len(ConfigType) == 3


# ==============================================================================
# Schema Tests
# ==============================================================================


class TestConfigDiff:
    """Tests for ConfigDiff schema (non-table model)."""

    def test_create(self):
        diff = ConfigDiff(
            lines_added=10,
            lines_removed=3,
            diff_text="+ interface vlan 20\n- interface vlan 10",
        )
        assert diff.lines_added == 10
        assert diff.lines_removed == 3
        assert "vlan 20" in diff.diff_text


# ==============================================================================
# ConfigSnapshot Instantiation Tests
# ==============================================================================


class TestConfigSnapshotInstantiation:
    """Tests for ConfigSnapshot model."""

    def test_defaults(self):
        snap = ConfigSnapshot(
            device_id=1,
            device_name="switch-01",
            content="hostname switch-01",
            hash="abc123sha256",
        )
        assert snap.config_type == ConfigType.RUNNING
        assert snap.version == 1
        assert snap.created_by == "system"
        assert isinstance(snap.id, uuid.UUID)

    def test_full_creation(self):
        snap = ConfigSnapshot(
            device_id=5,
            device_name="router-core",
            config_type=ConfigType.STARTUP,
            content="interface loopback0\n ip address 1.1.1.1 255.255.255.255",
            version=3,
            created_by="admin",
            hash="sha256-full-content-hash",
        )
        assert snap.config_type == ConfigType.STARTUP
        assert snap.version == 3
        assert snap.created_by == "admin"


# ==============================================================================
# CRUD Tests (DB Integration)
# ==============================================================================


class TestConfigSnapshotCRUD:
    """Database integration tests for ConfigSnapshot."""

    @pytest.mark.asyncio
    async def test_create_and_read(self, db_session: AsyncSession):
        snap = ConfigSnapshot(
            device_id=1,
            device_name="switch-lab",
            content="hostname switch-lab\ninterface vlan 1",
            hash="hash123",
        )
        db_session.add(snap)
        await db_session.commit()
        await db_session.refresh(snap)

        assert snap.id is not None
        assert snap.created_at is not None

    @pytest.mark.asyncio
    async def test_query_by_device(self, db_session: AsyncSession):
        for i in range(3):
            db_session.add(
                ConfigSnapshot(
                    device_id=42,
                    device_name="switch-42",
                    content=f"config v{i}",
                    hash=f"hash-{i}",
                    version=i + 1,
                ),
            )
        await db_session.commit()

        stmt = select(ConfigSnapshot).where(ConfigSnapshot.device_id == 42)
        result = await db_session.execute(stmt)
        snapshots = result.scalars().all()
        assert len(snapshots) == 3

    @pytest.mark.asyncio
    async def test_query_by_config_type(self, db_session: AsyncSession):
        db_session.add(
            ConfigSnapshot(
                device_id=1,
                device_name="d1",
                content="running",
                hash="h1",
                config_type=ConfigType.RUNNING,
            ),
        )
        db_session.add(
            ConfigSnapshot(
                device_id=1,
                device_name="d1",
                content="startup",
                hash="h2",
                config_type=ConfigType.STARTUP,
            ),
        )
        await db_session.commit()

        stmt = select(ConfigSnapshot).where(
            ConfigSnapshot.config_type == ConfigType.STARTUP,
        )
        result = await db_session.execute(stmt)
        found = result.scalars().all()
        assert all(s.config_type == ConfigType.STARTUP for s in found)
