"""
Configuration Snapshot Models.

Database models for storing configuration snapshots and rollback history.
"""

from datetime import datetime
from enum import StrEnum
from uuid import UUID

from sqlalchemy import DateTime, ForeignKey, Index, Integer, String, Text, text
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
    __table_args__ = (
        Index("ix_auto_snapshot_device_id", "device_id"),
        Index("ix_auto_snapshot_created_at", text("created_at DESC")),
        Index(
            "ix_auto_snapshot_deployment_job",
            "deployment_job_id",
            postgresql_where=text("deployment_job_id IS NOT NULL"),
        ),
        {"comment": "Alembic-managed since 2026-03-04 (was SQLModel.create_all)"},
    )

    id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )

    # Device reference
    device_id: Mapped[int] = mapped_column(Integer, nullable=False)
    device_name: Mapped[str] = mapped_column(String(255), nullable=False)

    # Snapshot content
    config_type: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
        default="running",
        server_default=text("'running'"),
    )
    config_content: Mapped[str] = mapped_column(Text, nullable=False)

    # Metadata
    triggered_by: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
        default="system",
        server_default=text("'system'"),
    )
    deployment_job_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True),
        nullable=True,
    )

    # Timestamps
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=text("now()"),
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
    __table_args__ = (
        Index("ix_rollback_history_snapshot_id", "snapshot_id"),
        Index("ix_rollback_history_device_id", "device_id"),
        Index("ix_rollback_history_status", "status"),
        Index("ix_rollback_history_started_at", text("started_at DESC")),
        {"comment": "Alembic-managed since 2026-03-04 (was SQLModel.create_all)"},
    )

    id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )

    # Snapshot reference
    snapshot_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("automation_config_snapshot.id", ondelete="CASCADE"),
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
        server_default=text("'pending'"),
    )
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Timestamps
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=text("now()"),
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
