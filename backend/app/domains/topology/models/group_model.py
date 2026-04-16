from typing import Any

from sqlalchemy import Column, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlmodel import Field, SQLModel


class DeviceGroup(SQLModel, table=True):
    """
    Logical grouping of NAS devices.
    """

    __tablename__ = "device_groups"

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
