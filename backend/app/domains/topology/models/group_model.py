from typing import Any

from sqlalchemy import Column, Index, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlmodel import Field, SQLModel


class DeviceGroup(SQLModel, table=True):
    """
    Logical grouping of NAS devices.
    """

    __tablename__ = "device_groups"
    __table_args__ = (
        Index(
            "ix_device_groups_group_type",
            "group_type",
            postgresql_where=text("group_type IS NOT NULL"),
        ),
        Index("ix_device_groups_tags", "tags", postgresql_using="gin"),
        {"comment": "Alembic-managed since 2026-03-04 (was SQLModel.create_all)"},
    )

    id: int | None = Field(default=None, primary_key=True)
    name: str = Field(index=True, max_length=100)
    description: str | None = Field(default=None, max_length=500)

    # E.g. "location", "function", "vlan"
    group_type: str | None = Field(default=None, max_length=50)

    # Store arbitrary tags or filtering metadata for dynamic grouping
    tags: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSONB, nullable=False, server_default=text("'{}'::jsonb")),
    )
