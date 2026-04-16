"""
Configuration Rollback Service.

Handles automated backup before deployment and rollback on failure.

Standards:
- OWASP ASVS V7.1: Audit logging
- Configuration versioning
"""


from datetime import UTC, datetime
from typing import TYPE_CHECKING
from uuid import UUID, uuid4

from pydantic import BaseModel
from sqlalchemy import select
from structlog import get_logger

from app.domains.automation.models.config_snapshot import (
    ConfigSnapshot,
    RollbackHistory,
    RollbackStatus,
)

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.rollback")


# ==============================================================================
# SCHEMAS
# ==============================================================================


class CreateSnapshotRequest(BaseModel):
    """Request to create a config snapshot."""

    device_id: int
    device_name: str
    config_type: str = "running"  # running, startup
    config_content: str
    triggered_by: str = "system"
    deployment_job_id: UUID | None = None


class RollbackRequest(BaseModel):
    """Request to rollback to a snapshot."""

    snapshot_id: UUID
    reason: str
    initiated_by: str


class SnapshotInfo(BaseModel):
    """Snapshot information response."""

    id: UUID
    device_id: int
    device_name: str
    config_type: str
    created_at: datetime
    triggered_by: str
    deployment_job_id: UUID | None = None
    size_bytes: int


# ==============================================================================
# SERVICE
# ==============================================================================


class RollbackService:
    """
    Configuration rollback and snapshot management.

    Features:
    - Automatic pre-deployment snapshots
    - Manual snapshot creation
    - Rollback execution
    - Rollback history tracking
    """

    async def create_snapshot(
        self,
        session: AsyncSession,
        request: CreateSnapshotRequest,
    ) -> ConfigSnapshot:
        """
        Create a configuration snapshot before deployment.

        Args:
            session: Database session
            request: Snapshot creation request

        Returns:
            Created snapshot
        """
        snapshot = ConfigSnapshot(
            id=uuid4(),
            device_id=request.device_id,
            device_name=request.device_name,
            config_type=request.config_type,
            config_content=request.config_content,
            triggered_by=request.triggered_by,
            deployment_job_id=request.deployment_job_id,
            created_at=datetime.now(UTC),
        )

        session.add(snapshot)
        await session.commit()
        await session.refresh(snapshot)

        logger.info(
            "rollback.snapshot_created",
            snapshot_id=str(snapshot.id),
            device_name=request.device_name,
            config_type=request.config_type,
        )

        return snapshot

    async def get_latest_snapshot(
        self,
        session: AsyncSession,
        device_id: int,
        config_type: str = "running",
    ) -> ConfigSnapshot | None:
        """Get the most recent snapshot for a device."""
        result = await session.execute(
            select(ConfigSnapshot)
            .where(ConfigSnapshot.device_id == device_id)
            .where(ConfigSnapshot.config_type == config_type)
            .order_by(ConfigSnapshot.created_at.desc())
            .limit(1),
        )
        return result.scalar_one_or_none()

    async def get_snapshot_by_id(
        self,
        session: AsyncSession,
        snapshot_id: UUID,
    ) -> ConfigSnapshot | None:
        """Get a snapshot by ID."""
        result = await session.execute(
            select(ConfigSnapshot).where(ConfigSnapshot.id == snapshot_id),
        )
        return result.scalar_one_or_none()

    async def list_snapshots(
        self,
        session: AsyncSession,
        device_id: int | None = None,
        limit: int = 50,
    ) -> list[ConfigSnapshot]:
        """List recent snapshots, optionally filtered by device."""
        query = (
            select(ConfigSnapshot)
            .order_by(ConfigSnapshot.created_at.desc())
            .limit(limit)
        )

        if device_id:
            query = query.where(ConfigSnapshot.device_id == device_id)

        result = await session.execute(query)
        return list(result.scalars().all())

    async def execute_rollback(
        self,
        session: AsyncSession,
        request: RollbackRequest,
    ) -> RollbackHistory:
        """
        Execute a rollback to a previous configuration.

        Args:
            session: Database session
            request: Rollback request

        Returns:
            Rollback history entry
        """
        # Get the snapshot
        snapshot = await self.get_snapshot_by_id(session, request.snapshot_id)
        if not snapshot:
            msg = f"Snapshot {request.snapshot_id} not found"
            raise ValueError(msg)

        # Create rollback history entry
        rollback = RollbackHistory(
            id=uuid4(),
            snapshot_id=snapshot.id,
            device_id=snapshot.device_id,
            device_name=snapshot.device_name,
            reason=request.reason,
            initiated_by=request.initiated_by,
            status=RollbackStatus.PENDING,
            started_at=datetime.now(UTC),
        )

        session.add(rollback)
        await session.commit()

        try:
            # [ZERO TRUST] Use Nornir Service (The Muscle)
            from app.domains.automation.services.nornir_service import (
                get_nornir_service,
            )

            nornir = await get_nornir_service(session)

            # Execute push (this handles driver selection internally)
            result = await nornir.push_config(
                device_name=snapshot.device_name,
                config=snapshot.config_content,
                dry_run=False,
            )

            if not result["success"]:
                msg = f"Nornir Push Failed: {result.get('error')}"
                raise RuntimeError(msg)

            # Log verify diff if available
            if result.get("diff"):
                logger.info("rollback.diff_applied", diff=result["diff"])

            # Update history
            rollback.status = RollbackStatus.SUCCESS
            rollback.finished_at = datetime.now(UTC)

        except Exception as e:
            rollback.status = RollbackStatus.FAILED
            rollback.error_message = str(e)
            rollback.finished_at = datetime.now(UTC)
            await session.commit()

            logger.exception(
                "rollback.failed",
                rollback_id=str(rollback.id),
                error=str(e),
            )
            raise

        return rollback

    async def get_rollback_history(
        self,
        session: AsyncSession,
        device_id: int | None = None,
        limit: int = 50,
    ) -> list[RollbackHistory]:
        """Get rollback history for a device or all devices."""
        query = (
            select(RollbackHistory)
            .order_by(RollbackHistory.started_at.desc())
            .limit(limit)
        )

        if device_id:
            query = query.where(RollbackHistory.device_id == device_id)

        result = await session.execute(query)
        return list(result.scalars().all())


# ==============================================================================
# SINGLETON
# ==============================================================================

rollback_service = RollbackService()
