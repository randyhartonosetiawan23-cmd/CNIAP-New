# [DATE: 2026-07-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Resolve Pydantic schema field types at runtime.
# REASON  : Pydantic 2.13 requires schema field types while generating OpenAPI.
# IMPACT  : OpenAPI metadata only; request and response JSON contracts unchanged.
# REF     : none

import re
from datetime import datetime
from typing import Any

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)

from app.domains.automation.models.automation_model import (
    ConfigJobStatus,
    NasVendor,
    TemplateStatus,
)

# ==============================================================================
# CONFIG TEMPLATE SCHEMAS
# ==============================================================================


class ConfigTemplateBase(BaseModel):
    """Schema dasar untuk Template Konfigurasi (Infrastructure as Code).

    Security Note:
    - Input 'content' adalah template Jinja2.
    - Input 'variables_schema' divalidasi strukturnya untuk mencegah error runtime.
    """

    model_config = ConfigDict(
        extra="forbid",  # [SECURITY] Cegah Mass Assignment
        str_strip_whitespace=True,
    )

    name: str = Field(
        ...,
        min_length=3,
        max_length=100,
        description="Nama Template (Human Readable).",
        examples=["Mikrotik Basic Hotspot Setup"],
    )

    slug: str = Field(
        ...,
        min_length=3,
        max_length=100,
        pattern=r"^[a-z0-9-_]+$",
        description="Identifier URL-safe (hanya huruf kecil, angka, dash, underscore).",
        examples=["mikrotik-hotspot-v1"],
    )

    vendor: NasVendor = Field(
        default=NasVendor.GENERIC,
        description="Vendor target untuk syntax highlighting.",
    )

    content: str = Field(
        ...,
        min_length=5,
        description="Jinja2 template content. Beware of SSTI vulnerabilities.",
    )

    variables_schema: dict[str, Any] = Field(
        default_factory=dict,
        description="JSON Schema for input variable validation (must be valid JSON Schema).",
    )

    description: str | None = Field(
        default=None,
        max_length=255,
    )

    tags: list[str] = Field(
        default_factory=list,
        description="Organization labels.",
    )

    # --------------------------------------------------------------------------
    # Validators
    # --------------------------------------------------------------------------

    @field_validator("slug")
    @classmethod
    def validate_slug(cls, v: str) -> str:
        # Field pattern sudah handle regex, method ini handle lowercasing force
        return v.lower()

    @field_validator("tags")
    @classmethod
    def normalize_tags(cls, v: list[str]) -> list[str]:
        """Normalisasi tags: lowercase, alphanumeric + dash only.
        """
        cleaned = []
        for t in v:
            tag = t.strip().lower()
            if not tag:
                continue
            if not re.match(r"^[a-z0-9-_]+$", tag):
                msg = f"Tag '{tag}' mengandung karakter tidak valid."
                raise ValueError(msg)
            cleaned.append(tag)
        return sorted(set(cleaned))

    @model_validator(mode="after")
    def validate_schema_structure(self) -> ConfigTemplateBase:
        """[ENTERPRISE] Validasi Struktural JSON Schema.
        Memastikan 'variables_schema' memiliki struktur dasar yang benar
        agar bisa dirender oleh Frontend Form Generator.
        """
        schema = self.variables_schema

        # Jika schema kosong, anggap valid (template statis)
        if not schema:
            return self

        # 1. Root harus mendefinisikan type object jika memiliki properties
        if "properties" in schema and schema.get("type") != "object":
            msg = "variables_schema tidak valid: Jika ada 'properties', 'type' harus 'object'."
            raise ValueError(msg)

        # 2. Cek mandatory keys untuk JSON Schema valid
        valid_keys = {
            "type",
            "properties",
            "required",
            "$schema",
            "title",
            "description",
            "items",
        }

        # Heuristic simple: Jika dict tidak kosong tapi tidak punya satupun key standar
        if schema and not any(k in schema for k in valid_keys):
            msg = "variables_schema tampaknya bukan JSON Schema yang valid (missing keys: type, properties, etc)."
            raise ValueError(msg)

        return self


class ConfigTemplateCreate(ConfigTemplateBase):
    pass


class ConfigTemplateUpdate(BaseModel):
    """Partial update untuk Template.
    """

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: str | None = Field(default=None, min_length=3, max_length=100)
    slug: str | None = Field(
        default=None,
        min_length=3,
        max_length=100,
        pattern=r"^[a-z0-9-_]+$",
    )
    vendor: NasVendor | None = None
    content: str | None = None
    variables_schema: dict[str, Any] | None = None
    description: str | None = Field(default=None, max_length=255)
    tags: list[str] | None = None

    status: TemplateStatus | None = None

    @field_validator("tags")
    @classmethod
    def normalize_tags(cls, v: list[str] | None) -> list[str] | None:
        if v is None:
            return None
        return ConfigTemplateBase.normalize_tags(v)

    @model_validator(mode="after")
    def validate_consistency(self) -> ConfigTemplateUpdate:
        # Jika user mengupdate content tapi tidak mengupdate schema (atau sebaliknya),
        # idealnya ada warning, tapi di level schema kita hanya pastikan format valid.
        # Logic bisnis ada di Service layer.
        return self


class ConfigTemplatePublic(ConfigTemplateBase):
    """Response schema untuk Template.
    """

    id: int
    version: int
    status: TemplateStatus

    # Audit Trail
    created_at: datetime
    updated_at: datetime | None = None
    created_by: str | None = None
    approved_by: str | None = None

    model_config = ConfigDict(from_attributes=True)


# ==============================================================================
# CONFIG DEPLOYMENT SCHEMAS
# ==============================================================================


class ConfigDeploymentRequest(BaseModel):
    """Payload untuk memicu deployment konfigurasi.
    """

    model_config = ConfigDict(extra="forbid")

    template_id: int = Field(..., description="ID Template yang akan dipakai.")
    target_nas_id: int = Field(..., description="ID NAS target.")

    input_vars: dict[str, Any] = Field(
        default_factory=dict,
        description="Variabel yang akan di-inject ke template (harus sesuai variables_schema).",
    )

    # Opsional: Dry Run untuk cek syntax tanpa push
    dry_run: bool = Field(
        default=False,
        description="Jika True, hanya render template dan validasi koneksi tanpa eksekusi.",
    )

    @field_validator("input_vars")
    @classmethod
    def sanitize_input_vars(cls, v: dict[str, Any]) -> dict[str, Any]:
        """[SECURITY] SSTI Hardening (Defense in Depth).
        Meskipun Jinja2 Sandbox digunakan di backend, kita menolak keys
        yang mencurigakan di level API Gateway/Schema.
        """
        forbidden_patterns = ["__", "class", "mro", "subprocess", "popen"]

        for key in v:
            key_lower = key.lower()
            if any(pat in key_lower for pat in forbidden_patterns):
                msg = f"Variabel input mengandung kata kunci terlarang: {key}"
                raise ValueError(msg)

        return v


class ConfigDeploymentPublic(BaseModel):
    """Response schema untuk history deployment.

    Security Note:
    - `input_vars` dan `execution_log` disini diasumsikan SUDAH DI-REDACT
      oleh model/service layer sebelum dikembalikan ke API.
    """

    id: int
    job_uid: str

    template_id: int | None
    target_nas_id: int

    status: ConfigJobStatus
    worker_id: str | None
    retry_count: int

    # [SECURITY] Values must be sanitized (redacted) in DB
    input_vars: dict[str, Any] = Field(default_factory=dict)

    # [SECURITY] Values must be sanitized (redacted) in DB
    execution_log: str | None = Field(description="Redacted execution log")
    error_message: str | None

    # Snapshots (Audit Change)
    config_snapshot_before: str | None
    config_snapshot_after: str | None
    is_rollback: bool

    # Timing & Actor
    scheduled_at: datetime
    started_at: datetime | None
    finished_at: datetime | None
    executed_by: str

    model_config = ConfigDict(from_attributes=True)


# ==============================================================================
# DEVICE OPS & BATCH SCHEMAS
# ==============================================================================


class BackupBatchRequest(BaseModel):
    """Request to backup multiple devices."""

    group: str | None = Field(None, max_length=64, description="Filter by group")
    vendor: str | None = Field(None, max_length=64, description="Filter by vendor")


class AutomationResponse(BaseModel):
    """Standard automation response."""

    success: bool
    message: str | None = None
    error: str | None = None
    data: dict[str, Any] | None = None
