"""
Device Access Control Models - MAC Address Blacklist.

[SECURITY] OWASP ASVS V2.8 - Zero Trust Device Control
"""

from __future__ import annotations

from datetime import UTC, datetime

from sqlalchemy import Column, DateTime, Index, text
from sqlmodel import Field, SQLModel


def utcnow() -> datetime:
    """Helper: timezone-aware UTC timestamp."""
    return datetime.now(UTC)


class MACAccessControl(SQLModel, table=True):
    """
    [ZERO TRUST] MAC address-based access control.

    Use Cases:
    - Blacklist stolen/compromised devices
    - Whitelist approved devices for sensitive areas
    - Block unauthorized devices on campus network

    Rule Precedence:
    1. Blacklist (always deny)
    2. Whitelist (allow if no blacklist match)
    3. Default allow (if no rules configured)
    """

    __tablename__ = "mac_access_controls"
    __table_args__ = (
        Index("ix_mac_access_mac", "mac_address"),
        Index("ix_mac_access_active", "is_active", "rule_type"),
    )

    id: int | None = Field(default=None, primary_key=True)

    # MAC Address (normalized to uppercase, colon-separated)
    mac_address: str = Field(
        max_length=17,
        nullable=False,
        index=True,
        description="MAC address (e.g., AA:BB:CC:DD:EE:FF)",
    )

    rule_type: str = Field(
        max_length=16,
        nullable=False,
        index=True,
        description="whitelist or blacklist",
    )

    # Optional: Reason for blacklist
    reason: str | None = Field(
        default=None,
        max_length=255,
        description="Reason for blacklist (e.g., 'Stolen device', 'Malware detected')",
    )

    # Associated username (if known)
    username: str | None = Field(
        default=None,
        max_length=64,
        index=True,
        description="RADIUS username associated with this MAC",
    )

    # Metadata
    description: str | None = Field(
        default=None,
        max_length=255,
        description="Human-readable note",
    )

    # Status
    is_active: bool = Field(
        default=True,
        index=True,
        description="Inactive rules are ignored",
    )

    expires_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
        description="Auto-remove from blacklist after this time",
    )

    # Audit
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()")),
    )
    created_by: str | None = Field(
        default=None,
        max_length=64,
        description="Admin username who created this rule",
    )
    updated_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), onupdate=text("now()")),
    )

    def __repr__(self) -> str:
        return (
            f"<MACAccessControl(id={self.id}, type={self.rule_type}, "
            f"mac={self.mac_address}, active={self.is_active})>"
        )
