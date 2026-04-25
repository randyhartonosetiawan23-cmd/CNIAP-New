"""
Device Configuration Backup Service
====================================
Pre-deployment backup and backup management for network devices.

This service handles device configuration backups, distinct from database
backups handled by app.services.backup_service.DatabaseBackupService.

For database backups, see:
    app.services.backup_service.DatabaseBackupService

Standards:
- Automatic backup before any deployment
- Backup retention policy
- Multi-vendor support
"""

from typing import TYPE_CHECKING, Any

from pydantic import BaseModel
from structlog import get_logger

from app.domains.automation.services.rollback_service import (
    CreateSnapshotRequest,
    rollback_service,
)

if TYPE_CHECKING:
    from uuid import UUID

    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.backup")


# ==============================================================================
# SCHEMAS
# ==============================================================================


class BackupRequest(BaseModel):
    """Request to create a manual backup."""

    device_id: int
    device_name: str
    backup_type: str = "running"  # running, startup, full
    triggered_by: str = "manual"


class BackupResult(BaseModel):
    """Result of a backup operation."""

    success: bool
    snapshot_id: UUID | None = None
    device_name: str
    backup_type: str
    size_bytes: int = 0
    error: str | None = None


class BackupBatchResult(BaseModel):
    """Result of a batch backup operation."""

    total: int
    success: int
    failed: int
    results: list[BackupResult]


# ==============================================================================
# SERVICE
# ==============================================================================


class BackupService:
    """
    Configuration backup management.

    Features:
    - Pre-deployment automatic backup
    - Manual backup trigger
    - Batch backup for multiple devices
    - Backup retention management
    """

    async def backup_before_deploy(
        self,
        session: AsyncSession,
        device_id: int,
        device_name: str,
        current_config: str,
        deployment_job_id: UUID,
    ) -> UUID:
        """
        Create automatic backup before deployment.

        This is called by the deployment service before pushing changes.

        Args:
            session: Database session
            device_id: Target device ID
            device_name: Device hostname
            current_config: Current running config
            deployment_job_id: Associated deployment job

        Returns:
            Snapshot ID for rollback reference
        """
        request = CreateSnapshotRequest(
            device_id=device_id,
            device_name=device_name,
            config_type="running",
            config_content=current_config,
            triggered_by="pre_deploy_backup",
            deployment_job_id=deployment_job_id,
        )

        snapshot = await rollback_service.create_snapshot(session, request)

        logger.info(
            "backup.pre_deploy_created",
            snapshot_id=str(snapshot.id),
            device_name=device_name,
            deployment_job_id=str(deployment_job_id),
        )

        return snapshot.id

    async def create_manual_backup(
        self,
        session: AsyncSession,
        request: BackupRequest,
    ) -> BackupResult:
        """
        Create a manual backup of device configuration.

        Args:
            session: Database session
            request: Backup request

        Returns:
            Backup result
        """
        try:
            # [ZERO TRUST] Fetch current config from device via Nornir
            config_content = await self._fetch_device_config(
                session,
                request.device_id,
                request.device_name,
                request.backup_type,
            )

            snapshot_request = CreateSnapshotRequest(
                device_id=request.device_id,
                device_name=request.device_name,
                config_type=request.backup_type,
                config_content=config_content,
                triggered_by=request.triggered_by,
            )

            snapshot = await rollback_service.create_snapshot(session, snapshot_request)

            return BackupResult(
                success=True,
                snapshot_id=snapshot.id,
                device_name=request.device_name,
                backup_type=request.backup_type,
                size_bytes=len(config_content.encode("utf-8")),
            )

        except Exception as e:
            logger.exception(
                "backup.manual_failed",
                device_name=request.device_name,
                error=str(e),
            )
            return BackupResult(
                success=False,
                device_name=request.device_name,
                backup_type=request.backup_type,
                error=str(e),
            )

    async def backup_batch(
        self,
        session: AsyncSession,
        devices: list[dict[str, Any]],
        triggered_by: str = "batch",
    ) -> BackupBatchResult:
        """
        Backup multiple devices.

        Args:
            session: Database session
            devices: List of device dicts with id and name
            triggered_by: Who triggered the backup

        Returns:
            Batch result
        """
        results: list[BackupResult] = []

        for device in devices:
            request = BackupRequest(
                device_id=device["id"],
                device_name=device["name"],
                backup_type="running",
                triggered_by=triggered_by,
            )
            result = await self.create_manual_backup(session, request)
            results.append(result)

        success_count = sum(1 for r in results if r.success)

        logger.info(
            "backup.batch_completed",
            total=len(devices),
            success=success_count,
            failed=len(devices) - success_count,
        )

        return BackupBatchResult(
            total=len(devices),
            success=success_count,
            failed=len(devices) - success_count,
            results=results,
        )

    async def _fetch_device_config(
        self,
        session: AsyncSession,
        device_id: int,
        device_name: str,
        config_type: str,
    ) -> str:
        """
        Fetch configuration from device using Nornir.
        """
        from app.domains.automation.services.nornir_service import get_nornir_service

        nornir = await get_nornir_service(session)
        result = await nornir.backup_device(device_name)

        if not result["success"]:
            # If device is offline or unreachable, we propagate the error
            msg = f"Nornir Backup Failed: {result.get('error')}"
            raise RuntimeError(msg)

        return result.get("config", "")


# ==============================================================================
# SINGLETON
# ==============================================================================

backup_service = BackupService()
