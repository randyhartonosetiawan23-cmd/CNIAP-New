"""[SECURITY] Audit & Security Log Schemas - CNIAP Enterprise v0.9
[OWASP ASVS V7.1] Security Logging Requirements
[ZERO-TRUST] Comprehensive audit trail for compliance
"""

# [2026-05-17] engineer@sistem.id
# CHANGE  : Imported datetime at runtime instead of hiding it behind TYPE_CHECKING.
# REASON  : Pydantic v2 requires datetime to be available in module globals at runtime for rebuilding model schemas, otherwise it throws PydanticUserError.
# IMPACT  : app/domains/observability/schemas/audit_schema.py
# REF     : none
from datetime import datetime
from enum import StrEnum
from typing import TYPE_CHECKING, Any

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
)

# ==============================================================================
# ENUMS
# ==============================================================================


class AuditSeverity(StrEnum):
    """[AUDIT] Tingkat keparahan log."""

    DEBUG = "debug"
    INFO = "info"
    WARNING = "warning"
    ERROR = "error"
    CRITICAL = "critical"


class IPAccessAction(StrEnum):
    """[ZERO-TRUST] Jenis aksi IP access control."""

    ALLOW = "allow"
    DENY = "deny"


# ==============================================================================
# AUDIT LOG SCHEMAS
# ==============================================================================


class AuditLogRead(BaseModel):
    """[OWASP ASVS V7.1] Representasi log audit untuk API.

    Security Features:
    - PII di-mask sebelum dikembalikan (defense in depth)
    - Details di-sanitasi dari key sensitif
    """

    model_config = ConfigDict(
        from_attributes=True,
        populate_by_name=True,
    )

    id: int
    timestamp: datetime = Field(..., description="Waktu kejadian (UTC).")

    # [AUDIT] Who
    actor_username: str | None = Field(
        default=None,
        validation_alias="username",
        description="Username pelaku aksi.",
    )
    actor_ip: str | None = Field(
        default=None,
        validation_alias="ip_address",
        description="IP Address pelaku.",
    )

    # [AUDIT] What
    action: str = Field(..., description="Kode aksi (mis. USER_CREATE, ROLE_UPDATE).")
    resource_type: str | None = Field(
        default=None,
        validation_alias="entity_type",
        description="Tipe resource (mis. 'user', 'role', 'nas').",
    )
    resource_id: str | None = Field(
        default=None,
        validation_alias="entity_id",
        description="ID resource yang terdampak.",
    )

    # [AUDIT] Context
    severity: AuditSeverity = Field(
        default=AuditSeverity.INFO,
        description="Tingkat keparahan.",
    )
    message: str | None = Field(
        default=None,
        validation_alias="action",
        description="Deskripsi aksi.",
    )
    details: dict[str, Any] = Field(
        default_factory=dict,
        description="Metadata tambahan (sudah di-sanitasi).",
    )

    # [AUDIT] Result
    success: bool = Field(default=True, description="Apakah aksi berhasil.")
    error_message: str | None = Field(
        default=None,
        description="Pesan error jika gagal.",
    )

    @field_validator("details")
    @classmethod
    def sanitize_details(cls, v: dict[str, Any]) -> dict[str, Any]:
        """[DEFENSE IN DEPTH] Remove sensitive keys from details."""
        if not v:
            return {}

        sensitive_keys = {"password", "secret", "token", "key", "auth", "credential"}
        cleaned = {}
        for key, val in v.items():
            if any(s in key.lower() for s in sensitive_keys):
                cleaned[key] = "********"
            else:
                cleaned[key] = val
        return cleaned


class AuditLogListResponse(BaseModel):
    """Response untuk list audit logs dengan pagination."""

    items: list[AuditLogRead] = Field(default_factory=list)
    total: int = Field(default=0)
    page: int = Field(default=1)
    page_size: int = Field(default=50)


# ==============================================================================
# LOGIN EVENT SCHEMAS
# ==============================================================================


class LoginEventRead(BaseModel):
    """[OWASP ASVS V2.2] Representasi event login/logout.

    Digunakan untuk:
    - Login history di security dashboard
    - Deteksi brute force dan anomali
    """

    model_config = ConfigDict(from_attributes=True)

    id: int
    timestamp: datetime

    # [AUDIT] Who
    username: str = Field(..., description="Username yang mencoba login.")
    user_id: int | None = Field(default=None, description="User ID jika login sukses.")

    # [AUDIT] Context
    ip_address: str | None = None
    user_agent: str | None = None
    country_code: str | None = None
    city: str | None = None

    # [SECURITY] Result
    event_type: str = Field(
        ...,
        description="Tipe event (login_success, login_failed, logout, mfa_required).",
    )
    success: bool = Field(default=False)
    failure_reason: str | None = Field(
        default=None,
        description="Alasan gagal (wrong_password, account_locked, mfa_failed).",
    )

    # [ZERO-TRUST] Risk Assessment
    risk_score: int = Field(
        default=0,
        ge=0,
        le=100,
        description="Skor risiko 0-100 (geo mismatch, unusual time, etc).",
    )
    is_suspicious: bool = Field(
        default=False,
        description="Flag jika terdeteksi anomali.",
    )


class LoginEventListResponse(BaseModel):
    """Response untuk list login events."""

    items: list[LoginEventRead] = Field(default_factory=list)
    total: int = Field(default=0)


# ==============================================================================
# IP ACCESS CONTROL SCHEMAS
# ==============================================================================


class IPAccessRuleBase(BaseModel):
    """[ZERO-TRUST] Base schema untuk IP access control.

    Digunakan untuk whitelist/blacklist IP di admin panel.
    """

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    ip_address: str = Field(
        ...,
        description="IP Address atau CIDR (mis. 203.0.113.0/24).",
    )
    action: IPAccessAction = Field(
        default=IPAccessAction.ALLOW,
        description="Aksi: allow (whitelist) atau deny (blacklist).",
    )
    description: str | None = Field(
        default=None,
        max_length=200,
        description="Catatan (mis. 'Kantor Pusat', 'VPN Exit').",
    )
    is_active: bool = Field(default=True)
    expires_at: datetime | None = Field(
        default=None,
        description="Waktu kadaluarsa (NULL = permanen).",
    )


class IPAccessRuleCreate(IPAccessRuleBase):
    """[ZERO-TRUST] Payload pembuatan rule IP access."""


class IPAccessRuleUpdate(BaseModel):
    """[ZERO-TRUST] Partial update rule IP access."""

    model_config = ConfigDict(extra="forbid")

    ip_address: str | None = None
    action: IPAccessAction | None = None
    description: str | None = Field(default=None, max_length=200)
    is_active: bool | None = None
    expires_at: datetime | None = None


class IPAccessRuleRead(IPAccessRuleBase):
    """[ZERO-TRUST] Response rule IP access."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime
    created_by: str | None = None
    hit_count: int = Field(
        default=0,
        description="Jumlah hit rule ini.",
    )
    last_hit_at: datetime | None = Field(
        default=None,
        description="Waktu terakhir rule ini match.",
    )
