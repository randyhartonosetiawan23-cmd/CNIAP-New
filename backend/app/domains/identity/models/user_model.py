# [CRITICAL] Do NOT use '' here.
"""User Identity Models - Campus NMS vNext.

Standard: OWASP ASVS V2 (Authentication) + V4 (Access Control).
"""

# Use explicit typing.Optional, typing.List, typing.Dict for compatibility.

import uuid
from datetime import datetime, timedelta
from typing import TYPE_CHECKING, Any, Optional

from sqlalchemy import (
    Column,
    DateTime,
    Index,
    Integer,
    UniqueConstraint,
    text,
)
from sqlalchemy import (
    Enum as SaEnum,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlmodel import Field, Relationship, SQLModel

from app.core.datetime_utils import utcnow
from app.core.models.base import VersionedModelMixin
from app.security.encryption import EncryptedString
from app.utils.identifiers import uuid7

if TYPE_CHECKING:
    from app.domains.identity.models.role_model import Role
    from app.domains.identity.models.session_model import AdminSession

from app.domains.identity.models.role_model import AdminRole

# Redundant local utcnow removed - using app.core.datetime_utils.utcnow


# ==============================================================================
# ADMIN USER MODEL (IAM)
# ==============================================================================


class AdminUser(SQLModel, VersionedModelMixin, table=True):
    """[IAM] Administrator NMS / Radius Management.

    Enterprise Features:
    - ID Enumeration Protection: Uses `public_id` (UUID) for API exposure.
    - Concurrency Control: Uses `version` for Optimistic Locking.
    - Soft Delete: Audit trail for deleted data (Logical Delete).
    - Brute Force Protection: Lockout mechanism (failed_login_count).
    """

    __tablename__ = "admin_users"
    __table_args__ = (
        UniqueConstraint("username", name="uq_admin_users_username"),
        UniqueConstraint("email", name="uq_admin_users_email"),
        # [PERFORMANCE] Covering Index for Login (Index Only Scan) - PG 18.1 Optimized
        Index(
            "ix_admin_users_login",
            "username",
            "is_active",
            "is_deleted",
            postgresql_include=["hashed_password", "id", "role_id", "public_id"],
        ),
    )

    # Internal Primary Key (Integer for Performance/Joins)
    id: int | None = Field(default=None, primary_key=True)

    # [SECURITY] Public ID (UUID) for API URL (Prevent ID Enumeration)
    public_id: uuid.UUID = Field(
        default_factory=uuid7,
        index=True,
        unique=True,
        nullable=False,
        description="Public ID (UUIDv7) for API/URL exposure.",
    )

    # --- Basic Identity (PII) ---
    username: str = Field(
        max_length=50,
        nullable=False,
        description="Unique User ID for admin login.",
    )
    email: str = Field(
        max_length=100,
        nullable=False,
        description="Admin work email (notifications & audit).",
    )
    full_name: str = Field(
        max_length=100,
        nullable=False,
        description="Full name for audit/logs.",
    )

    # Department/Unit (Optional, e.g., 'IT Support', 'Academic')
    department: str | None = Field(default=None, max_length=100)

    # --- Security (Authentication) ---
    # Password must be hashed (Argon2id/Bcrypt) in the service layer.
    hashed_password: str = Field(
        max_length=255,
        nullable=False,
        description="Password hash (never exposed via API).",
    )

    # Timestamp of last password change (Password Age Policy)
    password_changed_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            nullable=False,
            server_default=text("now()"),
        ),
    )

    # Flag for periodic password rotation policy (optional)
    must_rotate_password: bool = Field(
        default=False,
        description="True if user must rotate password (e.g., every 90 days).",
    )

    # [ZERO TRUST] MFA & Session Security
    mfa_enabled: bool = Field(
        default=False,
        description="Enforce Multi-Factor Authentication.",
    )
    mfa_secret: str | None = Field(
        default=None,
        sa_column=Column(EncryptedString(128), nullable=True),
        description="Encrypted TOTP Secret (Base32). Never expose via API.",
    )
    token_version: int = Field(
        default=1,
        sa_column=Column(Integer, nullable=False, server_default=text("1")),
        description="Incremented on password change or session invalidation to invalidate old tokens.",
    )

    # [ZERO TRUST] Recovery Codes (Hashed) - JSON List
    recovery_codes: list[str] | None = Field(
        default=None,
        sa_column=Column(JSONB, nullable=True),
        description="List of hashed recovery codes (bcrypt).",
    )

    # Legacy Label (can be used in UI for high-level grouping)
    admin_role: AdminRole = Field(
        default=AdminRole.VIEWER,
        sa_column=Column(
            SaEnum(AdminRole, native_enum=False),
            nullable=False,
            index=True,
        ),
        description="High-level admin classification (legacy label).",
    )

    # Dynamic Role (FK to roles table) - Source of Truth for Permissions (RBAC)
    role_id: uuid.UUID | None = Field(
        default=None,
        foreign_key="roles.id",
        index=True,
        description="Relation to dynamic Role.",
    )
    # String forward ref to Role
    role_obj: Optional["Role"] = Relationship(  # noqa: UP037 UP045
        back_populates="users",
        sa_relationship_kwargs={"lazy": "selectin"},
    )

    # Session tracking (bi-directional relationship)
    # String forward ref to AdminSession
    sessions: list["AdminSession"] = Relationship(  # noqa: UP037
        back_populates="user",
        sa_relationship_kwargs={"lazy": "selectin"},
    )

    # Active/Inactive Status (Soft Disable)
    is_active: bool = Field(
        default=True,
        description="If False, account cannot login.",
    )

    # --- Lockout / Brute Force Protection ---
    failed_login_count: int = Field(
        default=0,
        description="Consecutive failed login attempts.",
    )
    locked_until: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
        description="If set, account is locked until this time (UTC).",
    )

    # Force Change Password (New User / Critical Reset)
    # [DEPRECATED] Use must_rotate_password instead. Kept for DB compatibility.
    require_password_change: bool = Field(
        default=False,
        description="DEPRECATED: Use must_rotate_password.",
    )

    # --- Audit Trail (Access Logs) ---
    last_login_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
    )
    last_login_ip: str | None = Field(
        default=None,
        max_length=45,
        description="Last login IPv4/IPv6 address.",
    )

    # --- Metadata & Audit ---
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
            index=True,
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

    # [ENTERPRISE] Soft Delete Flag
    is_deleted: bool = Field(
        default=False,
        index=True,
        description="If True, treated as deleted (Logical Delete).",
    )
    deleted_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
    )


    # User Preferences (JSONB): dark mode, language, notifications, etc.
    extra_data: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(
            JSONB,
            nullable=False,
            server_default=text("'{}'::jsonb"),
        ),
        description="Additional metadata (Non-Sensitive).",
    )

    # --- SSO Integration ---
    sso_provider: str | None = Field(
        default=None,
        max_length=50,
        description="Provider ID (google, azure_ad, etc) if user from SSO.",
    )
    sso_id: str | None = Field(
        default=None,
        max_length=255,
        index=True,
        description="Unique Sub/ID from IdP Provider.",
    )

    # --- Audit Metadata ---
    created_by: str | None = Field(
        default=None,
        max_length=100,
        description="Username/System that created this user.",
    )
    updated_by: str | None = Field(
        default=None,
        max_length=100,
        description="Username/System that last modified this user.",
    )

    # ==========================================================================
    # Helper Methods (Domain Logic)
    # ==========================================================================

    @property
    def is_locked(self) -> bool:
        """Check if account is currently locked."""
        if not self.locked_until:
            return False
        return self.locked_until > utcnow()

    @property
    def is_superuser(self) -> bool:
        """Check if user is Super Admin (based on role).
        """
        return self.admin_role == AdminRole.SUPER_ADMIN

    # 2026-07-05 / Add role_slug and role_name properties / Ensure proper propagation of role metadata to frontend / Prevents missing administration modules (NAS, Settings) / none
    @property
    def role_slug(self) -> str | None:
        """Get role slug dynamically for serialization."""
        if self.is_superuser:
            return "super_admin"
        if self.role_obj:
            return self.role_obj.slug
        return None

    @property
    def role_name(self) -> str | None:
        """Get role display name dynamically for serialization."""
        if self.is_superuser:
            return "Super Administrator"
        if self.role_obj:
            return self.role_obj.name
        return None

    # 2026-07-05 / Add permissions property / Expose list of effective user permissions to Pydantic serialization / Enables frontend to disable/hide options dynamically and accurately / none
    @property
    def permissions(self) -> list[str]:
        """Get effective permission list for this user."""
        if self.is_superuser:
            from app.domains.identity.models.auth_types_model import Permission
            return [p.value for p in Permission]
        if self.role_obj and self.role_obj.permissions:
            return self.role_obj.permissions
        return []

    def has_perm(self, permission: str) -> bool:
        """Check if user has specific permission (via Role).
        """
        if self.is_superuser:
            return True
        if not self.role_obj:
            return False
        return permission in self.role_obj.permissions

    def register_login_failure(
        self,
        *,
        max_attempts: int = 5,
        lock_minutes: int = 15,
    ) -> None:
        """Called on every failed login attempt.
        Auto-locks if failures >= max_attempts.
        """
        self.failed_login_count += 1

        if self.failed_login_count >= max_attempts:
            self.locked_until = utcnow() + timedelta(minutes=lock_minutes)

    def register_login_success(self, ip: str | None = None) -> None:
        """Reset failure counter, set last_login, and unlock account.
        """
        self.failed_login_count = 0
        self.locked_until = None
        self.last_login_at = utcnow()
        if ip:
            self.last_login_ip = ip

    def mark_password_changed(self) -> None:
        """Called when password is reset/changed.
        """
        self.password_changed_at = utcnow()
        # [COMPAT] Clear both flags
        self.require_password_change = False
        self.must_rotate_password = False

    def can_login(self) -> bool:
        """Shortcut check: Active + Not Locked + Not Deleted.
        """
        if self.is_deleted:
            return False
        return self.is_active and not self.is_locked

    def __repr__(self) -> str:
        """Secure representation masking sensitive data."""
        return (
            f"<AdminUser(id={self.id}, username='{self.username}', "
            f"email='{self.email}', role={self.admin_role}, "
            f"active={self.is_active}, locked={self.is_locked})>"
        )
