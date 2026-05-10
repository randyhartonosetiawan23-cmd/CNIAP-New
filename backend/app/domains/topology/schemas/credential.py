from datetime import datetime
from typing import TYPE_CHECKING, Literal

from pydantic import BaseModel, ConfigDict, Field

if TYPE_CHECKING:
    pass


# Base Schema
class DeviceCredentialBase(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    description: str | None = None
    protocol: Literal["ssh", "snmp_v2", "snmp_v3", "telnet", "api"] = "ssh"

    port: int | None = 22
    username: str | None = None

    # SNMP v2
    community: str | None = None

    # SNMP v3
    security_level: str | None = "authPriv"
    auth_protocol: str | None = "SHA256"
    priv_protocol: str | None = "AES256"

    # API
    api_key: str | None = None


# Create Schema (Input)
class DeviceCredentialCreate(DeviceCredentialBase):
    password: str | None = None  # Plain text to be encrypted
    private_key: str | None = None

    auth_password: str | None = None
    priv_password: str | None = None
    api_secret: str | None = None


# Update Schema
class DeviceCredentialUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    protocol: str | None = None

    port: int | None = None
    username: str | None = None
    password: str | None = None  # If provided, update. If None, keep existing.
    private_key: str | None = None

    community: str | None = None

    security_level: str | None = None
    auth_protocol: str | None = None
    auth_password: str | None = None
    priv_protocol: str | None = None
    priv_password: str | None = None

    api_key: str | None = None
    api_secret: str | None = None


# Read Schema (Output)
class DeviceCredentialRead(DeviceCredentialBase):
    id: int
    device_count: int = 0  # Computed
    created_at: datetime
    updated_at: datetime | None = None
    last_used: datetime | None = None  # Placeholder

    # Do NOT return actual secrets
    has_password: bool = False
    has_private_key: bool = False

    model_config = ConfigDict(from_attributes=True)


# Group Schema (Simple placeholder as requested by Frontend)
class DeviceGroupRead(BaseModel):
    id: str
    name: str
    description: str
    credential_id: str
    devices: list[str]
    device_count: int
