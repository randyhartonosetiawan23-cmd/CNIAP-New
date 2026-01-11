import difflib
import hashlib
from datetime import UTC, datetime

from app.domains.config.models import ConfigDiff, ConfigSnapshot, ConfigType
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select
from structlog import get_logger

logger = get_logger("service.config")


class ConfigService:
    """
    Service for Network Configuration Management (NCM).
    """

    async def pull_config(
        self,
        session: AsyncSession,
        device_id: int,
        device_ip: str,
        device_type: str = "mikrotik",
    ) -> ConfigSnapshot:
        """
        Pull running-config from device.

        [MOCK] Currently returns a mocked configuration based on device type.
        """
        # [STRICT] No Mock Data
        # Real implementation requires Nornir/Netmiko integration here.
        # Ensure we don't return fake data.
        raise NotImplementedError("Network Driver for config pull not implemented yet.")

        snapshot = await self.create_snapshot(
            session,
            device_id=device_id,
            device_name=f"Device-{device_id}",  # Lookup actual name in prod
            device_name=f"Device-{device_id}",  # Lookup actual name in prod
            content="", # Empty until implemented
            config_type=ConfigType.RUNNING,
        )

        return snapshot

    async def create_snapshot(
        self,
        session: AsyncSession,
        device_id: int,
        device_name: str,
        content: str,
        config_type: ConfigType = ConfigType.RUNNING,
        created_by: str = "system",
    ) -> ConfigSnapshot:
        """Save a new config snapshot."""

        # Calculate Hash
        content_hash = hashlib.sha256(content.encode()).hexdigest()

        # Check if identical to last snapshot to avoid spam
        stmt = (
            select(ConfigSnapshot)
            .where(
                ConfigSnapshot.device_id == device_id,
                ConfigSnapshot.config_type == config_type,
            )
            .order_by(ConfigSnapshot.version.desc())
        )

        last_snap = (await session.execute(stmt)).scalar_one_or_none()

        version = 1
        if last_snap:
            if last_snap.hash == content_hash:
                logger.info("config.snapshot.skipped", reason="unchanged")
                return last_snap
            version = last_snap.version + 1

        snapshot = ConfigSnapshot(
            device_id=device_id,
            device_name=device_name,
            config_type=config_type,
            content=content,
            version=version,
            created_by=created_by,
            hash=content_hash,
        )

        session.add(snapshot)
        await session.commit()
        await session.refresh(snapshot)

        logger.info("config.snapshot.created", version=version, device=device_name)
        return snapshot

    async def dry_run(
        self, session: AsyncSession, device_id: int, target_config: str
    ) -> ConfigDiff:
        """
        Compare target config with latest running config.
        """
        stmt = (
            select(ConfigSnapshot)
            .where(
                ConfigSnapshot.device_id == device_id,
                ConfigSnapshot.config_type == ConfigType.RUNNING,
            )
            .order_by(ConfigSnapshot.version.desc())
        )

        current = (await session.execute(stmt)).scalar_one_or_none()
        current_content = current.content if current else ""

        diff = list(
            difflib.unified_diff(
                current_content.splitlines(),
                target_config.splitlines(),
                fromfile="Current",
                tofile="Target",
                lineterm="",
            )
        )

        added = sum(
            1 for line in diff if line.startswith("+") and not line.startswith("+++")
        )
        removed = sum(
            1 for line in diff if line.startswith("-") and not line.startswith("---")
        )

        return ConfigDiff(
            lines_added=added, lines_removed=removed, diff_text="\n".join(diff)
        )


config_service = ConfigService()
