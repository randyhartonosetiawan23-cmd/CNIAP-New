"""
Audit Models - CNIAP Enterprise v0.9.

Standard: OWASP ASVS V7 (Security Logging) + Zero Trust.
"""

# [CRITICAL] Do NOT use '' here.

# We explicitly use typing.Optional, typing.List, typing.Dict to ensure
# compatibility with SQLModel/Pydantic runtime evaluation without future annotations.
# Therefore, we suppress Ruff warnings about "modern" type hinting style.
from datetime import UTC, datetime
from enum import StrEnum
from typing import TYPE_CHECKING, Any

from sqlalchemy import Column, DateTime, ForeignKey, Index, Integer, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlmodel import Field, SQLModel

from app.utils.identifiers import uuid7

if TYPE_CHECKING:
    import uuid


def utcnow() -> datetime:
    """Helper: timezone-aware UTC timestamp."""
    return datetime.now(UTC)


# ==============================================================================
# ENUMS
# ==============================================================================


class RiskLevel(StrEnum):
    """
    [SECURITY] Risk classification for security events.

    [ASVS 7.1.1] Standardized severity levels for audit logging.
    """

    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


# ==============================================================================
# ADMIN LOGIN EVENTS
# ==============================================================================


class AdminLoginEvent(SQLModel, table=True):
    """
    [AUDIT] Mencatat setiap percobaan login admin (sukses/gagal).

    Tujuan:
    - Deteksi brute force.
    - Audit log forensik (IP, Geo, User Agent).
    - Compliance & Reporting.
    """

    __tablename__ = "admin_login_events"

    id: uuid.UUID = Field(
        default_factory=uuid7,
        primary_key=True,
        description="Unique ID audit event.",
    )

    # User Context (Nullable karena login gagal mungkin username-nya tidak exist/salah ketik)
    admin_user_id: int | None = Field(
        default=None,
        index=True,
        description="ID AdminUser jika user ditemukan.",
    )
    username_attempted: str = Field(
        index=True,
        max_length=100,
        description="Username yang dimasukkan saat login.",
    )

    # Timestamp
    occurred_at: datetime = Field(
        default_factory=lambda: datetime.now(UTC),
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
            index=True,
        ),
    )

    # Network Info
    client_ip: str = Field(
        max_length=45,
        description="IP Address dari request (sebelum proxy).",
    )
    is_private_ip: bool = Field(
        default=False,
        description="True jika IP adalah RFC1918 Private.",
    )
    public_ip: str | None = Field(
        default=None,
        max_length=45,
        description="Public IP jika client_ip private (X-Forwarded-For).",
    )

    # Geo Info (Snapshot saat login)
    geo_country_code: str | None = Field(default=None, max_length=5)
    geo_country_name: str | None = Field(default=None, max_length=100)
    geo_region: str | None = Field(default=None, max_length=100)
    geo_city: str | None = Field(default=None, max_length=100)
    geo_asn: str | None = Field(default=None, max_length=100)
    geo_isp: str | None = Field(default=None, max_length=100)

    # Device Info
    user_agent: str | None = Field(
        default=None,
        description="User Agent string browser/client.",
    )

    # Outcome
    success: bool = Field(default=False, description="Login berhasil atau gagal.")
    failure_reason: str | None = Field(
        default=None,
        max_length=255,
        description="Alasan gagal (Generic).",
    )

    # [SECURITY] Risk Assessment
    risk_rating: RiskLevel = Field(
        default=RiskLevel.LOW,
        description="[ZERO-TRUST] Risk Level: low, medium, high, critical.",
    )
    security_warnings: str | None = Field(
        default=None,
        description="Peringatan keamanan (misal: 'MFA Disabled'). Visible to Super Admin.",
    )


# ==============================================================================
# ENHANCED AUTH ATTEMPT TRACKING (ASVS V2.2)
# ==============================================================================


class AuthAttempt(SQLModel, table=True):
    """
    [SECURITY] Login attempt tracking for brute force detection.

    OWASP ASVS V2.2.1: Anti-automation controls
    OWASP ASVS V2.2.2: Rate limiting
    OWASP Top 10 A07:2021 - Identification and Authentication Failures

    Purpose:
    - Detect credential stuffing attacks
    - Rate limiting per user/IP
    - Anomaly detection (velocity, geo)
    - Audit trail for security incidents

    Rate Limiting Rules:
    - Max 5 failed attempts per username in 15 minutes
    - Max 10 failed attempts per IP in 15 minutes
    - Progressive delay (exponential backoff)
    """

    __tablename__ = "auth_attempts"
    __table_args__ = (
        Index("ix_auth_attempt_username_time", "username", "attempted_at"),
        Index("ix_auth_attempt_ip_time", "ip_address", "attempted_at"),
        Index("ix_auth_attempt_success", "success", "attempted_at"),
        Index("ix_auth_attempt_risk_factors", "risk_factors", postgresql_using="gin"),
    )

    id: int | None = Field(default=None, primary_key=True)

    # Identity (nullable for failed attempts with invalid username)
    username: str | None = Field(
        default=None,
        max_length=50,
        index=True,
        description="Username attempted (may not exist)",
    )
    user_id: int | None = Field(
        default=None,
        sa_column=Column(
            Integer,
            ForeignKey("admin_users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        description="Linked user if valid username (SET NULL on user delete)",
    )

    # Request context
    ip_address: str = Field(
        max_length=45,
        nullable=False,
        index=True,
        description="Client IP address",
    )
    user_agent: str | None = Field(
        default=None,
        max_length=512,
        description="Browser User-Agent",
    )

    # Result
    success: bool = Field(
        nullable=False,
        index=True,
        description="True if login succeeded",
    )
    failure_reason: str | None = Field(
        default=None,
        max_length=128,
        description="invalid_credentials, account_locked, mfa_failed, ip_blocked, rate_limited",
    )

    # MFA tracking
    mfa_required: bool = Field(
        default=False,
        description="True if MFA was required for this attempt",
    )
    mfa_success: bool | None = Field(
        default=None,
        description="True if MFA challenge passed, False if failed, NULL if not attempted",
    )

    # Timing
    attempted_at: datetime = Field(
        default_factory=lambda: datetime.now(UTC),
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
            index=True,
        ),
        description="Timestamp of login attempt",
    )

    # [ZERO TRUST] Risk scoring
    risk_score: int = Field(
        default=0,
        ge=0,
        le=100,
        description="Calculated risk based on IP reputation, velocity, geo anomaly",
    )

    # Additional risk factors (JSONB for flexibility)
    risk_factors: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(
            JSONB,
            nullable=False,
            server_default=text("'{}'::jsonb"),
        ),
        description="Detailed risk breakdown: {new_geo: true, velocity_anomaly: true, ...}",
    )

    def __repr__(self) -> str:
        return (
            f"<AuthAttempt(id={self.id}, username={self.username}, "
            f"ip={self.ip_address}, success={self.success})>"
        )


# ==============================================================================
# IP ACCESS CONTROL (ZERO TRUST)
# ==============================================================================


class IPAccessControl(SQLModel, table=True):
    """
    [ZERO TRUST] IP-based access control for admin panel.

    OWASP ASVS V2.8.1: Additional authentication for high-value transactions

    Use Cases:
    - Whitelist campus network for SUPER_ADMIN
    - Blacklist known malicious IPs
    - Geo-restriction (allow only from Indonesia)
    - VPN-only access for specific roles

    Rule Precedence:
    1. Blacklist (always deny)
    2. Whitelist (allow if no blacklist match)
    3. Default allow (if no whitelist configured)
    """

    __tablename__ = "ip_access_controls"
    __table_args__ = (
        Index("ix_ip_access_ip", "ip_address"),
        Index("ix_ip_access_active", "is_active", "rule_type"),
    )

    id: int | None = Field(default=None, primary_key=True)

    # IP or CIDR range
    ip_address: str = Field(
        max_length=45,
        nullable=False,
        index=True,
        description="Single IP or CIDR range (e.g., 203.0.113.0/24, 192.0.2.100)",
    )

    rule_type: str = Field(
        max_length=16,
        nullable=False,
        index=True,
        description="whitelist or blacklist",
    )

    # Optional: Role-specific enforcement
    applies_to_role: str | None = Field(
        default=None,
        max_length=50,
        description="If set, rule only applies to this AdminRole (e.g., SUPER_ADMIN)",
    )

    # Metadata
    description: str | None = Field(
        default=None,
        max_length=255,
        description="Human-readable purpose (e.g., 'Campus network 203.0.113.0/24')",
    )

    # Status
    is_active: bool = Field(
        default=True,
        index=True,
        description="Inactive rules are ignored",
    )

    # Audit
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(UTC),
        sa_column=Column(DateTime(timezone=True), server_default=text("now()")),
    )
    created_by: str | None = Field(
        default=None,
        max_length=64,
        description="Admin username who created this rule",
    )

    def __repr__(self) -> str:
        return (
            f"<IPAccessControl(id={self.id}, type={self.rule_type}, "
            f"ip={self.ip_address}, active={self.is_active})>"
        )


# ==============================================================================
# COMPREHENSIVE AUDIT LOG (ASVS V7)
# ==============================================================================


class AuditLog(SQLModel, table=True):
    """
    [COMPLIANCE] Comprehensive audit trail for all sensitive actions.

    OWASP ASVS V7.1: Security logging
    OWASP ASVS V7.2: Log processing
    OWASP Top 10 A09:2021 - Security Logging and Monitoring Failures

    What to Log:
    - User management (create, update, delete, password reset)
    - Role/permission changes
    - Configuration changes (NAS, VLAN, Subnet)
    - Sensitive data access
    - Failed authorization attempts

    Retention: 12 months minimum (compliance requirement)
    """

    __tablename__ = "audit_logs"
    __table_args__ = (
        Index("ix_audit_user_time", "user_id", "timestamp"),
        Index("ix_audit_action_time", "action", "timestamp"),
        Index("ix_audit_entity", "entity_type", "entity_id"),
        Index("ix_audit_severity", "severity", "timestamp"),
        Index("ix_audit_log_details", "details", postgresql_using="gin"),
    )

    id: int | None = Field(default=None, primary_key=True)

    # Who (NULL for system actions)
    user_id: int | None = Field(
        default=None,
        sa_column=Column(
            Integer,
            ForeignKey("admin_users.id", ondelete="SET NULL"),
            nullable=True,
            index=True,
        ),
        description="AdminUser who performed action (SET NULL on user delete)",
    )
    username: str | None = Field(
        default=None,
        max_length=50,
        description="Username snapshot (in case user deleted),",
    )

    # What
    action: str = Field(
        max_length=64,
        nullable=False,
        index=True,
        description="Action type: user.create, role.assign, nas.delete, config.update",
    )
    entity_type: str | None = Field(
        default=None,
        max_length=64,
        index=True,
        description="Entity affected: AdminUser, Role, Nas, Subnet, Vlan, etc.",
    )
    entity_id: str | None = Field(
        default=None,
        max_length=128,
        description="ID of affected entity (UUID, int, etc.)",
    )

    # Context
    ip_address: str | None = Field(
        default=None,
        max_length=45,
        description="Client IP address",
    )
    user_agent: str | None = Field(default=None, max_length=512)

    # Details (flexible JSONB storage)
    details: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(
            JSONB,
            nullable=False,
            server_default=text("'{}'::jsonb"),
        ),
        description="Action-specific details: changes, parameters, before/after values",
    )

    # Result
    success: bool = Field(
        nullable=False,
        description="True if action completed successfully",
    )
    error_message: str | None = Field(
        default=None,
        max_length=512,
        description="Error details if success=False",
    )

    # Severity (for alerting & filtering)
    severity: str = Field(
        max_length=16,
        default="info",
        index=True,
        description="debug, info, warning, error, critical",
    )

    # Timing
    timestamp: datetime = Field(
        default_factory=lambda: datetime.now(UTC),
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
            index=True,
        ),
        description="When action occurred",
    )

    def __repr__(self) -> str:
        return (
            f"<AuditLog(id={self.id}, action={self.action}, "
            f"user={self.username}, success={self.success})>"
        )
