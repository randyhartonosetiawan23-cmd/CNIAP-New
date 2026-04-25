# ruff: noqa: I001

from sqlalchemy import Column, DateTime, func
from sqlmodel import Field, SQLModel

from app.core.datetime_utils import utcnow
from app.security.encryption import EncryptedString
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from datetime import datetime


# Models etc.


class DeviceCredential(SQLModel, table=True):
    """
    Device Management Credentials (SSH/SNMP).
    Encrypted storage for automation & access.
    """

    __tablename__ = "device_credentials"

    id: int | None = Field(default=None, primary_key=True)
    name: str = Field(index=True, max_length=100)
    description: str | None = Field(default=None, max_length=255)

    # Protocol Type
    protocol: str = Field(
        default="ssh",
        index=True,
        description="ssh, snmp_v2, snmp_v3, telnet, api",
    )

    # Authentication (Encrypted in DB ideally, simplified here for SQLModel)
    # In a real app, use backend logic to encrypt/decrypt these fields before/after DB.
    username: str | None = Field(default=None, max_length=100)
    password_enc: str | None = Field(
        default=None,
        sa_column=Column(EncryptedString(255)),
        description="Encrypted Password",
    )
    private_key_enc: str | None = Field(
        default=None,
        sa_column=Column(EncryptedString),
        description="Encrypted Private Key",
    )

    # Connection
    port: int = Field(default=22)

    # SNMP Specifics
    community: str | None = Field(default=None, max_length=100)
    security_level: str | None = Field(
        default="authPriv",
        description="noAuthNoPriv, authNoPriv, authPriv",
    )
    auth_protocol: str | None = Field(default="SHA256")
    auth_password_enc: str | None = Field(
        default=None,
        sa_column=Column(EncryptedString(255)),
    )
    priv_protocol: str | None = Field(default="AES256")
    priv_password_enc: str | None = Field(
        default=None,
        sa_column=Column(EncryptedString(255)),
    )

    # API Specifics
    api_key: str | None = Field(default=None, max_length=255)
    api_secret_enc: str | None = Field(
        default=None,
        sa_column=Column(EncryptedString(255)),
    )

    # Meta
    is_active: bool = Field(default=True)
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=func.now(),
            nullable=False,
        ),
    )
    updated_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), onupdate=func.now()),
    )
    created_by: str | None = Field(default=None, max_length=64)

    # Helper properties (Not stored)
    # device_count would be a relationship query
