from typing import Any

from pydantic import BaseModel


class SystemSettingCreate(BaseModel):
    key: str
    value: str
    group: str
    type: str = "string"
    description: str | None = None
    is_secret: bool = False


class SystemSettingUpdate(BaseModel):
    value: Any


class SystemSettingRead(BaseModel):
    key: str
    value: Any
    group: str
    type: str
    description: str | None
    is_secret: bool


class SettingsGroupUpdate(BaseModel):
    """Bulk update settings for a specific group (e.g. SMTP config form)"""

    settings: dict[str, Any]
