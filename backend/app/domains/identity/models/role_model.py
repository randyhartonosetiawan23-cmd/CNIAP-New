"""
RBAC Role Management - CNIAP Enterprise v0.9.

Enhanced: OWASP ASVS V4 + Audit Trail + Zero Trust.
"""

import uuid
from datetime import UTC, datetime
from enum import StrEnum
from typing import TYPE_CHECKING, Any, List

from sqlalchemy import Column, DateTime, Text, text
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import Mapped
from sqlmodel import Field, Relationship, SQLModel

if TYPE_CHECKING:
    from app.domains.identity.models.user_model import AdminUser


def utcnow() -> datetime:
    """Helper: all default timestamps must be timezone-aware (UTC)."""
    return datetime.now(UTC)


# ==============================================================================
# RBAC ROLES (LEGACY LABEL & DYNAMIC BASE)
# ==============================================================================


class AdminRole(StrEnum):
    """
    "Admin Class" Label (legacy / high-level grouping).
    Used for quick UI filtering, not for enforcement logic.

    OWASP ASVS V4.1.2: Resource-based access control
    """

    SUPER_ADMIN = "super_admin"
    NET_OPS = "net_ops"
    HELPDESK = "helpdesk"
    AUDITOR = "auditor"
    VIEWER = "viewer"


class RoleBase(SQLModel):
    """Base schema for Role."""

    name: str = Field(max_length=50, index=True, unique=True)
    slug: str = Field(max_length=50, index=True, unique=True)
    description: str | None = Field(default=None, max_length=255)

    permissions: list[str] = Field(
        default_factory=list,
        sa_column=Column(JSONB, nullable=False, server_default=text("'[]'::jsonb")),
        description="List of Permission Enum values (granular). OWASP ASVS V4.1.3",
    )

    # [NEW] Security Enhancements
    max_sessions: int | None = Field(
        default=None,
        description="Maximum concurrent sessions for users with this role. None = unlimited",
    )
    session_timeout_minutes: int = Field(
        default=480,  # 8 hours
        description="Idle session timeout in minutes. OWASP ASVS V3.3.2",
    )
    require_mfa: bool = Field(
        default=False,
        description="Force MFA for all users with this role. OWASP ASVS V2.8.1",
    )
    ip_whitelist: list[str] = Field(
        default_factory=list,
        sa_column=Column(ARRAY(Text), nullable=True),
        description="Allowed IP ranges (CIDR) for this role. Empty = no restriction",
    )


class Role(RoleBase, table=True):
    """
    [RBAC] Dynamic Role Definition with Security Enhancements.

    Security Features:
    - Permission validation (OWASP ASVS V4.1.3)
    - Audit trail for role changes (OWASP ASVS V7.1.1)
    - Session limits (Zero Trust)
    - IP restrictions (Defense in Depth)
    - MFA enforcement (OWASP ASVS V2.8.1)
    """

    __tablename__ = "roles"

    id: uuid.UUID = Field(
        default_factory=uuid.uuid4,
        primary_key=True,
        index=True,
        nullable=False,
    )

    is_system: bool = Field(
        default=False,
        description="If True, this role cannot be deleted (Built-in).",
    )

    is_active: bool = Field(
        default=True,
        index=True,
        description="Role can be deactivated without deletion. OWASP ASVS V4.1.2",
    )

    # [NEW] Priority/Ordering for role hierarchy
    priority: int = Field(
        default=100,
        description="Lower number = higher priority. SUPER_ADMIN = 1, VIEWER = 100",
    )

    # [NEW] Audit Trail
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
    created_by: uuid.UUID | None = Field(
        default=None,
        description="User ID who created this role",
    )
    updated_by: uuid.UUID | None = Field(
        default=None,
        description="User ID who last modified this role",
    )

    # [NEW] Change tracking
    change_reason: str | None = Field(
        default=None,
        sa_column=Column(Text),
        description="Last change reason for audit compliance",
    )
    # [RENAMED] 'metadata' → 'extra_data' (SQLAlchemy Declarative reserved)
    extra_data: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSONB, nullable=False, server_default=text("'{}'::jsonb")),
        description="Additional metadata for extensibility",
    )

    # Relation to Users
    # [FIX] Quoted forward reference required — AdminUser imported under TYPE_CHECKING only
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    users: Mapped[List["AdminUser"]] = Relationship(  # noqa: UP037
        back_populates="role_obj",
        sa_relationship_kwargs={"lazy": "selectin"},
    )

    # --------------------------------------------------------------------------
    #  VALIDATION & BUSINESS LOGIC
    # --------------------------------------------------------------------------

    def validate_permissions(self) -> tuple[bool, list[str]]:
        """
        Validate permission list against registered permissions.

        Returns:
            (is_valid, error_messages)

        OWASP ASVS V4.1.5: Access controls fail securely
        """
        from app.domains.identity.models.auth_types_model import (
            PERMISSION_BY_VALUE,
            validate_permission_dependencies,
        )

        errors: list[str] = []
        valid_perms = []

        # 1. Check all permissions are valid
        for perm_str in self.permissions:
            if perm_str not in PERMISSION_BY_VALUE:
                errors.append(f"Unknown permission: {perm_str}")
            else:
                valid_perms.append(PERMISSION_BY_VALUE[perm_str])

        # 2. Check permission dependencies
        if valid_perms:
            deps_valid, deps_errors = validate_permission_dependencies(valid_perms)
            if not deps_valid:
                errors.extend(deps_errors)

        return len(errors) == 0, errors

    def has_permission(self, permission: str) -> bool:
        """Check if role has specific permission."""
        return permission in self.permissions

    def has_any_permission(self, permissions: list[str]) -> bool:
        """Check if role has any of the specified permissions."""
        return any(p in self.permissions for p in permissions)

    def has_all_permissions(self, permissions: list[str]) -> bool:
        """Check if role has all of the specified permissions."""
        return all(p in self.permissions for p in permissions)

    def get_critical_permissions(self) -> list[str]:
        """Get list of critical permissions assigned to this role."""
        from app.domains.identity.models.auth_types_model import is_critical_permission

        return [p for p in self.permissions if is_critical_permission(p)]

    def is_higher_priority_than(self, other_role: Role) -> bool:
        """
        Check if this role has higher priority (lower number = higher priority).

        Used for privilege escalation prevention:
        - User with NET_OPS (priority 20) cannot modify SUPER_ADMIN role (priority 1)

        OWASP ASVS V4.1.2: Prevent privilege escalation
        """
        return self.priority < other_role.priority

    def can_be_deleted(self) -> bool:
        """Check if role can be deleted (not system + no users)."""
        return not self.is_system and len(self.users) == 0

    def to_audit_dict(self) -> dict[str, Any]:
        """Create audit-friendly dictionary representation."""
        return {
            "id": str(self.id),
            "name": self.name,
            "slug": self.slug,
            "permissions": self.permissions,
            "is_system": self.is_system,
            "is_active": self.is_active,
            "priority": self.priority,
            "require_mfa": self.require_mfa,
            "max_sessions": self.max_sessions,
            "session_timeout_minutes": self.session_timeout_minutes,
            "ip_whitelist": self.ip_whitelist,
            "total_users": len(self.users) if self.users else 0,
        }

    def __repr__(self) -> str:
        return (
            f"<Role(slug='{self.slug}', name='{self.name}', priority={self.priority})>"
        )


# ==============================================================================
# DEFAULT ROLE TEMPLATES (for seeding)
# ==============================================================================

DEFAULT_ROLES = {
    "super_admin": {
        "name": "Super Administrator",
        "slug": "super_admin",
        "description": "Full system access with all permissions",
        "permissions": ["*"],  # Special case: all permissions
        "is_system": True,
        "priority": 1,
        "require_mfa": True,
        "max_sessions": 3,
        "session_timeout_minutes": 240,  # 4 hours
    },
    "net_ops": {
        "name": "Network Operations",
        "slug": "net_ops",
        "description": "Network device and infrastructure management",
        "permissions": [
            # RADIUS
            "radius:read",
            "radius:write",
            "radius:coa",
            "radius:profile",
            "radius:ippool",
            "radius:endpoint",
            "radius:test_auth",
            # Device
            "device:read",
            "device:write",
            "device:config",
            "topology:read",
            "topology:write",
            "topology:tag",
            # System
            "system:read",
            "system:health",
            "system:logs",
            # Telemetry
            "telemetry:read",
            "telemetry:write",
            "audit:read",
            # Jobs
            "job:read",
            "job:run",
            "job:cancel",
            # Reports
            "report:read",
            "report:export",
            # [NEW] Monitoring (Full access)
            "monitoring:read",
            "monitoring:ack",
            "monitoring:config",
            "monitoring:sync",
            # [NEW] Infrastructure (Read-only - no embed for safety)
            "infra:read",
            "infra:logs",
        ],
        "is_system": True,
        "priority": 20,
        "require_mfa": True,
        "max_sessions": 5,
    },
    "helpdesk": {
        "name": "Helpdesk Support",
        "slug": "helpdesk",
        "description": "User support and basic administration",
        "permissions": [
            "iam:read",
            "radius:read",
            "radius:profile",
            "device:read",
            "topology:read",
            "voucher:generate",
            "voucher:print",
            "telemetry:read",
            "report:read",
            # [NEW] Monitoring (Read-only for support visibility)
            "monitoring:read",
        ],
        "is_system": True,
        "priority": 50,
        "require_mfa": False,
        "max_sessions": 3,
    },
    "auditor": {
        "name": "Security Auditor",
        "slug": "auditor",
        "description": "Read-only access for security and compliance auditing",
        "permissions": [
            "iam:read",
            "iam:audit",
            "audit:read",
            "audit:export",
            "system:read",
            "system:logs",
            "telemetry:read",
            "report:read",
            "report:export",
            # [NEW] Monitoring + Infrastructure (Read-only for audit)
            "monitoring:read",
            "infra:read",
            "infra:logs",
        ],
        "is_system": True,
        "priority": 30,
        "require_mfa": True,
        "max_sessions": 2,
    },
    "viewer": {
        "name": "Read-Only Viewer",
        "slug": "viewer",
        "description": "Dashboard viewing only, no modifications",
        "permissions": [
            "device:read",
            "topology:read",
            "telemetry:read",
            "report:read",
            # [NEW] Monitoring (Read-only for visibility)
            "monitoring:read",
        ],
        "is_system": True,
        "priority": 100,
        "require_mfa": False,
        "max_sessions": 5,
    },
}
