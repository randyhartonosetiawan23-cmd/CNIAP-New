"""
Topology Models - Campus NMS vNext.

Standard: OWASP ASVS V4.1 (Access Control) + TIA-942 (Data Center).
"""

# [CRITICAL] Do NOT use 'from __future__ import annotations' here.
# Use explicit typing.Optional, typing.List, typing.Dict for compatibility.

# ruff: noqa: UP006, UP035

from datetime import UTC, datetime
from enum import Enum
from typing import TYPE_CHECKING, Any, Dict, List

from pydantic import field_validator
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
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlmodel import Field, Relationship, SQLModel

# [CIRCULAR IMPORT HANDLER]
if TYPE_CHECKING:
    from app.models.ipam import Subnet, Vlan
    from app.models.radius import Nas, NetworkEndpoint


def utcnow() -> datetime:
    """Helper biar semua timestamp default konsisten UTC + timezone-aware."""
    return datetime.now(UTC)


# ==============================================================================
# 1. ENUMS & TYPES (Extended for Campus Context)
# ==============================================================================


class SiteCategory(str, Enum):
    """
    Kategori Lokasi Fisik.
    Penting untuk strategi segmentasi jaringan (VLAN Policy, QoS, dll.).
    """

    # --- Strategic ---
    HQ = "headquarters"  # Kantor Pusat / Rektorat
    DATACENTER = "datacenter"  # Gedung Server Terdedikasi
    NOC = "noc"  # Network Operation Center

    # --- Academic ---
    FACULTY = "faculty"  # Gedung Fakultas / Jurusan
    ACADEMIC = "academic"  # Gedung Kuliah Umum (GKU)
    LIBRARY = "library"  # Perpustakaan Pusat
    LAB_BUILDING = "lab_building"  # Gedung Laboratorium Terpadu
    AUDITORIUM = "auditorium"  # Aula Besar / GSG

    # --- Student Life ---
    DORMITORY = "dormitory"  # Asrama Mahasiswa
    STUDENT_CENTER = "student_center"  # UKM / BEM
    CANTEEN = "canteen"  # Kantin / Food Court
    SPORTS = "sports"  # GOR / Stadion / Gym
    WORSHIP = "worship"  # Masjid / Kapel / Pura

    # --- Operations & Support ---
    OFFICE = "office"  # Kantor Admin / Kepegawaian
    SECURITY = "security"  # Pos Satpam / Gate
    WAREHOUSE = "warehouse"  # Gudang Logistik / ATK
    UTILITY = "utility"  # Rumah Genset / Pompa Air / Power House
    PARKING = "parking"  # Gedung Parkir
    GUEST_HOUSE = "guest_house"  # Wisma Tamu / Hotel Kampus

    # --- Misc ---
    OUTDOOR = "outdoor"  # Taman / Area Terbuka (Wi-Fi Outdoor)
    OTHER = "other"


class RoomFunction(str, Enum):
    """
    Fungsi Ruangan - berpengaruh ke prioritas monitoring & power backup.
    """

    # Critical Infrastructure
    MDF = "mdf"  # Main Distribution Frame (Pusat Kabel Gedung)
    IDF = "idf"  # Intermediate Distribution (Rak per Lantai)
    SERVER_ROOM = "server"  # Ruang Server Lokal (Mini DC)
    NOC_ROOM = "noc"  # Ruang Monitoring
    POWER_ROOM = "power"  # Ruang UPS / Panel Listrik

    # Academic & Work
    CLASSROOM = "classroom"  # Ruang Kelas Teori
    LAB_COMPUTER = "lab_pc"  # Lab Komputer
    LAB_TECHNICAL = "lab_tek"  # Lab Teknik (Mesin/Sipil/IoT)
    OFFICE = "office"  # Ruang Kerja Dosen/Staf
    MEETING = "meeting"  # Ruang Rapat

    # Support
    STORAGE = "storage"  # Gudang
    PANTRY = "pantry"  # Dapur/Kantin Kecil
    LOBBY = "lobby"  # Lobby / Resepsionis
    OTHER = "other"


class RackType(str, Enum):
    FULL_CABINET = "42u_cabinet"  # Standar Data Center
    HALF_CABINET = "24u_cabinet"
    WALL_MOUNT = "wall_mount"  # Rak Gantung (CCTV/AP Switch)
    OPEN_FRAME = "open_frame"  # Rak Lab (Tanpa Pintu)
    TWO_POST = "2_post"  # Rak Telco
    OUTDOOR_BOX = "outdoor_box"  # Box Panel Outdoor (IP65)


class RackWidth(str, Enum):
    STANDARD = "19_inch"  # Mayoritas perangkat
    WIDE = "23_inch"  # Telco / legacy
    COMPACT = "10_inch"  # SOHO / mini rack


class OperationalStatus(str, Enum):
    """Status Operasional Aset."""

    PLANNED = "planned"  # Sedang direncakan / dibangun
    ACTIVE = "active"  # Sedang digunakan (Production)
    MAINTENANCE = "maintenance"  # Sedang perbaikan / down
    DECOMMISSIONED = "decommissioned"  # Sudah tidak dipakai (History only)


# ==============================================================================
# 2. SITE (Gedung / Kampus)
# ==============================================================================


class Site(SQLModel, table=True):
    """
    Representasi Lokasi Fisik (Gedung/Area).
    Dipakai untuk mapping VLAN, coverage Wi-Fi, dan penempatan perangkat.
    """

    __tablename__ = "sites"
    __table_args__ = (
        Index("ix_site_status", "status"),
        Index("ix_site_is_deleted", "is_deleted"),
    )

    id: int | None = Field(default=None, primary_key=True)

    # Kode unik (misal: 'GDG-A', 'ASRAMA-1')
    code: str = Field(
        index=True,
        unique=True,
        max_length=20,
        nullable=False,
        description="Kode unik site (mis. GDG-A, ASR-1).",
    )
    name: str = Field(
        max_length=100,
        nullable=False,
        description="Nama lengkap gedung / area.",
    )
    category: SiteCategory = Field(
        default=SiteCategory.ACADEMIC,
        sa_column=Column(
            SaEnum(SiteCategory, native_enum=False), nullable=False, index=True
        ),
        description="Kategori site (academic, dormitory, datacenter, dll.).",
    )

    # [ENTERPRISE] Lifecycle Status
    status: OperationalStatus = Field(
        default=OperationalStatus.ACTIVE,
        sa_column=Column(
            SaEnum(OperationalStatus, native_enum=False),
            nullable=False,
            server_default=OperationalStatus.ACTIVE.value,
        ),
        description="Status operasional gedung.",
    )

    # Operasional
    description: str | None = Field(max_length=255, default=None)
    contact_name: str | None = Field(max_length=100, default=None)
    contact_phone: str | None = Field(max_length=20, default=None)

    # GIS / Peta
    address: str | None = Field(max_length=255, default=None)
    latitude: float | None = Field(
        default=None,
        description="Latitude (WGS84).",
        ge=-90.0,
        le=90.0,
    )
    longitude: float | None = Field(
        default=None,
        description="Longitude (WGS84).",
        ge=-180.0,
        le=180.0,
    )

    # Metadata & Audit (Secure SDLC)
    comment: str | None = Field(
        default=None,
        max_length=200,
        description="Catatan admin (mis. 'Akses kunci di pos satpam').",
    )

    # [ENTERPRISE] Tags & Organization
    tags: List[str] = Field(
        default_factory=list,
        sa_column=Column(ARRAY(String), nullable=True),
        description="Label (mis. ['milik-pemda', 'zona-banjir']).",
    )

    # [ENTERPRISE] Soft Delete & Concurrency
    is_deleted: bool = Field(
        default=False,
        index=True,
        description="Soft delete flag.",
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
            index=True,
            nullable=False,
        ),
    )
    updated_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), onupdate=text("now()")),
    )
    created_by: str | None = Field(default=None, max_length=64)
    updated_by: str | None = Field(default=None, max_length=64)

    # Extra Data (JSONB)
    extra_data: Dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(
            JSONB,
            nullable=True,
            server_default=text("'{}'::jsonb"),
        ),
    )

    # --- RELATIONSHIPS ---
    rooms: List["Room"] = Relationship(back_populates="site")

    # Relasi ke Perangkat (NAS & IoT/Endpoints) - sinkron dengan models.radius
    # [FIX UP037] Clean forward references
    devices: List["Nas"] = Relationship(back_populates="site")
    endpoints: List["NetworkEndpoint"] = Relationship(back_populates="site")

    # [IPAM] Relasi ke Subnet & VLAN
    subnets: List["Subnet"] = Relationship(back_populates="site")
    vlans: List["Vlan"] = Relationship(back_populates="site")

    @field_validator("code")
    @classmethod
    def validate_code(cls, v: str) -> str:
        """Ensure code is uppercase and alphanumeric."""
        if not v.isalnum() and "-" not in v:
            error_msg = "Code must be alphanumeric (dashes allowed)"
            raise ValueError(error_msg)
        return v.upper()

    def __repr__(self) -> str:
        return f"<Site(code='{self.code}', name='{self.name}', status={self.status})>"


# ==============================================================================
# 3. ROOM (Lantai / Ruangan)
# ==============================================================================


class Room(SQLModel, table=True):
    """
    Detail Ruangan di dalam Site.
    Level ini penting buat mapping kabel, AP, rack, dan CCTV.
    """

    __tablename__ = "rooms"
    __table_args__ = (
        # [INTEGRITY] Nama ruangan harus unik DALAM SATU GEDUNG
        UniqueConstraint("site_id", "name", name="uq_rooms_site_name"),
        Index("ix_room_status", "status"),
    )

    id: int | None = Field(default=None, primary_key=True)
    site_id: int = Field(
        foreign_key="sites.id",
        nullable=False,
        index=True,
        description="FK ke site induk (gedung).",
    )

    name: str = Field(
        max_length=100,
        nullable=False,
        description="Nama ruangan (mis. 'Ruang Server Lt.1').",
    )
    floor_number: int = Field(
        default=1,
        nullable=False,
        description="Nomor lantai (boleh negatif untuk basement).",
    )
    function: RoomFunction = Field(
        default=RoomFunction.OFFICE,
        sa_column=Column(SaEnum(RoomFunction, native_enum=False), nullable=False),
        description="Fungsi utama ruangan.",
    )

    # [ENTERPRISE] Lifecycle
    status: OperationalStatus = Field(
        default=OperationalStatus.ACTIVE,
        sa_column=Column(
            SaEnum(OperationalStatus, native_enum=False),
            nullable=False,
            server_default=OperationalStatus.ACTIVE.value,
        ),
    )

    area_sqm: float | None = Field(
        default=None,
        description="Luas ruangan dalam m² (opsional, berguna untuk capacity planning).",
        ge=0.0,
    )
    map_image_url: str | None = Field(
        max_length=255,
        default=None,
        description="URL denah ruangan (untuk overlay AP/rack).",
    )

    # Metadata & Audit
    comment: str | None = Field(default=None, max_length=200)

    # [ENTERPRISE] Soft Delete & Concurrency
    is_deleted: bool = Field(default=False, index=True)
    version: int = Field(
        default=1,
        sa_column=Column(Integer, nullable=False, server_default=text("1")),
    )

    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            index=True,
            nullable=False,
        ),
    )
    updated_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), onupdate=text("now()")),
    )
    created_by: str | None = Field(default=None, max_length=64)
    updated_by: str | None = Field(default=None, max_length=64)

    extra_data: Dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(
            JSONB,
            nullable=True,
            server_default=text("'{}'::jsonb"),
        ),
    )

    # --- RELATIONSHIPS ---
    site: Site = Relationship(back_populates="rooms")
    racks: List["Rack"] = Relationship(back_populates="room")

    # [BI-DIRECTIONAL] NAS devices directly mapped to this room (e.g., AP on ceiling)
    nas_devices: List["Nas"] = Relationship(back_populates="room")


# ==============================================================================
# 4. RACK (Lemari Server)
# ==============================================================================


class Rack(SQLModel, table=True):
    """
    Representasi Fisik Rak Server dengan detail Dimensi & Daya.
    """

    __tablename__ = "racks"
    __table_args__ = (
        # [INTEGRITY] Nama rak harus unik DALAM SATU RUANGAN
        UniqueConstraint("room_id", "name", name="uq_racks_room_name"),
        Index("ix_rack_status", "status"),
    )

    id: int | None = Field(default=None, primary_key=True)
    room_id: int = Field(
        foreign_key="rooms.id",
        nullable=False,
        index=True,
        description="FK ke ruangan tempat rak berada.",
    )

    name: str = Field(
        max_length=50,
        nullable=False,
        description="Label rak (mis. 'RACK-A01').",
    )
    type: RackType = Field(
        default=RackType.FULL_CABINET,
        sa_column=Column(
            SaEnum(RackType, native_enum=False),
            nullable=False,
            server_default=RackType.FULL_CABINET.value,
        ),
        description="Tipe fisik rak.",
    )

    # [ENTERPRISE] Lifecycle
    status: OperationalStatus = Field(
        default=OperationalStatus.ACTIVE,
        sa_column=Column(
            SaEnum(OperationalStatus, native_enum=False),
            nullable=False,
            server_default=OperationalStatus.ACTIVE.value,
        ),
    )

    # Dimensi Unit (U)
    height_units: int = Field(
        default=42,
        nullable=False,
        ge=1,
        le=100,
        description="Tinggi dalam U (1-100).",
    )

    # Standar Fisik
    width_standard: RackWidth = Field(
        default=RackWidth.STANDARD,
        sa_column=Column(
            SaEnum(RackWidth, native_enum=False),
            nullable=False,
            server_default=RackWidth.STANDARD.value,
        ),
        description="Lebar standar (19 inch).",
    )
    depth_mm: int = Field(
        default=1000,
        nullable=False,
        ge=200,
        le=2000,
        description="Kedalaman rak (mm).",
    )

    # Kapasitas Daya (Watt) - Penting untuk manajemen UPS
    max_power_watts: int = Field(
        default=3000,
        nullable=False,
        ge=0,
        description="Perkiraan kapasitas daya maksimal rak (Watt).",
    )

    # Posisi Visual (X,Y pada denah ruangan)
    x_axis: int | None = Field(
        default=None,
        description="Koordinat X di denah ruangan (opsional).",
    )
    y_axis: int | None = Field(
        default=None,
        description="Koordinat Y di denah ruangan (opsional).",
    )

    description: str | None = Field(max_length=255, default=None)

    # Metadata & Audit
    comment: str | None = Field(default=None, max_length=200)

    # [ENTERPRISE] Tags & Concurrency
    tags: List[str] = Field(
        default_factory=list,
        sa_column=Column(ARRAY(String), nullable=True),
    )
    is_deleted: bool = Field(default=False, index=True)
    version: int = Field(
        default=1,
        sa_column=Column(Integer, nullable=False, server_default=text("1")),
    )

    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            index=True,
            nullable=False,
        ),
    )
    updated_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), onupdate=text("now()")),
    )
    created_by: str | None = Field(default=None, max_length=64)
    updated_by: str | None = Field(default=None, max_length=64)

    extra_data: Dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(
            JSONB,
            nullable=True,
            server_default=text("'{}'::jsonb"),
        ),
    )

    # --- RELATIONSHIPS ---
    room: Room = Relationship(back_populates="racks")

    # Relasi ke Perangkat (NAS) yang dipasang di Rak ini
    # [FIX UP037] Clean forward reference
    devices: List["Nas"] = Relationship(back_populates="rack")


# ==============================================================================
# 5. TOPOLOGY LINK (Device Interconnections)
# ==============================================================================


class LinkType(str, Enum):
    """Type of physical/logical link."""

    FIBER = "fiber"
    COPPER = "copper"
    WIRELESS = "wireless"
    VIRTUAL = "virtual"  # VLAN trunk, LAG, etc.


class TopologyLink(SQLModel, table=True):
    """
    [TOPOLOGY] Physical/logical links between network devices.

    Use Cases:
    - Visualize network topology on dashboard
    - Track cable/fiber connections
    - Detect link failures via SNMP traps
    - Generate network diagrams

    [RUST INTEGRATION]
    - Rust Engine may use this for path calculation / STP topology
    """

    __tablename__ = "topology_links"
    __table_args__ = (
        Index("ix_topology_link_source", "source_nas_id"),
        Index("ix_topology_link_target", "target_nas_id"),
        Index("ix_topology_link_status", "status"),
    )

    id: int | None = Field(default=None, primary_key=True)

    # Source device
    source_nas_id: int = Field(
        foreign_key="nas.id",
        nullable=False,
        index=True,
    )
    source_port: str = Field(
        max_length=50,
        nullable=False,
        description="Port on source device (e.g., 'ether1', 'Gi0/1')",
    )

    # Target device
    target_nas_id: int = Field(
        foreign_key="nas.id",
        nullable=False,
        index=True,
    )
    target_port: str = Field(
        max_length=50,
        nullable=False,
        description="Port on target device",
    )

    # Link properties
    link_type: LinkType = Field(
        default=LinkType.COPPER,
        description="Physical medium type",
    )
    speed_mbps: int | None = Field(
        default=None,
        description="Negotiated speed in Mbps",
    )
    is_trunk: bool = Field(
        default=False,
        description="True if this is a VLAN trunk link",
    )

    # Status
    status: OperationalStatus = Field(
        default=OperationalStatus.ACTIVE,
        index=True,
    )

    # Metadata
    description: str | None = Field(default=None, max_length=200)
    cable_id: str | None = Field(
        default=None,
        max_length=50,
        description="Physical cable ID for tracking",
    )

    # [ENTERPRISE] Soft Delete & Concurrency
    is_deleted: bool = Field(default=False, index=True)
    version: int = Field(
        default=1,
        sa_column=Column(Integer, nullable=False, server_default=text("1")),
    )

    # Audit
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True), server_default=text("now()"), nullable=False
        ),
    )
    updated_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), onupdate=text("now()")),
    )
    created_by: str | None = Field(default=None, max_length=64)

    # Relationships
    source_nas: "Nas" = Relationship(
        sa_relationship_kwargs={"foreign_keys": "[TopologyLink.source_nas_id]"}
    )
    target_nas: "Nas" = Relationship(
        sa_relationship_kwargs={"foreign_keys": "[TopologyLink.target_nas_id]"}
    )
