# [CRITICAL] Do NOT use '' here.
"""Policy Engine Models - CNIAP Enterprise v0.9.

Standard: Zero Trust Architecture (NIST SP 800-207) + OPA Style.
"""

# Use explicit typing.Optional, typing.List, typing.Dict for compatibility.

from datetime import UTC, datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import (
    BigInteger,
    Column,
    DateTime,
    Index,
    Integer,
    String,
    text,
)
from sqlalchemy import (
    Enum as SaEnum,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlmodel import Field, SQLModel


def utcnow() -> datetime:
    """Helper untuk datetime timezone-aware (UTC)."""
    return datetime.now(UTC)


# ==============================================================================
# ENUMS & CONSTANTS (Strict Vocabulary)
# ==============================================================================


class PolicyScope(StrEnum):
    """Menentukan fase FreeRADIUS di mana policy ini dievaluasi.
    """

    AUTHORIZATION = "authorization"  # Fase 'authorize' (Login awal)
    ACCOUNTING = "accounting"  # Fase 'accounting' (Log traffic, Quota)
    POST_AUTH = "post_auth"  # Fase 'post-auth' (Audit success/reject)
    COA = "coa"  # Change of Authorization (Disconnect)


class PolicyEffect(StrEnum):
    """Keputusan akhir engine (Authorization Decision).
    """

    PERMIT = "permit"  # Izinkan dan lanjutkan
    DENY = "deny"  # Tolak keras (Access-Reject)
    DROP = "drop"  # Silent drop


class LogicOperator(StrEnum):
    """Operator Logika untuk menggabungkan kondisi."""

    AND = "AND"
    OR = "OR"


class ComparisonOp(StrEnum):
    """Operator Perbandingan (Predicate Logic).
    Mendukung Zero Trust dynamic evaluation.
    """

    EQ = "eq"  # Equals
    NEQ = "neq"  # Not Equals
    IN = "in"  # Value ada di dalam list
    NOT_IN = "not_in"  # Value tidak ada di list
    CONTAINS = "contains"  # String mengandung substring
    REGEX = "regex"  # Regular Expression match
    GT = "gt"  # Greater Than
    LT = "lt"  # Less Than
    IP_SUBNET = "ip_subnet"  # CIDR Check (192.168.1.5 in 192.168.1.0/24)
    # [ENHANCEMENT] GeoIP operators
    GEO_COUNTRY = "geo_country"  # Country code match (ID, US, SG)
    GEO_ASN = "geo_asn"  # ASN match
    IS_VPN = "is_vpn"  # VPN/Proxy detection
    # [ENHANCEMENT] Device operators
    DEVICE_TYPE = "device_type"  # Device type match (mobile, desktop, iot)
    DEVICE_VENDOR = "device_vendor"  # Vendor match (Apple, Samsung)


class PolicyMode(StrEnum):
    """Mode operasi policy untuk Shadow Testing."""

    ENFORCE = "enforce"  # Aktif: Evaluasi dan terapkan aksi
    SHADOW = "shadow"  # Shadow: Evaluasi dan LOG saja, tidak terapkan aksi
    DISABLED = "disabled"  # Nonaktif: Skip evaluasi sepenuhnya


class ActionType(StrEnum):
    """Tipe Aksi yang dieksekusi engine."""

    RADIUS_REPLY = "radius_reply"  # Inject atribut Access-Accept
    RADIUS_CHECK = "radius_check"  # Inject atribut check internal
    RADIUS_COA = "radius_coa"  # Kirim paket Disconnect
    RADIUS_COA_DISCONNECT_OLDEST = "radius_coa_disconnect_oldest"  # Disconnect sesi terlama
    LOG_AUDIT = "log_audit"  # Catat ke tabel audit khusus
    EXEC_WEBHOOK = "exec_webhook"  # Panggil API eksternal
    # [ENHANCEMENT] New action types
    BANDWIDTH_LIMIT = "bandwidth_limit"  # Set bandwidth limit via RADIUS attributes
    BANDWIDTH_LIMIT_DYNAMIC = "bandwidth_limit_dynamic"  # Dynamic split limit
    VLAN_CHANGE = "vlan_change"  # Assign VLAN via RADIUS attributes
    NOTIFY_ADMIN = "notify_admin"  # Send notification to admin


# ==============================================================================
# POLICY MODEL (The Zero Trust Brain)
# ==============================================================================


class PolicyRule(SQLModel, table=True):
    """[POLICY ENGINE] Aturan Logika Dinamis (Policy as Code).

    [RUST INTEGRATION]
    - Rust Policy Engine akan memuat (cache) aturan ini di memori untuk evaluasi millisecond-latency.
    - Struktur JSONB `conditions` dan `actions` akan dideserialisasi ke struct Rust (e.g., serde_json).
    - Pastikan validasi schema di Python ketat agar tidak crash di sisi Rust.

    Mendukung konsep Zero Trust: "Never Trust, Always Verify".
    Evaluasi dilakukan real-time setiap request berdasarkan Context.
    """

    __tablename__ = "policy_rules"
    __table_args__ = (
        # [PERFORMANCE] Index gabungan untuk lookup engine super cepat.
        Index(
            "ix_policy_engine_lookup",
            "scope",
            "is_active",
            "is_deleted",
            "priority",
        ),
        # Index nama unik
        Index("ix_policy_rule_name", "name", unique=True),
        # Index slug unik
        Index("ix_policy_rule_slug", "slug", unique=True),
        # [PERFORMANCE] GIN Index untuk pencarian tags
        Index("ix_policy_rule_tags", "tags", postgresql_using="gin"),
        Index("ix_policy_rule_conditions", "conditions", postgresql_using="gin"),
        Index("ix_policy_rule_actions", "actions", postgresql_using="gin"),
    )

    id: int | None = Field(default=None, primary_key=True)

    # --- Identity & Scope ---
    name: str = Field(
        max_length=100,
        nullable=False,
        description="Nama aturan unik (Human Readable ID).",
    )
    slug: str = Field(
        max_length=100,
        nullable=False,
        description="URL-friendly identifier (Immutable).",
        regex=r"^[a-z0-9-_]+$",  # Validasi format slug
    )
    description: str | None = Field(
        default=None,
        max_length=255,
        description="Penjelasan tujuan aturan.",
    )

    scope: PolicyScope = Field(
        default=PolicyScope.AUTHORIZATION,
        sa_column=Column(
            SaEnum(PolicyScope, native_enum=False),
            nullable=False,
            index=True,
        ),
        description="Fase di mana aturan ini berlaku.",
    )

    priority: int = Field(
        default=50,
        index=True,
        description="Urutan eksekusi (1-999). 1 = Tertinggi.",
    )

    effect: PolicyEffect = Field(
        default=PolicyEffect.PERMIT,
        sa_column=Column(SaEnum(PolicyEffect, native_enum=False), nullable=False),
        description="Hasil akhir jika kondisi match (Permit/Deny).",
    )

    # --- LOGIC ENGINE (JSONB) ---
    # Struktur JSON ini divalidasi ketat oleh Pydantic Schema di Service Layer.
    conditions: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(
            JSONB,
            nullable=False,
            server_default=text("'{}'::jsonb"),
        ),
        description="Definisi kondisi logika.",
    )

    actions: list[dict[str, Any]] = Field(
        default_factory=list,
        sa_column=Column(
            JSONB,
            nullable=False,
            server_default=text("'[]'::jsonb"),
        ),
        description="Daftar aksi yang dijalankan jika match.",
    )

    # --- TIME CONSTRAINTS (Temporal Access) ---
    valid_from: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
        description="Aturan efektif mulai tanggal ini.",
    )
    valid_until: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
        description="Aturan kadaluarsa setelah tanggal ini.",
    )

    # --- ENTERPRISE MANAGEMENT ---
    is_active: bool = Field(
        default=True,
        description="Master switch on/off.",
    )

    # [SHADOW MODE] Policy execution mode for safe testing
    mode: PolicyMode = Field(
        default=PolicyMode.ENFORCE,
        sa_column=Column(
            SaEnum(PolicyMode, native_enum=False),
            nullable=False,
            server_default=text("'enforce'"),
        ),
        description="Execution mode: enforce, shadow (log only), or disabled.",
    )

    # [SOFT DELETE] Data Policy tidak boleh hilang total untuk audit.
    is_deleted: bool = Field(
        default=False,
        index=True,
        description="Jika True, dianggap dihapus (Archived).",
    )

    tags: list[str] = Field(
        default_factory=list,
        sa_column=Column(ARRAY(String), nullable=True),
        description="Label organisasi (mis. ['security', 'dosen-vip']).",
    )

    # [OPTIMISTIC LOCKING] Mencegah Race Condition
    version: int = Field(
        default=1,
        sa_column=Column(Integer, nullable=False, server_default=text("1")),
        description="Increment setiap update.",
    )

    # --- TELEMETRY / OBSERVABILITY ---
    hit_count: int = Field(
        default=0,
        sa_column=Column(BigInteger, server_default=text("0")),
        description="Berapa kali aturan ini match.",
    )
    last_hit_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
        description="Waktu terakhir aturan ini match.",
    )

    # --- A/B TESTING (Gradual Rollout) ---
    ab_test_enabled: bool = Field(
        default=False,
        description="Enable A/B testing mode for this rule.",
    )
    ab_test_percentage: int = Field(
        default=100,
        ge=0,
        le=100,
        description="Percentage of users to apply this rule (0-100).",
    )
    ab_test_variant: str = Field(
        default="control",
        max_length=50,
        description="A/B test variant name (control/treatment/variant-a/etc).",
    )
    ab_test_metrics: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(
            JSONB,
            nullable=False,
            server_default=text("'{}'::jsonb"),
        ),
        description="A/B test metrics: success_count, fail_count, avg_latency_ms.",
    )

    # --- AUDIT TRAIL ---
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
        ),
    )
    created_by: str | None = Field(
        default=None,
        max_length=64,
        description="Username pembuat (Immutable Audit).",
    )

    updated_at: datetime | None = Field(
        default=None,
        sa_column=Column(
            DateTime(timezone=True),
            nullable=True,
            onupdate=text("now()"),
        ),
    )
    updated_by: str | None = Field(
        default=None,
        max_length=64,
        description="Username terakhir yang mengubah.",
    )

    # [REMOVED] Redundant __repr__ (defined at end of class)

    # --------------------------------------------------------------------------
    #  SECURITY & VALIDATION METHODS (OWASP ASVS Compliance)
    # --------------------------------------------------------------------------

    def validate_conditions(self) -> tuple[bool, list[str]]:
        """Validate policy conditions against schema.

        Returns:
            (is_valid, errors)

        OWASP ASVS V5.1.3: Input validation on all untrusted data

        """
        try:
            from app.domains.policy.schemas.validation import validate_policy_conditions

            return validate_policy_conditions(self.conditions)
        except ImportError:
            # Fallback if schema not available
            return True, []

    def validate_actions(self) -> tuple[bool, list[str]]:
        """Validate policy actions against schema.

        Returns:
            (is_valid, errors)

        OWASP ASVS V5.1.3: Input validation

        """
        try:
            from app.domains.policy.schemas.validation import validate_policy_actions

            return validate_policy_actions(self.actions)
        except ImportError:
            return True, []

    def calculate_risk_level(self) -> str:
        """Auto-calculate risk level based on policy content.

        Returns:
            Risk level: "low" | "medium" | "high" | "critical"

        Risk Factors:
        - Effect type (DENY/DROP = higher risk)
        - Action types (COA = high risk)
        - Condition breadth (no conditions = affects all users)
        - Scope (AUTHORIZATION = higher risk than ACCOUNTING)

        OWASP ASVS V4.1.2: Risk-based access control

        """
        risk_score = 0

        # 1. Check effect type
        if self.effect == PolicyEffect.DENY:
            risk_score += 10
        elif self.effect == PolicyEffect.DROP:
            risk_score += 15  # Silent drop is more dangerous

        # 2. Check action types
        for action in self.actions:
            action_type = action.get("type", "")

            if action_type == "radius_coa":
                risk_score += 20  # Can disconnect users
            elif action_type == "exec_webhook":
                risk_score += 10  # External calls
            elif action_type == "radius_check":
                risk_score += 5  # Modifies auth logic

        # 3. Check condition breadth
        if not self.conditions or len(self.conditions) == 0:
            risk_score += 15  # No conditions = affects everyone

        # 4. Check scope
        if self.scope == PolicyScope.AUTHORIZATION:
            risk_score += 5  # Auth is critical

        # 5. Classify risk level
        if risk_score >= 35:
            return "critical"
        if risk_score >= 25:
            return "high"
        if risk_score >= 15:
            return "medium"
        return "low"

    def is_currently_valid(self) -> bool:
        """Check if policy is valid based on time constraints.

        Returns:
            True if policy is within valid time range

        OWASP ASVS V4.1.3: Time-based access control

        """
        now = datetime.now(UTC)

        # Check if not yet valid
        if self.valid_from and now < self.valid_from:
            return False

        # Check both conditions
        return not (self.valid_until and now > self.valid_until)

    def is_effective(self) -> bool:
        """Check if policy is currently effective (active + valid + not deleted).

        Returns:
            True if policy should be evaluated

        """
        return self.is_active and not self.is_deleted and self.is_currently_valid()

    def increment_hit_count(self) -> None:
        """Increment hit counter and update last hit timestamp.

        Call this when policy condition matches.

        OWASP ASVS V7.1.1: Audit logging
        """
        self.hit_count += 1
        self.last_hit_at = datetime.now(UTC)

    def to_audit_dict(self) -> dict[str, Any]:
        """Create audit-friendly dictionary representation.

        Returns:
            Dictionary suitable for audit logging

        OWASP ASVS V7.1.1: Comprehensive audit logging

        """
        return {
            "id": self.id,
            "name": self.name,
            "slug": self.slug,
            "scope": self.scope.value if self.scope else None,
            "effect": self.effect.value if self.effect else None,
            "priority": self.priority,
            "is_active": self.is_active,
            "is_deleted": self.is_deleted,
            "risk_level": self.calculate_risk_level(),
            "hit_count": self.hit_count,
            "last_hit_at": self.last_hit_at.isoformat() if self.last_hit_at else None,
            "created_by": self.created_by,
            "updated_by": self.updated_by,
            "tags": self.tags,
        }

    def __repr__(self) -> str:
        """String representation for debugging."""
        status = "ACTIVE" if self.is_effective() else "INACTIVE"
        return (
            f"<PolicyRule(id={self.id}, name='{self.name}', "
            f"effect={self.effect.value}, status={status})>"
        )


class PolicyObjectType(StrEnum):
    DOMAIN = "domain"
    IP = "ip"
    STRING = "string"


class PolicyObject(SQLModel, table=True):
    """[POLICY OBJECT] Reusable lists of values for policy conditions.
    Examples: "Educational Sites" (function: domain list), "Blocked IPs" (type: ip).
    """

    __tablename__ = "policy_objects"

    id: int | None = Field(default=None, primary_key=True)
    name: str = Field(max_length=100, nullable=False, unique=True, index=True)
    type: PolicyObjectType = Field(
        sa_column=Column(SaEnum(PolicyObjectType, native_enum=False), nullable=False),
    )
    items: list[str] = Field(
        default_factory=list,
        sa_column=Column(JSONB, nullable=False, server_default=text("'[]'::jsonb")),
    )
    description: str | None = Field(default=None, max_length=255)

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
