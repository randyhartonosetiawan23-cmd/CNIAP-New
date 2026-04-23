# [CRITICAL] Do NOT use '' here.
"""
Automation Models - CNIAP Enterprise v0.9.

Standard: Infrastructure as Code (IaC) + Secure Configuration Management.
"""

# Use explicit typing.Optional, typing.List, typing.Dict for compatibility.

import re
from datetime import UTC, datetime
from enum import StrEnum
from typing import TYPE_CHECKING, Any, List, Optional

from sqlalchemy import (
    BigInteger,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Text,
    text,
)
from sqlalchemy import (
    Enum as SaEnum,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import Mapped
from sqlmodel import Field, Relationship, SQLModel

if TYPE_CHECKING:
    from app.domains.radius.models import Nas


def utcnow() -> datetime:
    """Helper for timezone-aware UTC datetime."""
    return datetime.now(UTC)


# ==============================================================================
# SECURITY CONSTANTS
# ==============================================================================

# Keywords that trigger censorship (Case-insensitive)
SENSITIVE_KEYS = {
    "password",
    "secret",
    "key",
    "token",
    "auth",
    "credential",
    "community",  # SNMP Community String
    "private_key",
    "passphrase",
}

# Regex to capture sensitive patterns in raw text (CLI Output / Config Dump).
# Captures keyword followed by space/equals/colon, then non-whitespace value.
# Example match: password 12345, secret=mysecret, community public,
# wpa-passphrase secret
SENSITIVE_PATTERN = re.compile(
    r"(password|secret|key|token|community|auth|passphrase)([\s=:\"']+)([\S]+)",
    re.IGNORECASE,
)


# ==============================================================================
# ENUMS
# ==============================================================================


class ConfigJobStatus(StrEnum):
    """Automation Job Execution Status."""

    PENDING = "pending"
    VALIDATING = "validating"
    RUNNING = "running"
    SUCCESS = "success"
    FAILED = "failed"
    PARTIAL = "partial"
    ROLLED_BACK = "rolled_back"
    CANCELLED = "cancelled"


class TemplateStatus(StrEnum):
    """Template Lifecycle (ITIL Change Management)."""

    DRAFT = "draft"
    PENDING_REVIEW = "review"
    APPROVED = "approved"
    DEPRECATED = "deprecated"


class NasVendor(StrEnum):
    """Specific vendor for parsing & syntax highlighting."""

    # Router/Switch Vendors
    MIKROTIK = "mikrotik"
    CISCO_IOS = "cisco_ios"
    CISCO_NXOS = "cisco_nxos"
    CISCO_XE = "cisco_xe"
    RUIJIE = "ruijie"
    JUNIPER = "juniper"
    ARUBA = "aruba"
    HUAWEI = "huawei"
    NETGEAR = "netgear"

    # Ubiquiti/UniFi
    UBIQUITI = "ubiquiti"  # UniFi Switch/AP
    UBIQUITI_UDM = "ubiquiti_udm"  # Dream Machine (root SSH)

    # Fallback
    GENERIC = "generic"


# ==============================================================================
# CONFIGURATION TEMPLATES
# ==============================================================================


class ConfigTemplate(SQLModel, table=True):
    """
    [CMDB] Configuration Template (Jinja2).

    Security Consideration (SSTI):
    - This template will be rendered using Jinja2.
    - Service layer MUST use `SandboxedEnvironment` to render this template.
    - `variables_schema` is used to validate input before render process starts.
    """

    __tablename__ = "config_templates"
    __table_args__ = (
        Index("ix_config_templates_vendor", "vendor"),
        Index(
            "ix_config_templates_variables_schema",
            "variables_schema",
            postgresql_using="gin",
        ),
    )

    id: int | None = Field(default=None, primary_key=True)

    name: str = Field(
        unique=True,
        index=True,
        max_length=100,
        description="Unique Template Name.",
    )
    slug: str = Field(
        unique=True,
        index=True,
        max_length=100,
        description="URL-friendly identifier.",
    )

    vendor: NasVendor = Field(
        default=NasVendor.GENERIC,
        sa_column=Column(SaEnum(NasVendor, native_enum=False), nullable=False),
    )

    content: str = Field(
        sa_column=Column(Text, nullable=False),
        description="Jinja2 Template. Example: 'interface vlan {{ vlan_id }}'",
    )

    # [SECURITY] JSON Schema Validation
    variables_schema: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(
            JSONB,
            nullable=False,
            server_default=text("'{}'::jsonb"),
        ),
        description=(
            "Strict JSON Schema. Must be defined to validate input variables "
            "before execution, preventing malicious payloads entering Jinja2."
        ),
    )

    version: int = Field(
        default=1,
        description="Template Version (Business Version). Increments on approval.",
    )
    status: TemplateStatus = Field(
        default=TemplateStatus.DRAFT,
        sa_column=Column(
            SaEnum(TemplateStatus, native_enum=False),
            nullable=False,
            index=True,
        ),
        description="Only APPROVED status can be executed in Production.",
    )

    description: str | None = Field(default=None, max_length=255)

    tags: list[str] = Field(
        default_factory=list,
        sa_column=Column(ARRAY(Text), nullable=True),
        description="Labels (e.g., ['switch-core', 'security-patch']).",
    )

    is_deleted: bool = Field(default=False, index=True)
    lock_version: int = Field(
        default=1,
        sa_column=Column(Integer, nullable=False, server_default=text("1")),
        description=(
            "Optimistic locking version to prevent race conditions during edit."
        ),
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
    approved_by: str | None = Field(default=None, max_length=64)

    # Relationships - use string forward reference for classes defined below
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    deployments: Mapped[List["ConfigDeployment"]] = Relationship(back_populates="template")
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    versions: Mapped[List["ConfigTemplateVersion"]] = Relationship(back_populates="template")

    def __repr__(self) -> str:
        return (
            f"<ConfigTemplate(name='{self.name}', vendor={self.vendor}, "
            f"status={self.status}, v={self.version})>"
        )


class ConfigTemplateVersion(SQLModel, table=True):
    """
    [CMDB] Template Version History.
    Every time ConfigTemplate is updated (Approved), a snapshot of
    the old version is stored here.
    """

    __tablename__ = "config_template_versions"
    __table_args__ = (
        Index("ix_config_template_versions_template", "template_id"),
        Index(
            "ix_config_template_versions_version",
            "template_id",
            "version",
            unique=True,
        ),
        Index(
            "ix_config_template_versions_schema",
            "variables_schema",
            postgresql_using="gin",
        ),
    )

    id: int | None = Field(default=None, primary_key=True)

    template_id: int = Field(foreign_key="config_templates.id", nullable=False)

    version: int = Field(nullable=False, description="Snapshot version number.")

    content: str = Field(
        sa_column=Column(Text, nullable=False),
        description="Snapshot content.",
    )

    variables_schema: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(
            JSONB,
            nullable=False,
            server_default=text("'{}'::jsonb"),
        ),
    )

    change_message: str | None = Field(
        default=None,
        max_length=255,
        description="Reason for change.",
    )

    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
        ),
    )
    created_by: str | None = Field(default=None, max_length=64)

    # Relationship - ConfigTemplate is already defined above
    template: ConfigTemplate = Relationship(back_populates="versions")


# ==============================================================================
# DEPLOYMENT JOBS (Audit & History)
# ==============================================================================


class ConfigDeployment(SQLModel, table=True):
    """
    [AUDIT] Configuration Execution Record (Push Config).
    Equipped with automatic Redaction to prevent password leakage in logs.
    """

    __tablename__ = "config_deployments"
    __table_args__ = (
        Index("ix_config_deploy_job_uid", "job_uid", unique=True),
        Index("ix_config_deploy_status_time", "status", "started_at"),
        Index("ix_config_deploy_target", "target_nas_id"),
        Index("ix_config_deploy_input_vars", "input_vars", postgresql_using="gin"),
    )

    id: int | None = Field(
        default=None,
        sa_column=Column(BigInteger, autoincrement=True, primary_key=True),
    )

    job_uid: str = Field(max_length=36, nullable=False)

    template_id: int | None = Field(
        default=None,
        sa_column=Column(
            Integer,
            ForeignKey("config_templates.id", ondelete="SET NULL"),
        ),
    )
    # Relationship - ConfigTemplate is already defined above
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    template: Mapped[Optional["ConfigTemplate"]] = Relationship(back_populates="deployments")

    target_nas_id: int = Field(foreign_key="nas.id", nullable=False)
    # Nas is imported globally at module top
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    target_nas: Mapped[Optional["Nas"]] = Relationship()

    # Input Variables (Sanitized)
    input_vars: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(
            JSONB,
            nullable=False,
            server_default=text("'{}'::jsonb"),
        ),
        description="Input variables snapshot (Sensitive values masked).",
    )

    status: ConfigJobStatus = Field(
        default=ConfigJobStatus.PENDING,
        sa_column=Column(SaEnum(ConfigJobStatus, native_enum=False), nullable=False),
    )

    worker_id: str | None = Field(default=None, max_length=64)
    retry_count: int = Field(default=0)

    # Logs (Sanitized - execution output)
    execution_log: str | None = Field(
        default=None,
        sa_column=Column(Text),
        description="Raw SSH/Netconf output (Secrets masked).",
    )
    error_message: str | None = Field(default=None, max_length=1024)

    is_rollback: bool = Field(default=False)

    def __repr__(self) -> str:
        return (
            f"<ConfigDeployment(uid='{self.job_uid}', "
            f"target={self.target_nas_id}, status={self.status})>"
        )

    rollback_job_id: int | None = Field(
        default=None,
        sa_column=Column(BigInteger, ForeignKey("config_deployments.id")),
    )

    config_snapshot_before: str | None = Field(
        default=None,
        sa_column=Column(Text),
        description="Running-config before push.",
    )
    config_snapshot_after: str | None = Field(
        default=None,
        sa_column=Column(Text),
        description="Running-config after push.",
    )

    scheduled_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
        ),
    )
    started_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
    )
    finished_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
    )

    executed_by: str = Field(
        max_length=64,
        description="Initiator Username (Immutable Audit).",
    )

    # --------------------------------------------------------------------------
    #  SECURITY HELPERS (Data Sanitization)
    # --------------------------------------------------------------------------

    def sanitize_secrets(self) -> None:
        """
        [SECURITY] Cleans sensitive data from variables and logs before saving.
        This method MUST be called by Service Layer or Worker before commit to DB.

        Prevents leakage of WiFi credentials, user passwords, or SNMP Community strings
        in log tables.
        """
        # 1. Sanitize JSON Input (Recursive)
        if self.input_vars:
            self.input_vars = self._redact_data(data=self.input_vars)

        # 2. Sanitize Raw Text Log (Regex Replacement)
        if self.execution_log:
            # Replace value with '********' but keep key/prefix
            self.execution_log = SENSITIVE_PATTERN.sub(
                r"\1\2********",
                self.execution_log,
            )

    @staticmethod
    def _redact_data(
        *,
        data: dict[str, Any] | list | str | float | bool | None,
    ) -> dict[str, Any] | list | str | int | float | bool | None:
        """
        Recursive helper for masking JSON data structure (Dict/List).
        """
        if isinstance(data, dict):
            return {
                k: (
                    "********"
                    if any(s in k.lower() for s in SENSITIVE_KEYS)
                    else ConfigDeployment._redact_data(data=v)
                )
                for k, v in data.items()
            }
        if isinstance(data, list):
            return [ConfigDeployment._redact_data(data=item) for item in data]
        return data


# ==============================================================================
# CONFIG BACKUP
# ==============================================================================


class ConfigBackup(SQLModel, table=True):
    """
    [CMDB] Configuration Backup (Running Config).
    Result of pull from device via SSH/Napalm.
    """

    __tablename__ = "config_backups"
    __table_args__ = (Index("ix_config_backups_nas_time", "nas_id", "created_at"),)

    id: int | None = Field(default=None, primary_key=True)

    nas_id: int = Field(foreign_key="nas.id", nullable=False)
    # Nas is imported globally at module top
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    nas: Mapped[Optional["Nas"]] = Relationship()

    # Content (Full Text)
    content: str = Field(
        sa_column=Column(Text, nullable=False),
        description="Full running-config content.",
    )

    # Metadata
    platform: str | None = Field(
        default=None,
        max_length=50,
        description="Platform driver (e.g. ios, ros).",
    )
    version: str | None = Field(
        default=None,
        max_length=100,
        description="OS Version detected.",
    )

    # Status
    is_latest: bool = Field(
        default=False,
        description="Flag to mark latest successful backup.",
    )

    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
        ),
    )
    created_by: str | None = Field(default="system", max_length=64)
