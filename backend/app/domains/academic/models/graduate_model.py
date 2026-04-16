import uuid
from datetime import datetime
from enum import StrEnum

from sqlalchemy import Column, DateTime, text
from sqlmodel import Field, SQLModel


class GraduateRuleStatus(StrEnum):
    PENDING = "pending"
    PROCESSED = "processed"
    FAILED = "failed"


class GraduateRule(SQLModel, table=True):
    """
    [GRADUATE] Configuration for auto-deactivating graduates.
    """

    __tablename__ = "academic_graduate_rules"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True, index=True)
    name: str = Field(
        max_length=100,
        index=True,
        description="Rule Name (e.g. Batch 2021)",
    )
    description: str | None = Field(default=None)

    target_batch_year: int = Field(
        index=True,
        description="Batch year to deactivate (e.g. 2021)",
    )

    scheduled_date: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False),
        description="When to execute this rule",
    )

    is_active: bool = Field(default=True, description="Master switch for this rule")
    status: GraduateRuleStatus = Field(default=GraduateRuleStatus.PENDING)

    executed_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
    )
    affected_count: int = Field(default=0, description="Number of users deactivated")

    created_at: datetime = Field(
        default_factory=datetime.now,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()")),
    )
    updated_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), onupdate=text("now()")),
    )
