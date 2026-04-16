import uuid
from datetime import datetime
from enum import StrEnum

from sqlalchemy import Column, DateTime, Text
from sqlmodel import Field, SQLModel


class ConfigType(StrEnum):
    RUNNING = "running"
    STARTUP = "startup"
    CANDIDATE = "candidate"


class ConfigSnapshot(SQLModel, table=True):
    __tablename__ = "config_snapshots"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True, index=True)
    device_id: int = Field(
        index=True,
    )  # Linked to Nas.id (but avoiding FK for loose coupling/mock)
    device_name: str = Field(index=True)
    config_type: ConfigType = Field(default=ConfigType.RUNNING)
    content: str = Field(sa_column=Column(Text, nullable=False))
    version: int = Field(default=1)
    created_at: datetime = Field(
        default_factory=datetime.utcnow,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    created_by: str | None = Field(default="system")
    hash: str = Field(description="SHA256 hash of content")


class ConfigDiff(SQLModel):
    lines_added: int
    lines_removed: int
    diff_text: str
