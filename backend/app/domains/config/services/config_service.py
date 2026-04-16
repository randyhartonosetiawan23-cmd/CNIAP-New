"""
[C06-FIX] Network Configuration Management Service.

Provides configuration management operations using Nornir framework.
"""

import difflib
import hashlib
from typing import TYPE_CHECKING

from sqlmodel import select
from structlog import get_logger

from app.domains.config.models.config_models import (
    ConfigDiff,
    ConfigSnapshot,
    ConfigType,
)

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.config")


class ConfigService:
    """
    Service for Network Configuration Management (NCM).

    [C06-FIX] Now includes real Nornir-based config pull implementation.
    """

    async def pull_config(
        self,
        session: AsyncSession,
        device_id: int,
        device_ip: str,
        device_type: str = "mikrotik",
    ) -> ConfigSnapshot:
        """
        [C06-FIX] Pull running-config from device using Nornir.

        Args:
            session: Database session
            device_id: NAS device ID
            device_ip: Device IP address
            device_type: Vendor type (mikrotik, cisco, juniper, etc.)

        Returns:
            ConfigSnapshot with pulled configuration

        Raises:
            ConnectionError: If device is unreachable
            ValueError: If config pull fails
        """
        from app.domains.automation.services.nornir_service import NornirService

        logger.info(
            "config.pull.started",
            device_id=device_id,
            device_ip=device_ip,
            device_type=device_type,
        )

        # Initialize Nornir service
        nornir_svc = NornirService(session)
        await nornir_svc.initialize()

        try:
            # Get device name from NAS table
            from app.domains.radius.models import Nas

            nas = await session.get(Nas, device_id)
            if not nas:
                msg = f"Device ID {device_id} not found in NAS table"
                raise ValueError(msg)

            device_name = nas.nasname

            # Use Nornir to backup/pull config
            result = await nornir_svc.backup_device(device_name)

            if not result.get("success"):
                error_msg = result.get("error", "Unknown error during config pull")
                logger.error(
                    "config.pull.failed",
                    device_id=device_id,
                    device_name=device_name,
                    error=error_msg,
                )
                msg = f"Config pull failed: {error_msg}"
                raise ValueError(msg)

            config_content = result.get("config", "")

            if not config_content:
                msg = "Empty configuration received from device"
                raise ValueError(msg)

            # Create snapshot with the pulled config
            snapshot = await self.create_snapshot(
                session=session,
                device_id=device_id,
                device_name=device_name,
                content=config_content,
                config_type=ConfigType.RUNNING,
                created_by="config_pull",
            )

            logger.info(
                "config.pull.success",
                device_id=device_id,
                device_name=device_name,
                snapshot_id=snapshot.id,
                version=snapshot.version,
                config_size=len(config_content),
            )

            return snapshot

        finally:
            await nornir_svc.close()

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
        self,
        session: AsyncSession,
        device_id: int,
        target_config: str,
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
            ),
        )

        added = sum(
            1 for line in diff if line.startswith("+") and not line.startswith("+++")
        )
        removed = sum(
            1 for line in diff if line.startswith("-") and not line.startswith("---")
        )

        return ConfigDiff(
            lines_added=added,
            lines_removed=removed,
            diff_text="\n".join(diff),
        )


config_service = ConfigService()
