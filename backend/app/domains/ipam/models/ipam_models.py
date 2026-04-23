# [CRITICAL] Do NOT use '' here.
"""
IPAM Models - CNIAP Enterprise v0.9.

Standard: RFC 1918 (Private IP) + Zero Trust Network Segmentation.
"""

# Use explicit typing.Optional, typing.List, typing.Dict for compatibility.

import ipaddress
from datetime import UTC, datetime
from enum import StrEnum
# [SQLALCHEMY 2.x] List dan Optional wajib diimport eksplisit
# karena digunakan dalam Mapped[List[...]] dan Mapped[Optional[...]] relationship annotations.
from typing import List, Optional

from pydantic import model_validator
from sqlalchemy import (
    Column,
    DateTime,
    Index,
    Integer,
    String,
    UniqueConstraint,
    text,
)
from sqlalchemy import (
    Enum as SaEnum,
)
from sqlalchemy.dialects.postgresql import ARRAY, CIDR, INET, JSONB
from sqlalchemy.orm import Mapped
from sqlmodel import Field, Relationship, SQLModel


def utcnow() -> datetime:
    """Helper timestamp UTC timezone-aware."""
    return datetime.now(UTC)


# ==============================================================================
# ENUMS
# ==============================================================================


class VlanCategory(StrEnum):
    """
    Kategori VLAN untuk strategi segmentasi jaringan (Zero Trust).
    """

    MANAGEMENT = "management"  # Network Devices (Switch/Router MGT)
    SERVER = "server"  # Data Center / Internal Services
    USER_STAFF = "user_staff"  # Dosen / Karyawan (802.1x)
    USER_STUDENT = "user_student"  # Mahasiswa (802.1x)
    GUEST = "guest"  # Tamu (Isolation / Internet Only)
    VOICE = "voice"  # VoIP (QoS High)
    CCTV = "cctv"  # Physical Security (Isolated)
    IOT = "iot"  # Smart Devices (No Internet / Restricted)
    DMZ = "dmz"  # Public Facing Services
    OTHER = "other"


class SecurityZone(StrEnum):
    """
    Zona Keamanan untuk Policy Firewall Otomatis.
    """

    TRUSTED = "trusted"  # Internal, high access
    UNTRUSTED = "untrusted"  # Guest, IoT, Internet
    DMZ = "dmz"  # Exposed servers
    RESTRICTED = "restricted"  # PCI-DSS / Sensitive


# ==============================================================================
# 1. VLAN MODEL
# ==============================================================================


class Vlan(SQLModel, table=True):
    """
    [IPAM] Virtual LAN. Segmentasi Layer 2.
    """

    __tablename__ = "ipam_vlans"
    __table_args__ = (
        # VLAN ID harus unik dalam satu Site.
        # Jika site_id NULL, anggap Global VLAN.
        UniqueConstraint("site_id", "vid", name="uq_vlan_site_vid"),
        Index("ix_vlan_vid", "vid"),
        Index("ix_vlan_is_deleted", "is_deleted"),
    )

    id: int | None = Field(default=None, primary_key=True)

    # VLAN ID (1-4094 standard)
    vid: int = Field(
        nullable=False,
        ge=1,
        le=4094,
        description="VLAN ID sesuai standar 802.1Q.",
    )

    name: str = Field(
        max_length=64,
        nullable=False,
        index=True,
        description="Nama VLAN (mis. 'Staff-WIFI').",
    )
    description: str | None = Field(default=None, max_length=200)

    category: VlanCategory = Field(
        default=VlanCategory.OTHER,
        sa_column=Column(
            SaEnum(VlanCategory, native_enum=False),
            nullable=False,
            index=True,
        ),
        description="Kategori untuk policy automation.",
    )

    # Lokasi (Optional). Jika null = Global VLAN.
    site_id: int | None = Field(default=None, foreign_key="sites.id", nullable=True)

    # [ENTERPRISE] Tags & Organization
    tags: list[str] = Field(
        default_factory=list,
        sa_column=Column(ARRAY(String), nullable=True),
        description="Label (mis. ['pci-dss', 'legacy']).",
    )

    # [ENTERPRISE] Soft Delete & Concurrency
    is_active: bool = Field(default=True)
    is_deleted: bool = Field(
        default=False,
        description="Soft delete flag untuk audit trail.",
    )
    version: int = Field(
        default=1,
        sa_column=Column(Integer, nullable=False, server_default=text("1")),
        description="Optimistic locking version.",
    )

    # Audit Trail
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
    updated_by: str | None = Field(default=None, max_length=64)

    # Relationships
    # String forward ref to Site
    # site: Site | None = Relationship(
    #     back_populates="vlans", sa_relationship_kwargs={"lazy": "selectin"}
    # )
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    subnets: Mapped[List["Subnet"]] = Relationship(
        back_populates="vlan",
        sa_relationship_kwargs={"lazy": "selectin"},
    )

    def __repr__(self) -> str:
        return f"<Vlan(vid={self.vid}, name='{self.name}', site_id={self.site_id})>"


# ==============================================================================
# 2. SUBNET MODEL (IPv4/IPv6)
# ==============================================================================


class Subnet(SQLModel, table=True):
    """
    [IPAM] IP Subnet. Segmentasi Layer 3.

    [RUST INTEGRATION]
    - Rust Engine (Network Scanner) menggunakan tabel ini untuk discovery host aktif.
    - Field `is_monitored` menentukan apakah subnet ini akan dipindai secara berkala.

    Validation Logic:
    - Memastikan format CIDR valid.
    - Memastikan Gateway, DHCP Start, dan DHCP End berada di dalam subnet.
    - Mencegah penggunaan Network/Broadcast address sebagai Gateway.
    """

    __tablename__ = "ipam_subnets"
    __table_args__ = (
        # CIDR harus unik secara global (menghindari routing conflict)
        UniqueConstraint("cidr", name="uq_subnet_cidr"),
        Index("ix_subnet_cidr", "cidr"),
        Index("ix_subnet_is_deleted", "is_deleted"),
        Index("ix_subnet_dns_servers", "dns_servers", postgresql_using="gin"),
    )

    id: int | None = Field(default=None, primary_key=True)

    # Network Address (CIDR notation), e.g., "192.168.10.0/24"
    # Menggunakan tipe data native PostgreSQL CIDR
    cidr: str = Field(
        sa_column=Column(CIDR, nullable=False, unique=True),
        description="Network CIDR (IPv4/IPv6).",
    )

    gateway: str | None = Field(
        default=None,
        sa_column=Column(INET, nullable=True),
        description="IP Gateway (Router Interface).",
    )

    # [ZERO TRUST] Security Zone
    security_zone: SecurityZone = Field(
        default=SecurityZone.TRUSTED,
        sa_column=Column(
            SaEnum(SecurityZone, native_enum=False),
            nullable=False,
            server_default=SecurityZone.TRUSTED.value,
        ),
        description="Zona keamanan untuk generasi aturan firewall otomatis.",
    )

    # VLAN Association
    vlan_id: int | None = Field(
        default=None,
        foreign_key="ipam_vlans.id",
        nullable=True,
    )

    # Site Association (Bisa redundant dgn VLAN, tapi berguna untuk L3-only subnets)
    site_id: int | None = Field(default=None, foreign_key="sites.id", nullable=True)

    # Metadata
    name: str = Field(max_length=64, nullable=False)
    description: str | None = Field(default=None, max_length=200)

    # DHCP Scope
    dhcp_start: str | None = Field(default=None, sa_column=Column(INET, nullable=True))
    dhcp_end: str | None = Field(default=None, sa_column=Column(INET, nullable=True))

    # [AUTOMATION] DNS Servers Override (JSON List)
    dns_servers: list[str] = Field(
        default_factory=list,
        sa_column=Column(JSONB, server_default=text("'[]'::jsonb")),
        description="List IP DNS Server khusus untuk subnet ini.",
    )

    # [RUST INTEGRATION] Monitoring Flag
    is_monitored: bool = Field(
        default=False,
        description="Jika True, Rust Engine akan melakukan scanning ICMP/SNMP berkala.",
    )

    # Utilization Stats (Cached/Computed via Background Job)
    total_hosts: int | None = Field(default=None, description="Total usable IPs")
    used_hosts: int = Field(
        default=0,
        description="Jumlah IP terpakai (update berkala).",
    )
    utilization_pct: float = Field(default=0.0, description="Persentase penggunaan.")

    # [ENTERPRISE] Soft Delete & Concurrency
    tags: list[str] = Field(
        default_factory=list,
        sa_column=Column(ARRAY(String), nullable=True),
    )
    is_deleted: bool = Field(default=False, index=True)
    version: int = Field(
        default=1,
        sa_column=Column(Integer, nullable=False, server_default=text("1")),
    )

    # Audit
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
    updated_by: str | None = Field(default=None, max_length=64)

    # Relationships
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    vlan: Mapped[Optional["Vlan"]] = Relationship(
        back_populates="subnets",
        sa_relationship_kwargs={"lazy": "selectin"},
    )
    # String forward ref to Site
    # site: Site | None = Relationship(
    #     back_populates="subnets", sa_relationship_kwargs={"lazy": "selectin"}
    # )
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    ip_addresses: Mapped[List["IPAddress"]] = Relationship(
        back_populates="subnet",
        sa_relationship_kwargs={"lazy": "selectin"},
    )

    # --------------------------------------------------------------------------
    #  LOGIC & VALIDATION (Pydantic V2) - REFACTORED
    # --------------------------------------------------------------------------

    @model_validator(mode="after")
    def validate_subnet_logic(self) -> Subnet:
        """
        Validasi logika jaringan yang ketat (Strict Network Logic).
        Memastikan integritas data IPAM dengan Clean Code principles.
        """
        # 1. Validasi & Normalisasi CIDR
        # Note: We assign to self.cidr inside the helper, but the helper
        # returns the network object for further use.
        # However, due to Pydantic V2 validation flow, we need to be careful.
        # This implementation assumes the helper modifies 'self' or returns values.
        # Let's adjust slightly for safety.

        try:
            network = ipaddress.ip_network(self.cidr, strict=False)
        except ValueError as e:
            msg = f"Invalid CIDR format: {self.cidr}"
            raise ValueError(msg) from e

        # Normalize
        self.cidr = str(network)

        # Calculate hosts
        if network.version == 4:
            self.total_hosts = max(0, network.num_addresses - 2)
        else:
            self.total_hosts = 0

        # 2. Validasi Gateway (jika ada)
        if self.gateway:
            self._validate_gateway(network)

        # 3. Validasi DHCP Range (jika ada)
        has_start = bool(self.dhcp_start)
        has_end = bool(self.dhcp_end)

        if has_start ^ has_end:  # XOR check
            msg = "DHCP start/end must both be set or both empty"
            raise ValueError(msg)

        if has_start and has_end:
            self._validate_dhcp_range(network)

        return self

    def _validate_and_normalize_cidr(self) -> None:
        """Deprecated: Logic moved to main validator for clearer flow."""

    def _validate_gateway(
        self,
        network: ipaddress.IPv4Network | ipaddress.IPv6Network,
    ) -> None:
        """Helper: Validasi logika Gateway."""
        try:
            gw_ip = ipaddress.ip_address(self.gateway)  # type: ignore
        except ValueError as e:
            msg = f"Invalid gateway IP format: {self.gateway}"
            raise ValueError(msg) from e

        if gw_ip not in network:
            msg = f"Gateway {self.gateway} is not within subnet {self.cidr}"
            raise ValueError(msg)

        if network.version == 4:
            if gw_ip == network.network_address:
                msg = f"Gateway cannot be the network address: {gw_ip}"
                raise ValueError(msg)
            if gw_ip == network.broadcast_address:
                msg = f"Gateway cannot be the broadcast address: {gw_ip}"
                raise ValueError(msg)

    def _validate_dhcp_range(
        self,
        network: ipaddress.IPv4Network | ipaddress.IPv6Network,
    ) -> None:
        """Helper: Validasi logika DHCP Range."""
        try:
            start_ip = ipaddress.ip_address(self.dhcp_start)  # type: ignore
            end_ip = ipaddress.ip_address(self.dhcp_end)  # type: ignore
        except ValueError as e:
            msg = f"Invalid DHCP IP format: {e}"
            raise ValueError(msg) from e

        if start_ip.version != end_ip.version:
            msg = "DHCP start and end must use the same IP version"
            raise ValueError(msg)

        if start_ip not in network:
            msg = f"DHCP start {start_ip} is outside subnet {self.cidr}"
            raise ValueError(msg)
        if end_ip not in network:
            msg = f"DHCP end {end_ip} is outside subnet {self.cidr}"
            raise ValueError(msg)

        if int(start_ip) > int(end_ip):
            msg = f"DHCP start ({start_ip}) cannot be greater than end ({end_ip})"
            raise ValueError(msg)


class IPAddressStatus(StrEnum):
    """Status IP Address Individual."""

    ACTIVE = "active"  # Sedang digunakan (Pingable / Allocated)
    AVAILABLE = "available"  # Bebas digunakan
    RESERVED = "reserved"  # Statis / Infrastruktur (Gateway/Switch)
    DEPRECATED = "deprecated"  # Tidak boleh digunakan lagi
    DHCP = "dhcp"  # Dikelola oleh DHCP Server (Dynamic)


class IPAddress(SQLModel, table=True):
    """
    [IPAM] Manajemen IP Address Individual (Static & Dynamic Tracking).

    [RUST INTEGRATION]
    - Rust Scanner akan mengupdate status `last_seen` dan `status` jika IP
      terdeteksi aktif.
    """

    __tablename__ = "ipam_addresses"
    __table_args__ = (
        UniqueConstraint("subnet_id", "address", name="uq_ip_subnet_address"),
        Index("ix_ip_address", "address"),
        Index("ix_ip_status", "status"),
    )

    id: int | None = Field(default=None, primary_key=True)

    subnet_id: int = Field(foreign_key="ipam_subnets.id", nullable=False, index=True)

    # IPv4/IPv6 Address (String representation of INET)
    address: str = Field(
        sa_column=Column(INET, nullable=False),
        description="IP Address spesifik.",
    )

    status: IPAddressStatus = Field(
        default=IPAddressStatus.AVAILABLE,
        sa_column=Column(
            SaEnum(IPAddressStatus, native_enum=False),
            nullable=False,
            index=True,
        ),
    )

    hostname: str | None = Field(default=None, max_length=100)
    mac_address: str | None = Field(default=None, max_length=17)

    description: str | None = Field(default=None, max_length=200)

    # [RUST INTEGRATION] Telemetry
    last_seen: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
        description="Waktu terakhir IP merespon ping/arp scan.",
    )

    # Integration
    device_id: int | None = Field(
        default=None,
        description="Link ke device inventory (opsional).",
    )

    # Audit
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()")),
    )
    updated_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), onupdate=text("now()")),
    )

    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    subnet: Mapped[Optional["Subnet"]] = Relationship(
        back_populates="ip_addresses",
        sa_relationship_kwargs={"lazy": "selectin"},
    )


# ==============================================================================
# 4. IP RANGE (Reserved Blocks)
# ==============================================================================


class IPRangePurpose(StrEnum):
    """Purpose of the IP range reservation."""

    DHCP_POOL = "dhcp_pool"  # Dynamic allocation
    STATIC_INFRA = "static_infra"  # Switches, Routers, APs
    RESERVED = "reserved"  # Future use / cannot allocate
    VIP = "vip"  # VIP/Load Balancer addresses
    NAT_POOL = "nat_pool"  # NAT pool addresses


class IPRange(SQLModel, table=True):
    """
    [IPAM] Reserved IP ranges within a subnet.

    Use Cases:
    - Define DHCP pool boundaries
    - Reserve blocks for infrastructure devices
    - Mark ranges as unavailable for allocation

    Validation:
    - Start and end must be within parent subnet
    - Ranges within same subnet must not overlap
    """

    __tablename__ = "ipam_ranges"
    __table_args__ = (
        Index("ix_ip_range_subnet", "subnet_id"),
        Index("ix_ip_range_purpose", "purpose"),
    )

    id: int | None = Field(default=None, primary_key=True)

    subnet_id: int = Field(
        foreign_key="ipam_subnets.id",
        nullable=False,
        index=True,
    )

    # Range boundaries (INET type)
    start_address: str = Field(
        sa_column=Column(INET, nullable=False),
        description="First IP in range",
    )
    end_address: str = Field(
        sa_column=Column(INET, nullable=False),
        description="Last IP in range",
    )

    # Purpose
    purpose: IPRangePurpose = Field(
        default=IPRangePurpose.RESERVED,
        sa_column=Column(
            SaEnum(IPRangePurpose, native_enum=False),
            nullable=False,
            index=True,
        ),
    )

    # Metadata
    name: str | None = Field(
        default=None,
        max_length=64,
        description="Optional name for this range",
    )
    description: str | None = Field(
        default=None,
        max_length=200,
    )

    # Status
    is_active: bool = Field(default=True)

    # Audit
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

    # Relationship
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    subnet: Mapped[Optional["Subnet"]] = Relationship(
        sa_relationship_kwargs={"lazy": "selectin"},
    )

    def __repr__(self) -> str:
        return (
            f"<IPRange(start='{self.start_address}', "
            f"end='{self.end_address}', purpose={self.purpose})>"
        )
