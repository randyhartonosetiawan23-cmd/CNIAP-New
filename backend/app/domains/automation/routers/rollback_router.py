"""Rollback API Router.

REST endpoints for configuration rollback and snapshots.
"""

# [DATE: 2026-07-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Resolve rollback endpoint UUID annotations at runtime.
# REASON  : Pydantic 2.13 requires endpoint types while generating OpenAPI.
# IMPACT  : Rollback OpenAPI metadata; rollback HTTP contracts unchanged.
# REF     : none

from typing import TYPE_CHECKING, Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from structlog import get_logger

from app.api.deps import get_current_user
from app.core.db import get_db
from app.domains.automation.services.rollback_service import (
    CreateSnapshotRequest,
    RollbackRequest,
    rollback_service,
)

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

    from app.domains.identity.models.user_model import AdminUser as User

logger = get_logger("router.rollback")

router = APIRouter(prefix="", tags=["Rollback"])


# ==============================================================================
# SCHEMAS
# ==============================================================================


class SnapshotResponse(BaseModel):
    """Snapshot info response."""

    id: str
    device_id: int
    device_name: str
    config_type: str
    created_at: str
    triggered_by: str
    size_bytes: int


class RollbackResponse(BaseModel):
    """Rollback execution response."""

    id: str
    snapshot_id: str
    device_name: str
    status: str
    started_at: str
    finished_at: str | None = None


class RollbackHistoryResponse(BaseModel):
    """List of rollback history."""

    total: int
    items: list[RollbackResponse]


# ==============================================================================
# ENDPOINTS
# ==============================================================================


@router.get(
    "/snapshots",
    summary="List Config Snapshots",
)
async def list_snapshots(
    session: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
    device_id: int | None = None,
    limit: int = 50,
) -> dict:
    """List configuration snapshots.

    Optionally filter by device.
    """
    snapshots = await rollback_service.list_snapshots(
        session=session,
        device_id=device_id,
        limit=limit,
    )

    return {
        "total": len(snapshots),
        "items": [
            {
                "id": str(s.id),
                "device_id": s.device_id,
                "device_name": s.device_name,
                "config_type": s.config_type,
                "created_at": s.created_at.isoformat(),
                "triggered_by": s.triggered_by,
                "size_bytes": s.size_bytes,
            }
            for s in snapshots
        ],
    }


@router.get(
    "/snapshots/{snapshot_id}",
    summary="Get Snapshot Details",
)
async def get_snapshot(
    snapshot_id: UUID,
    session: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """Get snapshot details including config content.
    """
    snapshot = await rollback_service.get_snapshot_by_id(session, snapshot_id)

    if not snapshot:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Snapshot not found",
        )

    return {
        "id": str(snapshot.id),
        "device_id": snapshot.device_id,
        "device_name": snapshot.device_name,
        "config_type": snapshot.config_type,
        "config_content": snapshot.config_content,
        "created_at": snapshot.created_at.isoformat(),
        "triggered_by": snapshot.triggered_by,
        "size_bytes": snapshot.size_bytes,
    }


@router.post(
    "/snapshots",
    summary="Create Manual Snapshot",
    status_code=status.HTTP_201_CREATED,
)
async def create_snapshot(
    request: CreateSnapshotRequest,
    session: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """Create a manual configuration snapshot.
    """
    snapshot = await rollback_service.create_snapshot(session, request)

    logger.info(
        "rollback.snapshot_created_manual",
        snapshot_id=str(snapshot.id),
        device_name=request.device_name,
        user=current_user.username,
    )

    return {
        "id": str(snapshot.id),
        "device_name": snapshot.device_name,
        "created_at": snapshot.created_at.isoformat(),
    }


@router.post(
    "/execute",
    summary="Execute Rollback",
)
async def execute_rollback(
    request: RollbackRequest,
    session: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """Execute a rollback to a previous configuration.

    This will push the snapshot config back to the device.
    """
    try:
        rollback = await rollback_service.execute_rollback(session, request)

        logger.info(
            "rollback.executed",
            rollback_id=str(rollback.id),
            snapshot_id=str(request.snapshot_id),
            user=current_user.username,
        )

        return {
            "id": str(rollback.id),
            "snapshot_id": str(rollback.snapshot_id),
            "device_name": rollback.device_name,
            "status": rollback.status.value,
            "started_at": rollback.started_at.isoformat(),
            "finished_at": rollback.finished_at.isoformat()
            if rollback.finished_at
            else None,
        }

    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e),
        ) from e


@router.get(
    "/history",
    summary="Get Rollback History",
)
async def get_rollback_history(
    session: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
    device_id: int | None = None,
    limit: int = 50,
) -> dict:
    """Get rollback execution history.
    """
    history = await rollback_service.get_rollback_history(
        session=session,
        device_id=device_id,
        limit=limit,
    )

    return {
        "total": len(history),
        "items": [
            {
                "id": str(h.id),
                "snapshot_id": str(h.snapshot_id),
                "device_name": h.device_name,
                "reason": h.reason,
                "status": h.status.value,
                "started_at": h.started_at.isoformat(),
                "finished_at": h.finished_at.isoformat() if h.finished_at else None,
                "error_message": h.error_message,
            }
            for h in history
        ],
    }
