from datetime import datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import Column, DateTime, Index, Integer, Text, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlmodel import Field, SQLModel

from app.domains.radius.models.radius_utils import utcnow


class CoAStatus(StrEnum):
    PENDING = "pending"
    SENT = "sent"
    SUCCESS = "success"
    FAILED = "failed"
    TIMEOUT = "timeout"


class CoAVerificationStatus(StrEnum):
    UNVERIFIED = "unverified"
    VERIFIED = "verified"
    FAILED = "failed"


class CoAAudit(SQLModel, table=True):
    """[AUDIT] Track CoA (Change of Authorization) requests and results."""

    __tablename__ = "coa_audit"
    __table_args__ = (
        # [2026-08-22] ADR-0004 Fase 4: durable dispatch idempotency;
        # NULL keys stay exempt from uniqueness.
        Index(
            "uq_coa_audit_idempotency_key",
            "idempotency_key",
            unique=True,
            postgresql_where=text("idempotency_key IS NOT NULL"),
        ),
    )

    id: int | None = Field(default=None, primary_key=True)

    username: str = Field(index=True, max_length=64)
    nas_ip: str = Field(index=True, max_length=45)
    request_type: str = Field(max_length=32)  # disconnect, change_bandwidth

    # What we sent
    attributes: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSONB, nullable=False, server_default=text("'{}'::jsonb")),
    )

    status: CoAStatus = Field(default=CoAStatus.PENDING, index=True)
    error_message: str | None = Field(default=None, sa_column=Column(Text))
    latency_ms: float | None = Field(default=None)

    # For correlation with Go Engine
    request_id: str = Field(index=True, max_length=64)

    # [2026-08-22] ADR-0004 Fase 4: audit-before-dispatch support.
    # Caller-supplied key; duplicate dispatch attempts collapse onto the
    # original audit row via the partial unique index.
    idempotency_key: str | None = Field(default=None, max_length=128)
    retry_count: int = Field(
        default=0,
        sa_column=Column(Integer, nullable=False, server_default=text("0")),
    )
    dispatched_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
    )

    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            index=True,
        ),
    )
    updated_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), onupdate=text("now()")),
    )
    created_by: str | None = Field(default=None, max_length=64)

    # Post-action verification
    verification_status: CoAVerificationStatus | None = Field(
        default=None, max_length=16, index=True,
    )
    verified_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
    )


# [2026-05-05] Antigravity
# CHANGE  : Rebuild Pydantic model at runtime
# REASON  : Resolve forward references for datetime and JSONB fields that were causing
#           "class not fully defined" errors during API startup.
# IMPACT  : Radius CoA Audit feature and general API availability
# REF     : none
CoAAudit.model_rebuild()
