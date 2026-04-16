from uuid import UUID
"""
Configuration Snapshot Models.

Database models for storing configuration snapshots and rollback history.
"""

from enum import StrEnum
from typing import TYPE_CHECKING

from datetime import datetime
from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy import Enum as SQLEnum
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.models.base import Base

class RollbackStatus(StrEnum):
    """Rollback execution status."""

    PENDING = "pending"
    IN_PROGRESS = "in_progress"
    SUCCESS = "success"
    FAILED = "failed"
    CANCELLED = "cancelled"


class ConfigSnapshot(Base):
    """
    Configuration snapshot for rollback support.

    Stores device configuration before deployments to enable rollback.
    """

    __tablename__ = "automation_config_snapshot"

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True)

    # Device reference
    device_id: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    device_name: Mapped[str] = mapped_column(String(255), nullable=False)

    # Snapshot content
    config_type: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
        default="running",
    )
    config_content: Mapped[str] = mapped_column(Text, nullable=False)

    # Metadata
    triggered_by: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
        default="system",
    )
    deployment_job_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True),
        nullable=True,
    )

    # Timestamps
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )

    # Relationships
    rollbacks: Mapped[list[RollbackHistory]] = relationship(
        "RollbackHistory",
        back_populates="snapshot",
        lazy="selectin",
    )

    def __repr__(self) -> str:
        return f"<ConfigSnapshot(id={self.id}, device={self.device_name}, type={self.config_type})>"

    @property
    def size_bytes(self) -> int:
        """Get size of config content in bytes."""
        return len(self.config_content.encode("utf-8"))


class RollbackHistory(Base):
    """
    Rollback execution history.

    Tracks all rollback attempts and their results.
    """

    __tablename__ = "automation_rollback_history"

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True)

    # Snapshot reference
    snapshot_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("automation_config_snapshot.id"),
        nullable=False,
    )

    # Device info (denormalized for history)
    device_id: Mapped[int] = mapped_column(Integer, nullable=False)
    device_name: Mapped[str] = mapped_column(String(255), nullable=False)

    # Rollback details
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    initiated_by: Mapped[str] = mapped_column(String(100), nullable=False)

    # Status
    status: Mapped[RollbackStatus] = mapped_column(
        SQLEnum(RollbackStatus),
        nullable=False,
        default=RollbackStatus.PENDING,
    )
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Timestamps
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )
    finished_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    # Relationships
    snapshot: Mapped[ConfigSnapshot] = relationship(
        "ConfigSnapshot",
        back_populates="rollbacks",
    )

    def __repr__(self) -> str:
        return f"<RollbackHistory(id={self.id}, device={self.device_name}, status={self.status})>"

    @property
    def duration_seconds(self) -> float | None:
        """Get rollback duration in seconds."""
        if self.finished_at and self.started_at:
            return (self.finished_at - self.started_at).total_seconds()
        return None
