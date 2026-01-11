"""
Policy Group Model - Campus NMS vNext.

Hierarchical policy organization for Campus → Faculty → Department structure.
Supports policy inheritance and overrides.

Standards:
- NIST SP 800-207 (Zero Trust)
- OWASP ASVS V4.1 (Access Control)
"""

# NOTE: strictly no 'from __future__ import annotations' for SQLModel compatibility

from datetime import UTC, datetime
from enum import Enum
from typing import TYPE_CHECKING, Any

from sqlalchemy import Column, DateTime, Integer, text
from sqlalchemy import String as SaString
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlmodel import Field, SQLModel

if TYPE_CHECKING:
    pass


def utcnow() -> datetime:
    return datetime.now(UTC)


# ==============================================================================
# ENUMS
# ==============================================================================


class InheritanceMode(str, Enum):
    """How child groups inherit policies from parents."""

    INHERIT = "inherit"  # Apply parent policies first, then child
    OVERRIDE = "override"  # Child policies completely replace parent
    MERGE = "merge"  # Merge parent and child, child takes priority on conflict


class GroupType(str, Enum):
    """Type of organizational group."""

    CAMPUS = "campus"  # Top-level (e.g., "Universitas X")
    FACULTY = "faculty"  # Fakultas
    DEPARTMENT = "department"  # Jurusan/Program Studi
    UNIT = "unit"  # Unit kerja (UPT, Lab, dll)
    CUSTOM = "custom"  # Custom grouping


# ==============================================================================
# POLICY GROUP MODEL
# ==============================================================================


class PolicyGroup(SQLModel, table=True):
    """
    Hierarchical policy group for organizational structure.

    Supports tree structure: Campus → Faculty → Department → Unit
    Policies can be inherited or overridden at each level.
    """

    __tablename__ = "policy_groups"

    id: int | None = Field(default=None, primary_key=True)

    # --- Identity ---
    name: str = Field(
        max_length=100,
        nullable=False,
        description="Group name (e.g., 'Fakultas Teknik').",
    )
    slug: str = Field(
        max_length=100,
        unique=True,
        index=True,
        nullable=False,
        description="URL-friendly identifier.",
        regex=r"^[a-z0-9-_]+$",
    )
    description: str | None = Field(
        default=None,
        max_length=500,
        description="Group description.",
    )

    # --- Hierarchy ---
    parent_id: int | None = Field(
        default=None,
        foreign_key="policy_groups.id",
        index=True,
        description="Parent group ID (null = root/campus level).",
    )

    group_type: GroupType = Field(
        default=GroupType.CUSTOM,
        description="Type of organizational group.",
    )

    # Path for efficient tree queries (materialized path pattern)
    # Format: "/1/5/12/" where numbers are group IDs
    path: str = Field(
        default="/",
        max_length=500,
        description="Materialized path for efficient tree queries.",
    )

    depth: int = Field(
        default=0,
        ge=0,
        description="Depth in hierarchy (0 = root).",
    )

    # --- Inheritance Behavior ---
    inheritance_mode: InheritanceMode = Field(
        default=InheritanceMode.INHERIT,
        description="How this group inherits parent policies.",
    )

    # Explicit policy assignments (policy_rule IDs)
    assigned_policy_ids: list[int] = Field(
        default_factory=list,
        sa_column=Column(
            ARRAY(Integer),
            server_default=text("'{}'::integer[]"),
        ),
        description="Policy rule IDs explicitly assigned to this group.",
    )

    # --- Organization Mapping ---
    # Links to external organization systems (academic, HR, etc.)
    external_org_id: str | None = Field(
        default=None,
        max_length=100,
        index=True,
        description="External organization ID (e.g., from SIAKAD).",
    )

    # Target matching criteria (who belongs to this group)
    # Can match by RADIUS group, username pattern, IP range, etc.
    target_criteria: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(
            JSONB,
            nullable=False,
            server_default=text("'{}'::jsonb"),
        ),
        description="Criteria to auto-assign users to this group.",
    )

    # --- Metadata ---
    is_active: bool = Field(default=True, index=True)
    is_system: bool = Field(
        default=False,
        description="System-defined group (cannot be deleted).",
    )

    member_count: int = Field(
        default=0,
        ge=0,
        description="Cached count of members in this group.",
    )

    # --- Tags for filtering ---
    tags: list[str] = Field(
        default_factory=list,
        sa_column=Column(
            ARRAY(SaString),
            server_default=text("'{}'::text[]"),
        ),
        description="Tags for organization and filtering.",
    )

    # --- Audit ---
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
        sa_column=Column(
            DateTime(timezone=True),
            nullable=True,
            onupdate=text("now()"),
        ),
    )
    created_by: str | None = Field(default=None, max_length=64)

    # --- Helper Methods ---
    def get_path_ids(self) -> list[int]:
        """Get list of parent group IDs from path."""
        if not self.path or self.path == "/":
            return []
        return [int(x) for x in self.path.strip("/").split("/") if x]

    def is_descendant_of(self, group_id: int) -> bool:
        """Check if this group is a descendant of another group."""
        return f"/{group_id}/" in self.path

    def get_full_path(self) -> str:
        """Get full path including this group's ID."""
        if self.id is None:
            return self.path
        return f"{self.path.rstrip('/')}/{self.id}/"


# ==============================================================================
# GROUP MEMBERSHIP MODEL (Optional - for explicit user assignments)
# ==============================================================================


class PolicyGroupMembership(SQLModel, table=True):
    """
    Explicit user membership in policy groups.

    Used when automatic matching via target_criteria is not sufficient.
    """

    __tablename__ = "policy_group_memberships"

    id: int | None = Field(default=None, primary_key=True)

    group_id: int = Field(
        foreign_key="policy_groups.id",
        index=True,
        nullable=False,
    )

    # Member identifier (username or RADIUS group)
    member_type: str = Field(
        max_length=20,
        default="user",
        description="Type: 'user' or 'radius_group'.",
    )
    member_id: str = Field(
        max_length=100,
        index=True,
        nullable=False,
        description="Username or RADIUS group name.",
    )

    # Validity period (optional)
    valid_from: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
    )
    valid_until: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
    )

    # Audit
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
        ),
    )
    created_by: str | None = Field(default=None, max_length=64)

    def is_valid(self) -> bool:
        """Check if membership is currently valid."""
        now = datetime.now(UTC)
        if self.valid_from and now < self.valid_from:
            return False
        if self.valid_until and now > self.valid_until:
            return False
        return True
