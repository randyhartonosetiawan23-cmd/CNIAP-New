# ==============================================================================
# Tests: Config Domain - Campus NMS vNext
# ==============================================================================
# Purpose: Tests for ConfigSnapshot, ConfigBackup, ConfigDiff
# Coverage: Snapshot creation, retrieval, hashing, backup management
# ==============================================================================

import hashlib
from datetime import UTC, datetime

import pytest
import pytest_asyncio
from app.domains.config.models.config_models import ConfigSnapshot, ConfigType
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

# ==============================================================================
# Fixtures
# ==============================================================================


@pytest_asyncio.fixture
async def sample_config_snapshot(db_session: AsyncSession) -> ConfigSnapshot:
    """Fixture: Create a sample config snapshot."""
    content = (
        "hostname Router-01\ninterface Gi0/0\n ip address 192.168.1.1 255.255.255.0"
    )
    content_hash = hashlib.sha256(content.encode()).hexdigest()

    snapshot = ConfigSnapshot(
        device_id=1,
        device_name="Router-01",
        config_type=ConfigType.RUNNING,
        content=content,
        hash=content_hash,
        version=1,
        created_at=datetime.now(UTC),
    )
    db_session.add(snapshot)
    await db_session.commit()
    await db_session.refresh(snapshot)
    return snapshot


# ==============================================================================
# ConfigSnapshot Tests
# ==============================================================================


class TestConfigSnapshot:
    """Test suite for config snapshot operations."""

    @pytest.mark.asyncio
    async def test_create_snapshot(self, db_session: AsyncSession) -> None:
        """Test: Create new config snapshot."""
        content = "hostname Switch-Core\nvlan 10\n name Data"
        content_hash = hashlib.sha256(content.encode()).hexdigest()

        snapshot = ConfigSnapshot(
            device_id=2,
            device_name="Switch-Core",
            config_type="startup",
            content=content,
            hash=content_hash,
        )
        db_session.add(snapshot)
        await db_session.commit()
        await db_session.refresh(snapshot)

        assert snapshot.id is not None
        assert snapshot.config_type == ConfigType.STARTUP
        assert snapshot.hash == content_hash

    @pytest.mark.asyncio
    async def test_get_latest_snapshot(
        self, db_session: AsyncSession, sample_config_snapshot: ConfigSnapshot
    ) -> None:
        """Test: Retrieve the latest snapshot for a device."""
        # Add a newer snapshot
        new_content = (
            "hostname Router-01\ninterface Gi0/0\n ip address 10.0.0.1 255.255.255.0"
        )
        new_hash = hashlib.sha256(new_content.encode()).hexdigest()

        newer_snapshot = ConfigSnapshot(
            device_id=sample_config_snapshot.device_id,
            device_name=sample_config_snapshot.device_name,
            config_type=ConfigType.RUNNING,
            content=new_content,
            hash=new_hash,
            version=2,
            created_at=datetime.now(UTC),
        )
        db_session.add(newer_snapshot)
        await db_session.commit()

        # Query latest
        stmt = (
            select(ConfigSnapshot)
            .where(
                ConfigSnapshot.device_id == sample_config_snapshot.device_id,
                ConfigSnapshot.config_type == ConfigType.RUNNING,
            )
            .order_by(ConfigSnapshot.version.desc())
            .limit(1)
        )

        result = await db_session.execute(stmt)
        latest = result.scalar_one_or_none()

        assert latest is not None
        assert latest.version == 2
        assert latest.content == new_content

    @pytest.mark.asyncio
    async def test_snapshot_hashing(self, db_session: AsyncSession) -> None:
        """Test: Verify hash consistency."""
        content = "simple config"
        expected_hash = hashlib.sha256(content.encode()).hexdigest()

        snapshot = ConfigSnapshot(
            device_id=3,
            device_name="Test-Device",
            content=content,
            hash=expected_hash,
        )

        assert snapshot.hash == expected_hash

    @pytest.mark.asyncio
    async def test_dry_run(
        self, db_session: AsyncSession, sample_config_snapshot: ConfigSnapshot
    ) -> None:
        """Test: Compare target config with latest running config (Dry Run)."""
        from app.domains.config.services.config_service import config_service

        # Current is "hostname Router-01\ninterface Gi0/0\n ip address 192.168.1.1 255.255.255.0"
        target_config = "hostname Router-01\ninterface Gi0/0\n ip address 10.10.10.1 255.255.255.255"

        diff = await config_service.dry_run(
            db_session, sample_config_snapshot.device_id, target_config
        )

        # Expected: -ip address 192..., +ip address 10...
        assert diff.lines_removed >= 1
        assert diff.lines_added >= 1
        assert "- ip address 192.168.1.1" in diff.diff_text
        assert "+ ip address 10.10.10.1" in diff.diff_text

    @pytest.mark.asyncio
    async def test_pull_config_not_implemented(self, db_session: AsyncSession) -> None:
        """Test: pull_config raises NotImplementedError (Mock check)."""
        from app.domains.config.services.config_service import config_service

        with pytest.raises(NotImplementedError):
            await config_service.pull_config(
                db_session, device_id=99, device_ip="1.1.1.1"
            )
