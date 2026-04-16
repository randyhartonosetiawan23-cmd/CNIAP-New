from datetime import datetime

from pydantic import ConfigDict
from sqlalchemy import Column, DateTime
from sqlmodel import Field, SQLModel


class SystemSetting(SQLModel, table=True):
    """
    Dynamic System Configuration.
    Stores runtime settings for SMTP, Zabbix, Integrations, etc.
    """

    __tablename__ = "system_settings"

    key: str = Field(primary_key=True, max_length=100)
    value: str = Field(description="Value stored as string")
    group: str = Field(index=True, max_length=50, description="e.g. smtp, zabbix")
    type: str = Field(default="string", description="string, int, bool, json")
    description: str | None = None
    is_secret: bool = Field(
        default=False,
        description="If true, value is masked in API",
    )

    updated_at: datetime = Field(
        default_factory=datetime.utcnow,
        sa_column=Column(DateTime(timezone=True), onupdate=datetime.utcnow),
    )
    updated_by: str | None = None

    model_config = ConfigDict(arbitrary_types_allowed=True)
