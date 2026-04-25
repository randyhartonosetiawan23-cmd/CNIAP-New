from datetime import datetime
from enum import StrEnum
from uuid import UUID, uuid4

from sqlmodel import Field, SQLModel

from app.core.models.base import VersionedModelMixin


class ZtpStatus(StrEnum):
    PENDING = "pending"
    PROVISIONING = "provisioning"
    COMPLETED = "completed"
    FAILED = "failed"


class ZtpVendor(StrEnum):
    NETGEAR = "netgear"
    MIKROTIK = "mikrotik"
    GENERIC = "generic"


class ZtpProfileBase(SQLModel):
    name: str = Field(index=True)
    mac_address: str = Field(
        unique=True,
        index=True,
        description="MAC Address without colons or dashes",
    )
    template_id: int = Field(foreign_key="config_templates.id")
    target_ip: str | None = Field(
        default=None,
        description="Static IP to assign via DHCP",
    )
    vendor: ZtpVendor = Field(default=ZtpVendor.GENERIC)
    description: str | None = None


class ZtpProfile(ZtpProfileBase, VersionedModelMixin, table=True):
    __tablename__ = "automation_ztp_profile"

    id: UUID = Field(default_factory=uuid4, primary_key=True)
    status: ZtpStatus = Field(default=ZtpStatus.PENDING)
    last_seen: datetime | None = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

    # Logs/Result of provisioning
    provisioning_log: str | None = Field(default=None, max_length=5000)


class ZtpProfileCreate(ZtpProfileBase):
    pass


class ZtpProfileUpdate(SQLModel):
    name: str | None = None
    mac_address: str | None = None
    template_id: int | None = None
    target_ip: str | None = None
    vendor: ZtpVendor | None = None
    description: str | None = None
    status: ZtpStatus | None = None
