"""Radius Models - CNIAP Enterprise v0.9
---------------------------------
File: radius_models.py
Purpose: Defines the database schema for FreeRADIUS integration and NMS enhancements.

Key Components:
1. Core Auth: RadCheck (Password), RadReply (Attributes)
2. Group Management: RadiusProfile (NMS Abstraction) -> RadUserGroup
3. Accounting: RadAcct (Session Logs), RadPostAuth (Auth Logs)
4. Infrastructure: Nas (Network Access Servers), NetworkEndpoint (IoT/Bypass)

Standard: FreeRADIUS v3.2 Schema Compatibility + NMS Enhancements.
Features: Rich Commenting (User Manager Style), Security Masking, Optimistic Locking.
"""

import ipaddress
import re
from datetime import datetime
from enum import StrEnum
from typing import TYPE_CHECKING, Any

from pydantic import field_validator
from sqlalchemy import (
    BigInteger,
    Column,
    DateTime,
    Index,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy import (
    Enum as SaEnum,
)
from sqlalchemy.dialects.postgresql import ARRAY, INET, JSONB
from sqlmodel import Field, Relationship, SQLModel

from app.core.models.base import VersionedModelMixin
from app.domains.radius.models.radius_utils import utcnow

# Removed EncryptedString import as we are using Cleartext for RADIUS/SNMP compatibility

if TYPE_CHECKING:
    from app.domains.radius.models.nas_interface import (
        NasInterfaceMonitoring,
        NasInterfaceTelemetry,
    )
    from app.domains.radius.models.radius_qos import RadiusBandwidthProfile
    from app.domains.topology.models.topology import Rack, Room, Site

# ==============================================================================
# ENUMS & CONSTANTS
# ==============================================================================

# Regex Validation MAC Address (Common formats: :, -, or none)
MAC_REGEX = re.compile(r"^([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})$")


class NasType(StrEnum):
    """Vendor Network Access Server (Dictionary Check)."""

    MIKROTIK = "mikrotik"
    CISCO = "cisco"
    RUIJIE = "ruijie"
    UBIQUITI = "ubiquiti"
    HP = "hp"
    ARUBA = "aruba"
    JUNIPER = "juniper"
    HUAWEI = "huawei"
    NETGEAR = "netgear"
    TPLINK = "tplink"
    DLINK = "dlink"
    FORTINET = "fortinet"
    CUSTOM = "custom"
    OTHER = "other"


class EndpointAuthMode(StrEnum):
    """Authentication Mode for Endpoint / IoT."""

    DOT1X = "dot1x"  # EAP-TLS / PEAP (High Security)
    HOTSPOT = "hotspot"  # Captive Portal
    MAB_BYPASS = "mab_bypass"  # Mac Auth Bypass (Printers/CCTV)
    STATIC_ONLY = "static_only"  # Inventory only, no RADIUS auth


class SnmpVersion(StrEnum):
    """SNMP Version for Polling."""

    V1 = "v1"
    V2C = "v2c"
    V3 = "v3"


class TrackingMode(StrEnum):
    """User Location Tracking Mode (Privacy vs Visibility)."""

    OFF = "off"  # Not tracked
    COARSE = "coarse"  # Log only building/floor changes
    FULL = "full"  # Log every AP change (Realtime)


# ==============================================================================
# 1. CORE AUTHENTICATION (User Settings)
# ==============================================================================


class RadCheck(SQLModel, table=True):
    """[AUTH] User credentials & personal checks.
    Table: radcheck (FreeRADIUS Standard)
    """

    __tablename__ = "radcheck"
    __table_args__ = (
        UniqueConstraint("username", "attribute", "op", name="uq_radcheck_user_attr"),
        Index("ix_radcheck_username", "username"),
    )

    id: int | None = Field(default=None, primary_key=True)

    username: str = Field(max_length=64, nullable=False)
    attribute: str = Field(max_length=64, nullable=False)

    # Operator standard RADIUS (:=, =, +=, ==, etc)
    op: str = Field(default=":=", max_length=2, nullable=False)

    # [SECURITY] Value credentials.
    # [SECURE SDLC] Recommended to store in Hash format (e.g. NT-Password)
    # rather than Cleartext-Password to minimize DB leak impact.
    value: str = Field(max_length=253, nullable=False)

    # [FEATURE] Rich Commenting ala User Manager
    comment: str | None = Field(
        default=None,
        max_length=255,
        description="Operational notes (e.g. 'Reset by Admin A', 'Ticket #123')",
    )

    # Audit
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            index=True,
        ),
    )
    updated_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), onupdate=text("now()")),
    )
    created_by: str | None = Field(default=None, max_length=64)

    # [FIX ANN101] Explicit self typing
    def __repr__(self: RadCheck) -> str:
        """[SECURITY] Masking value to prevent leak in logs."""
        return (
            f"<RadCheck(username='{self.username}', "
            f"attr='{self.attribute}', value='*****')>"
        )

    # --------------------------------------------------------------------------
    #  SECURITY HELPERS (OWASP ASVS Compliance)
    # --------------------------------------------------------------------------

    def is_sensitive_attribute(self) -> bool:
        """Check if this is a sensitive attribute (password/secret).

        Returns:
            True if attribute contains sensitive data

        OWASP ASVS V8.2.2: Data classification

        """
        from app.domains.radius.security import requires_encryption

        return requires_encryption(self.attribute)

    def get_sensitivity_level(self) -> str:
        """Get security classification for this attribute.

        Returns:
            Sensitivity level: public|internal|confidential|secret

        OWASP ASVS V8.2.2: Appropriate data classification

        """
        from app.domains.radius.security import get_attribute_sensitivity

        return get_attribute_sensitivity(self.attribute).value

    def get_required_permission(self) -> str:
        """Get minimum permission required to view/modify this attribute.

        Returns:
            Permission string

        OWASP ASVS V4.1.1: Access control enforcement

        """
        from app.domains.radius.security import get_required_permission

        return get_required_permission(self.attribute)

    def can_be_viewed_by(self, user_permissions: list[str]) -> bool:
        """Check if user has permission to view this attribute value.

        Args:
            user_permissions: List of user's permissions

        Returns:
            True if user can view

        OWASP ASVS V4.1.2: Context-based access control

        """
        required_perm = self.get_required_permission()
        return required_perm in user_permissions

    def get_masked_value(self) -> str:
        """Get masked value for safe display/logging.

        Returns:
            Original value or '******' if sensitive

        OWASP ASVS V7.1.3: Sensitive data not in logs

        """
        from app.domains.radius.security import mask_value_for_logging

        return mask_value_for_logging(self.attribute, self.value)


class RadReply(SQLModel, table=True):
    """[REPLY] User personal reply attributes (VLAN, Rate-Limit, etc).
    Table: radreply (FreeRADIUS Standard)
    """

    __tablename__ = "radreply"
    __table_args__ = (
        UniqueConstraint("username", "attribute", "op", name="uq_radreply_user_attr"),
        Index("ix_radreply_username", "username"),
    )

    id: int | None = Field(default=None, primary_key=True)

    username: str = Field(max_length=64, nullable=False)
    attribute: str = Field(max_length=64, nullable=False)
    op: str = Field(default="=", max_length=2, nullable=False)
    value: str = Field(max_length=253, nullable=False)

    # [FEATURE] Rich Commenting
    comment: str | None = Field(default=None, max_length=255)

    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            index=True,
        ),
    )
    updated_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), onupdate=text("now()")),
    )
    created_by: str | None = Field(default=None, max_length=64)

    def __repr__(self) -> str:
        return (
            f"<RadReply(username='{self.username}', "
            f"attr='{self.attribute}', value='{self.value}')>"
        )


class RadiusUserMetadata(SQLModel, VersionedModelMixin, table=True):
    """[NMS EXTENSION] Persistent metadata for RADIUS users.
    Logically separated from standard FreeRADIUS authentication tables.
    """

    __tablename__ = "radius_user_metadata"
    __table_args__ = (
        UniqueConstraint("username", name="uq_radius_user_metadata_username"),
    )

    id: int | None = Field(default=None, primary_key=True)
    username: str = Field(max_length=64, index=True, nullable=False)

    # Operational Data (Requested: "Name" column)
    full_name: str | None = Field(
        default=None,
        max_length=100,
        description="Display name for identification & management.",
    )
    phone_number: str | None = Field(default=None, max_length=20)
    department: str | None = Field(default=None, max_length=100)

    # Management state
    is_active: bool = Field(default=True)
    is_deleted: bool = Field(default=False)

    def __repr__(self) -> str:
        return (
            f"<RadiusUserMetadata(username='{self.username}', name='{self.full_name}')>"
        )


# ==============================================================================
# 2. PROFILING & GROUP MANAGEMENT (NMS-Native Abstraction)
# ==============================================================================


class RadiusProfile(SQLModel, VersionedModelMixin, table=True):
    """[NMS INTENT] Definitions of Profile/User Group.
    High-Level Abstraction to be synced to radusergroup/radgroupreply.
    Example: 'Student-Gold-20Mbps' -> translated to Mikrotik-Rate-Limit attributes.
    """

    __tablename__ = "radius_profiles"

    id: int | None = Field(default=None, primary_key=True)
    name: str = Field(index=True, max_length=64, unique=True, nullable=False)
    description: str | None = Field(default=None, max_length=200)

    # [TRACKING] Default behavior for users in this group
    tracking_mode: TrackingMode = Field(
        default=TrackingMode.COARSE,
        sa_column=Column(SaEnum(TrackingMode, native_enum=False), nullable=False),
        description="Tracking level (OFF/COARSE/FULL).",
    )

    is_active: bool = Field(default=True)

    # [FEATURE] Auto-Disconnect Oldest Session
    auto_disconnect_oldest: bool = Field(
        default=False,
        description="Automatically disconnect oldest session when simultaneous-use limit is reached",
    )

    # [FEATURE] Dynamic Bandwidth Splitting
    dynamic_bandwidth_split: bool = Field(
        default=False,
        description="Automatically divide bandwidth among active sessions via CoA",
    )

    # [ACCESS CONTROL] Device Limits & Time-Based Access
    # First-class fields to avoid manual attribute parsing.

    # 1. Device Limit (Simultaneous-Use)
    simultaneous_use: int | None = Field(
        default=None,
        description="Max concurrent sessions allowed.",
    )

    # 1.5 Session Limit (Session-Timeout)
    session_timeout: int | None = Field(
        default=None,
        description="Max session duration in seconds.",
    )

    # 2. Time Schedule (Login-Time)
    # Format simplified: List of Days + Start/End Time window
    # e.g. days=["Mon", "Tue"], start="08:00", end="17:00" -> "MoTu0800-1700"
    schedule_days: list[str] | None = Field(
        default=None,
        sa_column=Column(ARRAY(String), nullable=True),
    )
    schedule_start_time: str | None = Field(
        default=None,
        description="HH:MM format (e.g., '08:00')",
    )
    schedule_end_time: str | None = Field(
        default=None,
        description="HH:MM format (e.g., '17:00')",
    )

    # [MIKROTIK EXTENSIONS]
    mikrotik_address_list: str | None = Field(
        default=None,
        max_length=64,
        description="Mikrotik-Address-List attribute.",
    )
    mikrotik_group: str | None = Field(
        default=None,
        max_length=64,
        description="Mikrotik-Group attribute (User Manager style).",
    )

    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
        ),
    )
    updated_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), onupdate=text("now()")),
    )
    created_by: str | None = Field(default=None, max_length=64)

    def __repr__(self) -> str:
        return f"<RadiusProfile(name='{self.name}', mode={self.tracking_mode})>"

    # Relation: If Profile is deleted, child attributes are deleted (Cascade)
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    attributes: list[RadiusProfileAttribute] = Relationship(
        back_populates="profile",
        sa_relationship_kwargs={"cascade": "all, delete-orphan", "lazy": "selectin"},
    )

    # [QoS] High-Level Bandwidth Profile
    bandwidth_profile_id: int | None = Field(
        default=None,
        foreign_key="radius_bandwidth_profiles.id",
        nullable=True,
    )
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    bandwidth_profile: RadiusBandwidthProfile = Relationship(
        sa_relationship_kwargs={"lazy": "selectin"},
    )


class RadiusProfileAttribute(SQLModel, VersionedModelMixin, table=True):
    """[NMS INTENT] Configuration items within a profile."""

    __tablename__ = "radius_profile_attributes"
    __table_args__ = (
        UniqueConstraint(
            "profile_id",
            "attribute",
            "op",
            name="uq_radius_profile_attr",
        ),
    )

    id: int | None = Field(default=None, primary_key=True)
    profile_id: int = Field(foreign_key="radius_profiles.id", nullable=False)

    attribute: str = Field(max_length=64, nullable=False)
    op: str = Field(default=":=", max_length=2, nullable=False)
    value: str = Field(max_length=253, nullable=False)

    is_check: bool = Field(
        default=False,
        description=(
            "True = radgroupcheck (Limit/Req), False = radgroupreply (Reply/VLAN)."
        ),
    )
    comment: str | None = Field(default=None, max_length=200)

    profile: RadiusProfile = Relationship(
        back_populates="attributes",
        sa_relationship_kwargs={"lazy": "selectin"},
    )


# ==============================================================================
# 2b. LEGACY / VIEW MAPPING (Freeradius Native Tables)
# ==============================================================================


class RadUserGroup(SQLModel, table=True):
    """Table: radusergroup
    Mapping User to Group/Profile.
    """

    __tablename__ = "radusergroup"
    __table_args__ = (
        UniqueConstraint("username", "groupname", name="uq_radusergroup_user_group"),
        Index("ix_radusergroup_username", "username"),
    )

    id: int | None = Field(default=None, primary_key=True)
    username: str = Field(max_length=64, nullable=False)
    groupname: str = Field(index=True, max_length=64, nullable=False)
    priority: int = Field(default=1, nullable=False)

    # [FEATURE] Rich Commenting (Restored)
    comment: str | None = Field(default=None, max_length=255)
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()")),
    )


class RadGroupCheck(SQLModel, table=True):
    """Table: radgroupcheck"""

    __tablename__ = "radgroupcheck"
    __table_args__ = (
        UniqueConstraint("groupname", "attribute", "op", name="uq_radgroupcheck"),
        Index("ix_radgroupcheck_groupname", "groupname"),
    )

    id: int | None = Field(default=None, primary_key=True)
    groupname: str = Field(max_length=64, nullable=False)
    attribute: str = Field(max_length=64, nullable=False)
    op: str = Field(default=":=", max_length=2, nullable=False)
    value: str = Field(max_length=253, nullable=False)
    comment: str | None = Field(default=None, max_length=200)


class RadGroupReply(SQLModel, table=True):
    """Table: radgroupreply"""

    __tablename__ = "radgroupreply"
    __table_args__ = (
        UniqueConstraint("groupname", "attribute", "op", name="uq_radgroupreply"),
        Index("ix_radgroupreply_groupname", "groupname"),
    )

    id: int | None = Field(default=None, primary_key=True)
    groupname: str = Field(max_length=64, nullable=False)
    attribute: str = Field(max_length=64, nullable=False)
    op: str = Field(default="=", max_length=2, nullable=False)
    value: str = Field(max_length=253, nullable=False)
    comment: str | None = Field(default=None, max_length=200)


# ==============================================================================
# 3. FORENSICS & DEVICE INTELLIGENCE
# ==============================================================================


class DeviceFingerprint(SQLModel, table=True):
    """
    [2026-05-12] Antigravity
    CHANGE  : Created DeviceFingerprint model
    REASON  : Store persistent device names and OS signatures from DHCP/Syslog
    IMPACT  : RADIUS forensics, Device intelligence
    REF     : NOC-DEVICE-IDENTITY-V1
    """

    __tablename__ = "device_fingerprints"

    mac: str = Field(
        sa_column=Column(Text, primary_key=True),
        description="MAC Address (Key)",
    )
    hostname: str | None = Field(
        default=None,
        description="Device hostname extracted from DHCP assignment log",
    )
    os_family: str | None = Field(
        default=None,
        description="OS Family (e.g. Android, iOS, Windows, Linux)",
    )
    os_flavor: str | None = Field(
        default=None,
        description="Specific OS version or flavor",
    )
    last_seen: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()")),
        description="Last time this device was seen in DHCP logs",
    )
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()")),
    )

    __table_args__ = (
        Index("idx_device_fingerprints_mac", "mac"),
        {"comment": "Persistent store for device names and OS identification."},
    )


# ==============================================================================
# 4. ACCOUNTING & LOGGING (Big Data Optimized)
# ==============================================================================


class RadAcct(SQLModel, table=True):
    """[ACCOUNTING] User Session Logs.
    Table: radacct

    [RUST INTEGRATION]
    - Rust Engine (Accounting Collector) writes directly to this table
      for high performance.
    - Rust Service also reads this table for 'Active Session Kick' and
      'Quota Enforcement' features.

    Optimization:
    - Primary write-heavy table.
    - Uses BigInteger for counters (Traffic > 2GB).
    - Full compatibility with FreeRADIUS v3.
    """

    __tablename__ = "radacct"
    __table_args__ = (
        Index("ix_radacct_user_time", "username", "acctstarttime"),
        Index("ix_radacct_nas_time", "nasipaddress", "acctstarttime"),
        # [PERFORMANCE] Finding active sessions (Online Users) is very fast
        # with this index
        Index(
            "ix_radacct_active_session",
            "username",
            postgresql_where=text("acctstoptime IS NULL"),
        ),
        # [2026-08-22] ADR-0004 Fase 4: aligned with runtime schema - a single
        # composite UNIQUE index on (acctuniqueid, acctstarttime) permits
        # legitimate FreeRADIUS re-Start generations of the same acctuniqueid.
        Index(
            "ix_radacct_unique_session",
            "acctuniqueid",
            "acctstarttime",
            unique=True,
        ),
        # [PERF] MAC address lookups (device tracking, spoofing detection)
        Index("ix_radacct_callingstationid", "callingstationid"),
        # [PERF] IP address tracking (partial index for non-null IPs)
        Index(
            "ix_radacct_framedipaddress",
            "framedipaddress",
            postgresql_where=text("framedipaddress IS NOT NULL"),
        ),
        # [PERF] Active sessions per NAS (partial index)
        Index(
            "ix_radacct_nas_active",
            "nasipaddress",
            postgresql_where=text("acctstoptime IS NULL"),
        ),
    )

    # FreeRADIUS requires 'radacctid' as serial/bigserial
    radacctid: int | None = Field(
        default=None,
        sa_column=Column(BigInteger, autoincrement=True, primary_key=True),
    )

    acctsessionid: str = Field(sa_column=Column(Text, nullable=False, index=True))
    acctuniqueid: str = Field(sa_column=Column(Text, nullable=False))

    username: str | None = Field(sa_column=Column(Text, nullable=True, index=True))
    groupname: str | None = Field(sa_column=Column(Text, nullable=True))
    realm: str | None = Field(sa_column=Column(Text, nullable=True))

    nasipaddress: str = Field(sa_column=Column(INET, nullable=False, index=True))
    nas_name: str | None = Field(sa_column=Column(Text, nullable=True))
    nasportid: str | None = Field(sa_column=Column(Text, nullable=True))
    nasporttype: str | None = Field(sa_column=Column(Text, nullable=True))

    acctstarttime: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False, index=True),
    )
    acctupdatetime: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
    )
    acctstoptime: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True, index=True),
    )

    acctinterval: int | None = Field(nullable=True)

    # [SCALABILITY] Use BigInteger for traffic
    acctsessiontime: int | None = Field(sa_column=Column(BigInteger, nullable=True))
    acctinputoctets: int | None = Field(sa_column=Column(BigInteger, nullable=True))
    acctoutputoctets: int | None = Field(sa_column=Column(BigInteger, nullable=True))

    calledstationid: str = Field(
        default="",
        sa_column=Column(Text, nullable=False),
    )
    callingstationid: str = Field(
        default="",
        sa_column=Column(Text, nullable=False),
    )

    acctterminatecause: str | None = Field(sa_column=Column(Text, nullable=True))
    servicetype: str | None = Field(sa_column=Column(Text, nullable=True))
    framedprotocol: str | None = Field(sa_column=Column(Text, nullable=True))
    framedipaddress: str | None = Field(sa_column=Column(INET, nullable=True))

    # [IPV6 SUPPORT] Standard FreeRADIUS v3 fields
    framedipv6address: str | None = Field(sa_column=Column(Text, nullable=True))
    framedipv6prefix: str | None = Field(sa_column=Column(Text, nullable=True))
    framedinterfaceid: str | None = Field(sa_column=Column(Text, nullable=True))
    delegatedipv6prefix: str | None = Field(sa_column=Column(Text, nullable=True))

    # [COMPATIBILITY] Standard FreeRADIUS fields restored
    acctauthentic: str | None = Field(sa_column=Column(Text, nullable=True))
    connectinfo_start: str | None = Field(sa_column=Column(Text, nullable=True))
    connectinfo_stop: str | None = Field(sa_column=Column(Text, nullable=True))

    # [FILTERING] Class attribute (used for session grouping/proxies)
    class_: str | None = Field(sa_column=Column("class", Text, nullable=True))


class RadPostAuth(SQLModel, table=True):
    """[LOGGING] Auth Results (Success/Reject).
    Table: radpostauth
    """

    __tablename__ = "radpostauth"
    __table_args__ = (
        Index("ix_radpostauth_username_date", "username", "authdate"),
        # [PERF] Filter by auth result (Accept/Reject analysis, security reporting)
        Index("ix_radpostauth_reply", "reply"),
    )

    id: int | None = Field(
        default=None,
        sa_column=Column(BigInteger, autoincrement=True, primary_key=True),
    )

    username: str = Field(index=True, max_length=64, nullable=False)

    # [SECURITY] FreeRADIUS stores the user-submitted password here.
    # This field must be treated as highly confidential in FreeRADIUS config.
    pass_val: str | None = Field(
        sa_column=Column("pass", String(64), nullable=True),
        repr=False,  # Jangan print di debug app
    )

    reply: str = Field(max_length=253, nullable=False)

    # [COMPATIBILITY] Missing standard fields
    calledstationid: str | None = Field(sa_column=Column(Text, nullable=True))
    callingstationid: str | None = Field(sa_column=Column(Text, nullable=True))

    authdate: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
            index=True,
        ),
    )


class RadIPPool(SQLModel, table=True):
    """[IPAM] Dynamic IP Pool (sqlippool module)."""

    __tablename__ = "radippool"
    __table_args__ = (
        Index("ix_radippool_user_ip", "username", "framedipaddress"),
        Index("ix_radippool_poolname", "pool_name"),
    )

    id: int | None = Field(default=None, primary_key=True)
    pool_name: str = Field(index=True, max_length=30, nullable=False)
    framedipaddress: str = Field(index=True, max_length=45, nullable=False)
    nasipaddress: str = Field(index=True, max_length=45, nullable=False)
    calledstationid: str = Field(max_length=30, nullable=False)
    callingstationid: str = Field(max_length=30, nullable=False)

    expiry_time: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
    )

    username: str = Field(max_length=64, nullable=False)
    pool_key: str = Field(max_length=30, nullable=False)

    # [FEATURE] Rich Commenting (Restored for IP Tracking)
    comment: str | None = Field(default=None, max_length=255)
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()")),
    )


class RadNasReload(SQLModel, table=True):
    """Table: nasreload
    Used by FreeRADIUS to track NAS reloads for session consistency.
    """

    __tablename__ = "nasreload"

    nasipaddress: str = Field(sa_column=Column(Text, primary_key=True))
    reloadtime: datetime = Field(
        sa_column=Column(
            DateTime(timezone=True),
            nullable=False,
            server_default=text("now()"),
        ),
    )


# ==============================================================================
# 4. INFRASTRUCTURE & DEVICES
# ==============================================================================


class Nas(SQLModel, VersionedModelMixin, table=True):
    """[INFRA] Network Access Server (Router/Switch/AP).
    Table: nas
    """

    __tablename__ = "nas"
    __table_args__ = (
        UniqueConstraint("nasname", name="uq_nas_nasname"),
        Index("ix_nas_is_deleted", "is_deleted"),
        Index("ix_nas_extra_data", "extra_data", postgresql_using="gin"),
        Index("ix_nas_aliases", "aliases", postgresql_using="gin"),
    )

    id: int | None = Field(default=None, primary_key=True)

    # Validation Rule: Must be valid IP Address or Hostname.
    nasname: str = Field(
        index=True,
        max_length=128,
        nullable=False,
        description="IP Address or Hostname of NAS.",
    )

    # [NMS EXTENSION] Alias mapping for multi-homed NAS or IP changes
    aliases: list[str] | None = Field(
        default=None,
        sa_column=Column(ARRAY(String), nullable=True),
        description="Alternative IP addresses or hostnames for this NAS.",
    )

    shortname: str | None = Field(max_length=32, nullable=True)
    # NOTE: Field named 'type_' to avoid Python keyword, but DB column
    # must be 'type' for FreeRADIUS
    type_: NasType = Field(
        default=NasType.MIKROTIK,
        sa_column=Column(
            "type",  # Explicit column name for FreeRADIUS SQL compatibility
            SaEnum(NasType, native_enum=False),
            nullable=False,
            server_default=NasType.MIKROTIK.value,
        ),
    )

    # ============================================================
    # 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
    # ============================================================
    # [DATE: 2026-05-19] engineer@sistem.id
    # CHANGE      : Removed EncryptedString from secret and SNMP fields
    # REASON      : FreeRADIUS rlm_sql requires Cleartext secrets for Hotspot CHAP compatibility. SNMP Poller also benefits from reduced DB decryption overhead.
    # RISK        : Secrets are stored in plaintext. Mitigated by strict zero-trust network isolation.
    # MITIGATION  : Re-introduce EncryptedString if FreeRADIUS is replaced or modified to decrypt natively.
    # TESTING     : Checked Hotspot CHAP authentication.
    # APPROVAL    : System Architect
    # REF         : FreeRADIUS Documentation Password Storage Methods
    # ============================================================
    secret: str = Field(max_length=255, nullable=False)

    ports: int | None = Field(default=None, nullable=True)
    server: str | None = Field(max_length=64, nullable=True)

    # [RUST INTEGRATION] SNMP Configuration
    # Rust Engine SNMP Poller will use these credentials.
    community: str | None = Field(
        max_length=255,
        nullable=True,
        description="SNMP Community String",
    )
    snmp_version: SnmpVersion = Field(
        default=SnmpVersion.V2C,
        sa_column=Column(
            SaEnum(SnmpVersion, native_enum=False),
            nullable=False,
            server_default=SnmpVersion.V2C.value,
        ),
    )
    snmp_port: int = Field(default=161, ge=1, le=65535)

    # [NEW] SNMPv3 Extended Security Parameters
    snmp_security_name: str | None = Field(default=None, max_length=64)
    snmp_auth_protocol: str | None = Field(
        default=None,
        max_length=20,
    )  # MD5, SHA1, SHA256
    snmp_auth_password: str | None = Field(
        max_length=255,
        nullable=True,
        description="SNMPv3 Authentication Password (Plaintext)",
    )
    snmp_priv_protocol: str | None = Field(default=None, max_length=20)  # DES, AES
    snmp_priv_password: str | None = Field(
        max_length=255,
        nullable=True,
        description="SNMPv3 Privacy Password (Plaintext)",
    )

    # [ZABBIX INTEGRATION]
    # Link to Zabbix Host ID for inventory synchronization.
    zabbix_host_id: str | None = Field(default=None, max_length=64, index=True)
    is_monitored: bool = Field(
        default=True,
        description="Enable monitoring via Rust Poller/Zabbix.",
    )
    is_enabled: bool = Field(
        default=True,
        description="Enable/Disable NAS authentication (Radius).",
    )

    description: str | None = Field(max_length=200, nullable=True)

    # [FEATURE] Rich Commenting (Operational)
    comment: str | None = Field(
        default=None,
        max_length=255,
        description="Operational notes (e.g. 'Router Lab 1 - Rack A')",
    )

    # [ENTERPRISE] Tags, Soft Delete, & Concurrency
    tags: list[str] = Field(
        default_factory=list,
        sa_column=Column(ARRAY(String), nullable=True),
    )
    is_deleted: bool = Field(default=False, description="Soft delete flag.")

    # Audit
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            index=True,
        ),
    )
    updated_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), onupdate=text("now()")),
    )
    created_by: str | None = Field(default=None, max_length=64)

    # [OPERATIONAL IDENTITY] - Extended for NOC Inventory
    vendor: str | None = Field(
        default=None,
        max_length=64,
        description="Hardware Vendor (e.g. MikroTik, Cisco)",
    )
    model: str | None = Field(
        default=None,
        max_length=64,
        description="Hardware Model (e.g. CCR2004-16G-2S+)",
    )
    firmware_version: str | None = Field(
        default=None,
        max_length=32,
        description="OS/Firmware Version",
    )
    management_mac: str | None = Field(
        default=None,
        max_length=17,
        description="Management Interface MAC Address",
    )
    # ==========================================================================
    # 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
    # ==========================================================================
    # [DATE: 2026-05-13] [Antigravity]
    # CHANGE      : Added persistent serial_number column mapping to SQLModel Nas class.
    # REASON      : Enforce immutable hardware identity synchronization to prevent transient UI data loss.
    # RISK        : SQLAlchemy column-not-found exceptions if database table is not migrated.
    # MITIGATION  : Applied automated schema DDL addition via pre-runtime hook.
    # TESTING     : Verified database serialization, Pydantic validation, and Redis state injection.
    # APPROVAL    : System Admin / NOC Lead Sign-off.
    # REF         : TELEMETRY-NORMALIZATION-GOAL3
    # ==========================================================================
    serial_number: str | None = Field(
        default=None,
        max_length=64,
        description="Hardware Serial Number",
    )

    # [INTERFACE LAYER]
    interface_info: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSONB, nullable=False, server_default=text("'{}'::jsonb")),
        description="Detailed interface mapping and roles",
    )

    # JSONB Extra Data
    extra_data: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSONB, nullable=False, server_default=text("'{}'::jsonb")),
    )

    # Topology Links (Indexed for dashboard map & recursive topology lookups)
    site_id: int | None = Field(
        default=None,
        foreign_key="sites.id",
        nullable=True,
        index=True,
        description="Parent building/campus site",
    )
    rack_id: int | None = Field(
        default=None,
        foreign_key="racks.id",
        nullable=True,
        index=True,
        description="Physical rack placement",
    )
    # [LOCATION] Direct mapping to room (for Ceiling/Wall AP)
    room_id: int | None = Field(
        default=None,
        foreign_key="rooms.id",
        nullable=True,
        index=True,
        description="Specific room or floor location",
    )
    rack_position: int | None = Field(default=None, nullable=True)
    rack_face: str | None = Field(default="front", max_length=10)

    # [DATE: 2026-07-27] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE  : Add an optional guest RadiusProfile relationship to NAS inventory records.
    # REASON  : Per-NAS guest policy must resolve through a durable foreign key.
    # IMPACT  : NAS persistence model and guest policy reads.
    # REF     : GUEST-POLICY-PER-NAS-2026-07-27
    # Per-NAS guest profile assignment.
    # When guest_policy_mode='per_nas', this determines which RadiusProfile
    # governs guest access on this NAS. When NULL, falls back to global default.
    guest_radius_profile_id: int | None = Field(
        default=None,
        foreign_key="radius_profiles.id",
        nullable=True,
        index=True,
        description="Guest RadiusProfile FK (per-NAS mode). NULL = use global default.",
    )

    # [GUEST POLICY] Relationship to assigned guest profile
    guest_profile: RadiusProfile | None = Relationship(
        sa_relationship_kwargs={
            "lazy": "selectin",
            "foreign_keys": "[Nas.guest_radius_profile_id]",
        },
    )

    # Relasi
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    site: Site = Relationship(
        back_populates="devices",
        sa_relationship_kwargs={"lazy": "selectin"},
    )
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    rack: Rack = Relationship(
        back_populates="devices",
        sa_relationship_kwargs={"lazy": "selectin"},
    )
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    room: Room = Relationship(
        back_populates="nas_devices",
        sa_relationship_kwargs={"lazy": "selectin"},
    )
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    endpoints: list[NetworkEndpoint] = Relationship(
        back_populates="nas",
        sa_relationship_kwargs={"lazy": "selectin"},
    )
    # [PERF 2026-05-13] Port-level monitoring relationships
    interface_monitors: list[NasInterfaceMonitoring] = Relationship(
        back_populates="nas",
        sa_relationship_kwargs={"lazy": "selectin"},
    )
    # [2026-06-07] Codex
    # CHANGE  : Prevent implicit loading of NAS interface time-series telemetry through the NAS ORM relationship.
    # REASON  : Registry/detail NAS reads should not scan the nas_interface_telemetry hypertable; port telemetry endpoints query bounded samples explicitly.
    # IMPACT  : Avoids accidental heavy TimescaleDB reads from generic NAS serialization while preserving explicit telemetry endpoints.
    # REF     : NAS-REGISTRY-SYNC-RECOVERY
    interface_telemetry: list[NasInterfaceTelemetry] = Relationship(
        back_populates="nas",
        sa_relationship_kwargs={"lazy": "noload"},
    )

    # --- VALIDATORS ---

    # [FIX ANN102] Explicit cls typing
    @field_validator("nasname")
    @classmethod
    def validate_ip_or_host(cls: type[Nas], v: str) -> str:
        """Ensure NAS Name is a valid IP Address or simple Hostname."""
        try:
            # Try parse as IP
            ipaddress.ip_address(v)
        except ValueError as err:
            # [FIX TRY300] Move to else
            # If not IP, check hostname format
            if not re.match(r"^[a-zA-Z0-9.-]+$", v):
                # [FIX TRY003] Define msg outside raise
                # [FIX B904] Raise from err
                msg = "nasname must be a valid IP address or hostname"
                raise ValueError(msg) from err
        else:
            # Block valid IP passes through
            pass

        return v

    # [FIX ANN101] Explicit self typing
    def __repr__(self: Nas) -> str:
        """Masking secret when debugging object."""
        return f"<Nas(id={self.id}, nasname='{self.nasname}', secret='*****')>"


# ==============================================================================
# 5. NETWORK ENDPOINTS (IoT / Bypass)
# ==============================================================================


class NetworkEndpoint(SQLModel, VersionedModelMixin, table=True):
    """[IOT/BYPASS] Non-user Device (CCTV, Printer, Smart TV).
    Functions as MAC Address Whitelist (MAB).
    """

    __tablename__ = "network_endpoints"
    __table_args__ = (
        UniqueConstraint("mac_address", name="uq_network_endpoints_mac"),
        Index("ix_network_endpoint_active", "is_active", "is_deleted"),
    )

    id: int | None = Field(default=None, primary_key=True)

    # MAC Address (Canonical Format XX:XX:XX:XX:XX:XX)
    mac_address: str = Field(index=True, max_length=17, nullable=False)

    hostname: str | None = Field(default=None, max_length=64)
    auth_mode: EndpointAuthMode = Field(
        default=EndpointAuthMode.MAB_BYPASS,
        sa_column=Column(
            SaEnum(EndpointAuthMode, native_enum=False),
            nullable=False,
            index=True,
        ),
    )

    # NAS & Site Binding (Optional Security)
    nas_id: int | None = Field(default=None, foreign_key="nas.id", nullable=True)
    site_id: int | None = Field(default=None, foreign_key="sites.id", nullable=True)

    is_active: bool = Field(default=True)
    is_deleted: bool = Field(default=False)

    # [FEATURE] Rich Commenting
    comment: str | None = Field(default=None, max_length=200)

    # Audit
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            index=True,
        ),
    )
    updated_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), onupdate=text("now()")),
    )
    created_by: str | None = Field(default=None, max_length=64)

    # Relation
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    nas: Nas = Relationship(
        back_populates="endpoints",
        sa_relationship_kwargs={"lazy": "selectin"},
    )
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    site: Site = Relationship(
        back_populates="endpoints",
        sa_relationship_kwargs={"lazy": "selectin"},
    )

    # --- VALIDATORS ---

    # [FIX ANN102] Explicit cls typing
    @field_validator("mac_address")
    @classmethod
    def validate_mac_address(cls: type[NetworkEndpoint], v: str) -> str:
        """Normalize MAC Address to standard IEEE 802 format (XX:XX:XX:XX:XX:XX).
        Accepts input: AA-BB-CC..., aabbcc..., AA:BB:CC...
        """
        # Remove delimiters and whitespace
        clean_mac = re.sub(r"[^a-fA-F0-9]", "", v).upper()

        if len(clean_mac) != 12:
            # [FIX TRY003] Define msg outside raise
            msg = f"Invalid MAC Address length: {v}"
            raise ValueError(msg)

        # Reformat to XX:XX:XX:XX:XX:XX
        return ":".join(clean_mac[i : i + 2] for i in range(0, 12, 2))


Nas.model_rebuild()
