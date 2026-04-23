"""
Topology Models - CNIAP Enterprise v0.9.

Standard: OWASP ASVS V4.1 (Access Control) + TIA-942 (Data Center).
"""

from datetime import UTC, datetime
from enum import StrEnum
from typing import TYPE_CHECKING, Any, List, Optional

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
from sqlalchemy.orm import Mapped
from sqlmodel import Field, Relationship, SQLModel

# [CIRCULAR IMPORT HANDLER]
if TYPE_CHECKING:
    from app.domains.radius.models import Nas, NetworkEndpoint


def utcnow() -> datetime:
    """Helper to ensure all default timestamps are consistent UTC + timezone-aware."""
    return datetime.now(UTC)


# ==============================================================================
# 1. ENUMS & TYPES (Extended for Campus Context)
# ==============================================================================


class SiteCategory(StrEnum):
    """
    Physical Location Category.
    Important for network segmentation strategy (VLAN Policy, QoS, etc.).
    """

    # --- Strategic ---
    HQ = "headquarters"  # Head Office / Rectorate
    DATACENTER = "datacenter"  # Dedicated Server Building
    NOC = "noc"  # Network Operation Center

    # --- Academic ---
    FACULTY = "faculty"  # Faculty Building / Department
    ACADEMIC = "academic"  # General Lecture Building (GKU)
    LIBRARY = "library"  # Central Library
    LAB_BUILDING = "lab_building"  # Integrated Laboratory Building
    AUDITORIUM = "auditorium"  # Main Hall / Convention Center

    # --- Student Life ---
    DORMITORY = "dormitory"  # Student Dormitory
    STUDENT_CENTER = "student_center"  # Student Center / Activity Unit
    CANTEEN = "canteen"  # Canteen / Food Court
    SPORTS = "sports"  # Sports (Gym / Stadium)
    WORSHIP = "worship"  # Mosque / Chapel / Temple

    # --- Operations & Support ---
    OFFICE = "office"  # Admin Office / HR
    SECURITY = "security"  # Security Post / Gate
    WAREHOUSE = "warehouse"  # Logistics / Inventory Warehouse
    UTILITY = "utility"  # Power House / Pump Room / Generator
    PARKING = "parking"  # Parking Building
    GUEST_HOUSE = "guest_house"  # Guest House / Campus Hotel

    # --- Misc ---
    OUTDOOR = "outdoor"  # Park / Open Area (Outdoor Wi-Fi)
    OTHER = "other"


class RoomFunction(StrEnum):
    """
    Room Function - affects monitoring priority & power backup strategy.
    """

    # Critical Infrastructure
    MDF = "mdf"  # Main Distribution Frame (Building Cable Center)
    IDF = "idf"  # Intermediate Distribution (Floor Rack)
    SERVER_ROOM = "server"  # Local Server Room (Mini DC)
    NOC_ROOM = "noc"  # Monitoring Room
    POWER_ROOM = "power"  # UPS Room / Electrical Panel

    # Academic & Work
    CLASSROOM = "classroom"  # Theory Classroom
    LAB_COMPUTER = "lab_pc"  # Computer Lab
    LAB_TECHNICAL = "lab_tek"  # Technical Lab (Engineering/IoT)
    OFFICE = "office"  # Faculty/Staff Office
    MEETING = "meeting"  # Meeting Room

    # Support
    STORAGE = "storage"  # Storage / Warehouse
    PANTRY = "pantry"  # Pantry / Small Kitchen
    LOBBY = "lobby"  # Lobby / Reception
    OTHER = "other"


class RackType(StrEnum):
    FULL_CABINET = "42u_cabinet"  # Standard Data Center
    HALF_CABINET = "24u_cabinet"
    WALL_MOUNT = "wall_mount"  # Wall Rack (CCTV/AP Switch)
    OPEN_FRAME = "open_frame"  # Lab Rack (No Doors)
    TWO_POST = "2_post"  # Telco Rack
    OUTDOOR_BOX = "outdoor_box"  # Outdoor Box (IP65)


class RackWidth(StrEnum):
    STANDARD = "19_inch"  # Majority of devices
    WIDE = "23_inch"  # Telco / legacy
    COMPACT = "10_inch"  # SOHO / mini rack


class OperationalStatus(StrEnum):
    """Asset Operational Status."""

    PLANNED = "planned"  # Being planned / under construction
    ACTIVE = "active"  # In use (Production)
    MAINTENANCE = "maintenance"  # Under repair / down
    DECOMMISSIONED = "decommissioned"  # No longer in use (History only)


# ==============================================================================
# 2. SITE (Gedung / Kampus)
# ==============================================================================


class Site(SQLModel, table=True):
    """
    Physical Location Representation (Building/Area).
    Used for mapping VLANs, Wi-Fi coverage, and device placement.
    """

    __tablename__ = "sites"
    __table_args__ = (
        Index("ix_site_status", "status"),
        Index("ix_site_is_deleted", "is_deleted"),
        Index("ix_site_extra_data", "extra_data", postgresql_using="gin"),
    )

    id: int | None = Field(default=None, primary_key=True)

    # Unique code (e.g., 'BLDG-A', 'DORM-1')
    code: str = Field(
        index=True,
        unique=True,
        max_length=20,
        nullable=False,
        description="Unique site code (e.g. BLDG-A, DORM-1).",
    )
    name: str = Field(
        max_length=100,
        nullable=False,
        description="Full building / area name.",
    )
    category: SiteCategory = Field(
        default=SiteCategory.ACADEMIC,
        sa_column=Column(
            SaEnum(SiteCategory, native_enum=False),
            nullable=False,
            index=True,
        ),
        description="Site category (academic, dormitory, datacenter, etc.).",
    )

    # [ENTERPRISE] Lifecycle Status
    status: OperationalStatus = Field(
        default=OperationalStatus.ACTIVE,
        sa_column=Column(
            SaEnum(OperationalStatus, native_enum=False),
            nullable=False,
            server_default=OperationalStatus.ACTIVE.value,
        ),
        description="Building operational status.",
    )

    # Operations
    description: str | None = Field(max_length=255, default=None)
    contact_name: str | None = Field(max_length=100, default=None)
    contact_phone: str | None = Field(max_length=20, default=None)

    # GIS / Map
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
        description="Admin notes (e.g. 'Key access at security post').",
    )

    # [ENTERPRISE] Tags & Organization
    tags: list[str] = Field(
        default_factory=list,
        sa_column=Column(ARRAY(String), nullable=True),
        description="Labels (e.g. ['owned-by-govt', 'flood-zone']).",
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
    extra_data: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(
            JSONB,
            nullable=True,
            server_default=text("'{}'::jsonb"),
        ),
    )

    # --- RELATIONSHIPS ---
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    rooms: Mapped[List["Room"]] = Relationship(
        back_populates="site",
        sa_relationship_kwargs={"lazy": "selectin"},
    )

    # Relations to Devices (NAS & IoT/Endpoints) - sync with models.radius
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    devices: Mapped[List["Nas"]] = Relationship(
        back_populates="site",
        sa_relationship_kwargs={"lazy": "selectin"},
    )
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    endpoints: Mapped[List["NetworkEndpoint"]] = Relationship(
        back_populates="site",
        sa_relationship_kwargs={"lazy": "selectin"},
    )

    # [IPAM] Relations to Subnet & VLAN
    # [FIX] Use explicit string forward refs for TYPE_CHECKING imports
    # subnets: list["Subnet"] = Relationship(
    #     back_populates="site", sa_relationship_kwargs={"lazy": "selectin"}
    # )
    # vlans: list["Vlan"] = Relationship(
    #     back_populates="site", sa_relationship_kwargs={"lazy": "selectin"}
    # )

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
    Room Detail within a Site.
    This level is critical for mapping cables, APs, racks, and CCTV.
    """

    __tablename__ = "rooms"
    __table_args__ = (
        # [INTEGRITY] Room name must be unique WITHIN A SITE
        UniqueConstraint("site_id", "name", name="uq_rooms_site_name"),
        Index("ix_room_status", "status"),
        Index("ix_room_extra_data", "extra_data", postgresql_using="gin"),
    )

    id: int | None = Field(default=None, primary_key=True)
    site_id: int = Field(
        foreign_key="sites.id",
        nullable=False,
        index=True,
        description="FK to parent site (building).",
    )

    name: str = Field(
        max_length=100,
        nullable=False,
        description="Room name (e.g. 'Server Room Lvl 1').",
    )
    floor_number: int = Field(
        default=1,
        nullable=False,
        description="Floor number (negative allowed for basement).",
    )
    function: RoomFunction = Field(
        default=RoomFunction.OFFICE,
        sa_column=Column(SaEnum(RoomFunction, native_enum=False), nullable=False),
        description="Main room function.",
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
        description="Room area in m² (optional, useful for capacity planning).",
        ge=0.0,
    )
    map_image_url: str | None = Field(
        max_length=255,
        default=None,
        description="Room layout URL (for AP/rack overlay).",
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

    extra_data: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(
            JSONB,
            nullable=True,
            server_default=text("'{}'::jsonb"),
        ),
    )

    # --- RELATIONSHIPS ---
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    site: Mapped[Optional["Site"]] = Relationship(
        back_populates="rooms",
        sa_relationship_kwargs={"lazy": "selectin"},
    )
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    racks: Mapped[List["Rack"]] = Relationship(
        back_populates="room",
        sa_relationship_kwargs={"lazy": "selectin"},
    )

    # [BI-DIRECTIONAL] NAS devices directly mapped to this room (e.g., AP on ceiling)
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    nas_devices: Mapped[List["Nas"]] = Relationship(
        back_populates="room",
        sa_relationship_kwargs={"lazy": "selectin"},
    )


# ==============================================================================
# 4. RACK (Lemari Server)
# ==============================================================================


class Rack(SQLModel, table=True):
    """
    Physical Server Rack Representation with Dimensions & Power details.
    """

    __tablename__ = "racks"
    __table_args__ = (
        # [INTEGRITY] Rack name must be unique WITHIN A ROOM
        UniqueConstraint("room_id", "name", name="uq_racks_room_name"),
        Index("ix_rack_status", "status"),
        Index("ix_rack_extra_data", "extra_data", postgresql_using="gin"),
    )

    id: int | None = Field(default=None, primary_key=True)
    room_id: int = Field(
        foreign_key="rooms.id",
        nullable=False,
        index=True,
        description="FK to the room where the rack is located.",
    )

    name: str = Field(
        max_length=50,
        nullable=False,
        description="Rack label (e.g. 'RACK-A01').",
    )
    type: RackType = Field(
        default=RackType.FULL_CABINET,
        sa_column=Column(
            SaEnum(RackType, native_enum=False),
            nullable=False,
            server_default=RackType.FULL_CABINET.value,
        ),
        description="Physical rack type.",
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

    # Dimensions (U)
    height_units: int = Field(
        default=42,
        nullable=False,
        ge=1,
        le=100,
        description="Height in U (1-100).",
    )

    # Physical Standard
    width_standard: RackWidth = Field(
        default=RackWidth.STANDARD,
        sa_column=Column(
            SaEnum(RackWidth, native_enum=False),
            nullable=False,
            server_default=RackWidth.STANDARD.value,
        ),
        description="Standard width (19 inch).",
    )
    depth_mm: int = Field(
        default=1000,
        nullable=False,
        ge=200,
        le=2000,
        description="Rack depth (mm).",
    )

    # Power Capacity (Watt) - Important for UPS management
    max_power_watts: int = Field(
        default=3000,
        nullable=False,
        ge=0,
        description="Estimated maximum rack power capacity (Watt).",
    )

    # Visual Position (X,Y on room layout)
    x_axis: int | None = Field(
        default=None,
        description="X coordinate on room layout (optional).",
    )
    y_axis: int | None = Field(
        default=None,
        description="Y coordinate on room layout (optional).",
    )

    description: str | None = Field(max_length=255, default=None)

    # Metadata & Audit
    comment: str | None = Field(default=None, max_length=200)

    # [ENTERPRISE] Tags & Concurrency
    tags: list[str] = Field(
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

    extra_data: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(
            JSONB,
            nullable=True,
            server_default=text("'{}'::jsonb"),
        ),
    )

    # --- RELATIONSHIPS ---
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    room: Mapped[Optional["Room"]] = Relationship(
        back_populates="racks",
        sa_relationship_kwargs={"lazy": "selectin"},
    )

    # Relations to Devices (NAS) installed in this Rack
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    devices: Mapped[List["Nas"]] = Relationship(
        back_populates="rack",
        sa_relationship_kwargs={"lazy": "selectin"},
    )


# ==============================================================================
# 5. TOPOLOGY LINK (Device Interconnections)
# ==============================================================================


class LinkType(StrEnum):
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

    # Relationships
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    source_nas: Mapped[Optional["Nas"]] = Relationship(
        sa_relationship_kwargs={
            "foreign_keys": "[TopologyLink.source_nas_id]",
            "lazy": "selectin",
        },
    )
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    target_nas: Mapped[Optional["Nas"]] = Relationship(
        sa_relationship_kwargs={
            "foreign_keys": "[TopologyLink.target_nas_id]",
            "lazy": "selectin",
        },
    )
