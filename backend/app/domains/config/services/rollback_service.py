"""
Rollback Service.

[CONFIG] Managing configuration versions and rollbacks.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime

from structlog import get_logger

logger = get_logger("config.rollback")


@dataclass
class ConfigVersion:
    version_id: int
    device_id: int
    content: str
    created_at: datetime
    created_by: str


class RollbackService:
    """
    Service for configuration version control.
    """

    async def create_version(
        self, device_id: int, content: str, user: str
    ) -> ConfigVersion:
        """
        Save a new configuration version.
        """
        # Save to DB
        return ConfigVersion(1, device_id, content, datetime.now(UTC), user)

    async def rollback(self, device_id: int, version_id: int) -> bool:
        """
        Restore a specific configuration version to a device.
        """
        logger.info("Rolling back device", device_id=device_id, version=version_id)
        # 1. Fetch Version
        # 2. Push to DeployerService
        return True


rollback_service = RollbackService()
