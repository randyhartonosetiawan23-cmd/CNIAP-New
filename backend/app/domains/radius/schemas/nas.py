# [DATE: 2026-09-21] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Validate and normalize management MAC values and condition SNMPv3 credentials on active polling.
# REASON  : NAS PATCH discarded management_mac while disabled SNMPv3 configurations were rejected unnecessarily.
# IMPACT  : NAS create/update API contract and Rust SNMP configuration boundary.
# REF     : NAS-FORM-CONTRACT-2026-09-21

import re
from datetime import datetime
from typing import TYPE_CHECKING, Any, ClassVar, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    SecretStr,
    field_validator,
    model_validator,
)
from structlog import get_logger

from app.domains.radius.models import NasType, SnmpVersion
from app.domains.radius.models.radius_models import MAC_REGEX

logger = get_logger("schema.nas")

if TYPE_CHECKING:
    pass


def _normalize_management_mac(value: Any) -> str | None:
    """Normalize an optional management MAC to canonical colon notation."""
    if value is None:
        return None
    if not isinstance(value, str):
        raise TypeError("management_mac must be a valid MAC address.")

    normalized = value.strip().upper()
    if not normalized:
        return None
    if not MAC_REGEX.fullmatch(normalized):
        raise ValueError(
            "management_mac must be a valid MAC address (e.g. AA:BB:CC:DD:EE:FF).",
        )
    return normalized.replace("-", ":")


# ============================================================================
# Base Schema (Shared) - dipakai untuk Create/Read
# ============================================================================


class NasBase(BaseModel):
    """Data dasar NAS yang boleh keluar/masuk lewat API.

    Catatan:
    - Shared secret TIDAK disimpan di sini (khusus di NasCreate / internal).
    - `nasname` divalidasi ketat untuk mencegah injeksi.
    """

    # Nilai rack_face yang dianggap valid (boleh ditambah kalau nanti perlu)
    ALLOWED_RACK_FACES: ClassVar[set[str]] = {"front", "rear"}

    @staticmethod
    def _validate_shared_secret(v: SecretStr | None) -> SecretStr | None:
        """[SECURITY] Shared logic for RADIUS secret policy.
        - Minimum 8 characters.
        - Must contain at least one letter and one digit.
        """
        if v is None:
            return None

        # Handle both SecretStr and plain string values
        if isinstance(v, str):
            val = v
        elif hasattr(v, "get_secret_value"):
            val = v.get_secret_value()
        else:
            val = str(v)

        if not val:
            return v
        if len(val) < 8:
            raise ValueError("Shared secret must be at least 8 characters long.")
        if len(val) > 64:
            raise ValueError("Shared secret is too long (max 64).")
        if not any(c.isalpha() for c in val) or not any(c.isdigit() for c in val):
            raise ValueError(
                "Shared secret must contain at least one letter and one digit.",
            )
        return v

    model_config = ConfigDict(
        extra="ignore",  # Discard extra fields (id, has_secret, etc.) to prevent validation errors
        str_strip_whitespace=True,  # Auto-strip spaces
    )

    nasname: str = Field(
        ...,
        min_length=1,
        max_length=128,
        description="IP Address atau Hostname NAS (mis. '203.0.113.1', 'core-gateway').",
    )
    shortname: str | None = Field(
        default=None,
        max_length=32,
        description="Alias pendek (mis. 'CORE-GW', 'AP-LAB-01').",
    )
    type_: NasType = Field(
        default=NasType.MIKROTIK,
        description="Vendor / jenis perangkat NAS (bisa pilih dari daftar atau input kustom).",
        alias="type",
        serialization_alias="type",
    )

    ports: int | None = Field(
        default=None,
        ge=1,
        le=65535,
        description="Jumlah port (opsional, jarang dipakai di FreeRADIUS modern).",
    )
    server: str | None = Field(
        default=None,
        max_length=64,
        description="Nama server virtual RADIUS (opsional, biasanya kosong).",
    )
    # [2026-05-19] engineer@sistem.id
    # CHANGE  : Increased max_length from 50 to 255 for community field
    # REASON  : Old encrypted values (enc:gAAAAA...) exceed 50 chars, causing Pydantic ValidationError
    #           after EncryptedString migration to Cleartext. DB column is VARCHAR(255).
    # IMPACT  : NasBase, NasRead, NasUpdate schema validation
    # REF     : none
    community: str | None = Field(
        default=None,
        max_length=255,
        description="SNMP community (jangan isi kalau pakai SNMPv3).",
    )
    snmp_security_name: str | None = Field(
        default=None,
        max_length=64,
        description="SNMPv3 User Name.",
    )
    snmp_auth_protocol: str | None = Field(
        default=None,
        max_length=20,
        description="MD5, SHA1, SHA256, dll.",
    )
    snmp_auth_password: str | SecretStr | None = Field(
        default=None,
        description="SNMPv3 Authentication Password.",
    )
    snmp_priv_protocol: str | None = Field(
        default=None,
        max_length=20,
        description="DES, AES, dll.",
    )
    snmp_priv_password: str | SecretStr | None = Field(
        default=None,
        description="SNMPv3 Privacy/Encryption Password.",
    )

    snmp_version: SnmpVersion = Field(
        default=SnmpVersion.V2C,
        description="Versi SNMP untuk polling.",
    )
    snmp_port: int = Field(
        default=161,
        ge=1,
        le=65535,
    )
    zabbix_host_id: str | None = Field(
        default=None,
        description="ID Host di Zabbix Server.",
    )
    zabbix_status: str | None = Field(
        default=None,
        description="Status Host di Zabbix Server (1=Up, 2=Down).",
    )
    is_monitored: bool = Field(
        default=True,
        description="Flag monitoring aktif.",
    )
    is_enabled: bool = Field(
        default=True,
        description="Flag status NAS aktif untuk otentikasi RADIUS.",
    )

    description: str | None = Field(
        default=None,
        max_length=200,
        description="Deskripsi free-text fungsi NAS ini.",
    )
    comment: str | None = Field(
        default=None,
        max_length=200,
        description="Catatan admin (PIC, kontak, catatan perubahan, dll.).",
    )

    tags: list[str] = Field(
        default_factory=list,
        description="Label singkat untuk filter/segmentasi (mis. ['core', 'lab']).",
    )
    extra_data: dict[str, Any] = Field(
        default_factory=dict,
        description="Metadata tambahan: versi OS, lokasi detail, SNMP profile ID, dll.",
    )
    aliases: list[str] = Field(
        default_factory=list,
        description="IP Address atau Hostname alternatif untuk NAS ini.",
    )

    # [OPERATIONAL IDENTITY]
    vendor: str | None = Field(default=None, max_length=64)
    model: str | None = Field(default=None, max_length=64)
    firmware_version: str | None = Field(default=None, max_length=32)
    management_mac: str | None = Field(default=None, max_length=17)
    serial_number: str | None = Field(default=None, max_length=64)
    interface_info: dict[str, Any] = Field(default_factory=dict)

    # [DATE: 2026-07-27] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE  : Expose nullable per-NAS guest RadiusProfile assignment in NAS write/read contracts.
    # REASON  : Guest policy resolution requires the API contract to match the additive NAS column.
    # IMPACT  : NAS create, read, and partial-update payloads.
    # REF     : GUEST-POLICY-PER-NAS-2026-07-27
    guest_radius_profile_id: int | None = Field(
        default=None,
        description="Guest RadiusProfile FK (per-NAS mode). NULL = use global default.",
    )

    # -------------------------------------------------------------------------
    # [HARDENING] Failsafe Validators for DB Interoperability
    # -------------------------------------------------------------------------

    @field_validator("type_", mode="before")
    @classmethod
    def validate_type_case(cls, v: Any) -> Any:
        """Handle uppercase vendor names from legacy DB (e.g. 'MIKROTIK' -> 'mikrotik')."""
        if isinstance(v, str):
            val = v.strip().lower()
            # Verify if it exists in Enum values
            if val in {e.value for e in NasType}:
                return val
        return v

    @field_validator("snmp_version", mode="before")
    @classmethod
    def validate_snmp_case(cls, v: Any) -> Any:
        """Handle case-insensitive SNMP version strings."""
        if isinstance(v, str):
            val = v.strip().lower()
            if val in {e.value for e in SnmpVersion}:
                return val
        return v

    @field_validator("tags", mode="before")
    @classmethod
    def validate_tags_robust(cls, v: Any) -> list[str]:
        """Convert NULL or non-list values to empty list for UI safety."""
        if not v or not isinstance(v, (list, tuple)):
            return []
        return list(v)

    @field_validator("extra_data", mode="before")
    @classmethod
    def validate_extra_data_robust(cls, v: Any) -> dict[str, Any]:
        """Convert NULL or non-dict values to empty dict for UI safety."""
        if not v or not isinstance(v, dict):
            return {}
        return v

    site_id: int | None = Field(
        default=None,
        description="FK ke tabel sites (letak gedung NAS).",
    )
    rack_id: int | None = Field(
        default=None,
        description="FK ke tabel racks (jika NAS ada di rak tertentu).",
    )
    # [LOCATION] Direct Mapping
    room_id: int | None = Field(
        default=None,
        description="FK ke tabel rooms (untuk AP Ceiling/Wall yang tidak di Rack).",
    )
    rack_position: int | None = Field(
        default=None,
        ge=1,
        le=48,
        description="Posisi U di dalam rack (opsional).",
    )
    rack_face: str | None = Field(
        default="front",
        min_length=1,
        max_length=10,
        description="Posisi pemasangan di rak (mis. 'front', 'rear').",
    )

    # -----------------------------
    # Validators ringan / hardening
    # -----------------------------

    @field_validator("nasname")
    @classmethod
    def validate_nasname(cls, v: str) -> str:
        """[HARDENING] Strict validation for IP Address or Hostname.
        - Whitelist: a-z, 0-9, ., -
        - Max length 128 (RFC compliant)
        - No leading/trailing dots
        """
        val = v.strip()
        if not val:
            raise ValueError("nasname cannot be empty")

        # RFC 1123 / RFC 1035 compatible regex for hostname/IP
        if not re.match(
            r"^[a-zA-Z0-9][a-zA-Z0-9.-]*[a-zA-Z0-9]$|^[a-zA-Z0-9]$|^[0-9.]+$",
            val,
        ):
            msg = "nasname must be a valid IP address or hostname (alphanumeric, dots, dashes)."
            raise ValueError(msg)

        if ".." in val:
            raise ValueError("nasname cannot contain consecutive dots.")

        return val

    @field_validator("shortname")
    @classmethod
    def validate_shortname(cls, v: str | None) -> str | None:
        """[SECURITY] Anti-XSS and Anti-Injection for shortname."""
        if v is None:
            return None
        val = v.strip()
        if not val:
            return None

        if not re.match(r"^[a-zA-Z0-9 _.-]+$", val):
            msg = "shortname contains invalid characters. Use alphanumeric, spaces, dots, underscores, or dashes."
            raise ValueError(msg)
        return val

    @field_validator("management_mac")
    @classmethod
    def validate_management_mac(cls, v: str | None) -> str | None:
        return _normalize_management_mac(v)

    @field_validator("tags")
    @classmethod
    def normalize_tags(cls, v: list[str]) -> list[str]:
        """Normalize tags for consistent indexing and UI filtering."""
        cleaned: set[str] = set()
        for tag in v:
            if not isinstance(tag, str):
                continue
            tag_clean = (
                tag.strip().lower()
            )  # Enforce lowercase for tags for consistency
            if not tag_clean:
                continue
            if len(tag_clean) > 32:
                raise ValueError(f"Tag '{tag_clean}' exceeds max length (32).")
            if not re.match(r"^[a-z0-9_-]+$", tag_clean):
                raise ValueError(f"Tag '{tag_clean}' contains invalid characters.")
            cleaned.add(tag_clean)

        return sorted(cleaned)

    @field_validator("aliases", mode="before")
    @classmethod
    def validate_aliases_before(cls, v: Any) -> list[str]:
        """Convert NULL/None from database to empty list."""
        if v is None or not v:
            return []
        if not isinstance(v, (list, tuple)):
            return []
        return list(v)

    @field_validator("aliases")
    @classmethod
    def validate_aliases(cls, v: list[str]) -> list[str]:
        """[HARDENING] Validate each alias follows nasname rules."""
        cleaned: set[str] = set()
        for alias in v:
            if not isinstance(alias, str):
                continue
            val = alias.strip()
            if not val:
                continue
            # Reuse nasname validation logic
            cls.validate_nasname(val)
            cleaned.add(val)
        return sorted(cleaned)

    @field_validator("rack_face", mode="before")
    @classmethod
    def normalize_rack_face(cls, v: Any) -> str | None:
        """Strict normalization for Rack Face location."""
        if v is None:
            return "front"
        if not isinstance(v, str):
            return "front"
        face = v.strip().lower()
        if face not in cls.ALLOWED_RACK_FACES:
            return "front"  # Failsafe default
        return face


# ============================================================================
# Create - Input for adding new NAS
# ============================================================================


class NasCreate(NasBase):
    """Payload for creating a new NAS.

    Secure SDLC Notes:
    - Shared secret only appears here (create/rotate request),
      NOT returned in full in responses.
    """

    # [SECURITY] SecretStr prevents raw value from being printed in logs/traceback
    # Optional: If empty, will be auto-generated by service.
    secret: SecretStr | None = Field(
        default=None,
        description="RADIUS Shared Secret. Leave empty for auto-generate (recommended).",
    )

    @field_validator("secret", mode="before")
    @classmethod
    def coerce_secret_before(cls, v: Any) -> SecretStr | None:
        """Convert string values to SecretStr before validation."""
        if v is None:
            return None
        if isinstance(v, str):
            return SecretStr(v)
        return v

    @field_validator("secret")
    @classmethod
    def validate_secret(cls, v: SecretStr | None) -> SecretStr | None:
        return NasBase._validate_shared_secret(v)

    @model_validator(mode="after")
    def validate_snmpv3_fields(self) -> NasCreate:
        """Require SNMPv3 credentials only while the poller is enabled."""
        if self.is_monitored and self.snmp_version == SnmpVersion.V3:
            if not self.snmp_security_name:
                raise ValueError("snmp_security_name is required for SNMPv3")
            if not self.snmp_auth_password:
                raise ValueError("snmp_auth_password is required for SNMPv3")
            if not self.snmp_priv_password:
                raise ValueError("snmp_priv_password is required for SNMPv3")
        return self


# ============================================================================
# Update - input saat mengubah NAS
# ============================================================================


class NasUpdate(BaseModel):
    """Partial update (PATCH) untuk NAS.

    Semua field optional; hanya yang dikirim yang diubah.
    """

    model_config = ConfigDict(
        extra="ignore",
        str_strip_whitespace=True,
    )

    nasname: str | None = Field(
        default=None,
        min_length=1,
        max_length=128,
        description="IP Address atau Hostname NAS.",
    )
    shortname: str | None = Field(
        default=None,
        max_length=32,
        description="Alias pendek NAS.",
    )
    type_: NasType | None = Field(default=None, alias="type")

    # [SECURITY] SecretStr untuk update
    secret: SecretStr | None = Field(
        default=None,
        description="Shared Secret baru (opsional, untuk rotate).",
    )

    ports: int | None = Field(default=None, ge=1, le=65535)
    server: str | None = Field(default=None, max_length=64)
    # ============================================================
    # 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
    # ============================================================
    # [DATE: 2026-07-20] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE      : Exclude the read-mask sentinel from normalized NAS PATCH payloads.
    # REASON      : API consumers can round-trip NasRead into NasUpdate and overwrite the real community.
    # RISK        : An unfiltered sentinel would break SNMP v1/v2c polling after an otherwise unrelated edit.
    # MITIGATION  : Pydantic omits only the exact mask; explicit real replacements and null remain supported.
    # TESTING     : NasUpdate regression test plus NAS domain test suite.
    # APPROVAL    : Pending security review.
    # REF         : NAS-SECURITY-COMMUNITY-MASK-2026-07-20
    # ============================================================
    community: str | None = Field(
        default=None,
        max_length=255,
        exclude_if=lambda value: value == "********",
    )

    snmp_version: SnmpVersion | None = None
    snmp_port: int | None = Field(default=None, ge=1, le=65535)
    snmp_security_name: str | None = Field(default=None, max_length=64)
    snmp_auth_protocol: str | None = Field(default=None, max_length=20)
    snmp_auth_password: str | SecretStr | None = None
    snmp_priv_protocol: str | None = Field(default=None, max_length=20)
    snmp_priv_password: str | SecretStr | None = None

    zabbix_host_id: str | None = None
    zabbix_status: str | None = None
    is_monitored: bool | None = None
    is_enabled: bool | None = None

    description: str | None = Field(default=None, max_length=200)
    comment: str | None = Field(default=None, max_length=200)

    tags: list[str] | None = None
    extra_data: dict[str, Any] | None = None
    aliases: list[str] | None = None
    interface_info: dict[str, Any] | None = None
    management_mac: str | None = Field(default=None, max_length=17)

    site_id: int | None = None
    rack_id: int | None = None
    room_id: int | None = None
    rack_position: int | None = Field(default=None, ge=1, le=48)
    rack_face: str | None = Field(default=None, min_length=1, max_length=10)

    # [GUEST POLICY] Per-NAS guest profile assignment
    guest_radius_profile_id: int | None = Field(
        default=None,
        description="Guest RadiusProfile FK (per-NAS mode). NULL = use global default.",
    )

    @field_validator(
        "secret",
        "snmp_auth_password",
        "snmp_priv_password",
        mode="before",
    )
    @classmethod
    def coerce_secret_before(cls, v: Any) -> SecretStr | None:
        """Convert string values to SecretStr before validation."""
        if v is None:
            return None
        if isinstance(v, str):
            # [2026-05-16] Antigravity
            # CHANGE  : Intercept and ignore 8-asterisk frontend mask
            # REASON  : The UI sends "********" if the secret is unchanged,
            #           which fails the (1 letter + 1 digit) Pydantic validation.
            if v == "" or v == "********":
                return None
            return SecretStr(v)
        return v

    @field_validator("secret")
    @classmethod
    def validate_secret(cls, v: SecretStr | None) -> SecretStr | None:
        return NasBase._validate_shared_secret(v)

    @field_validator("nasname")
    @classmethod
    def validate_nasname(cls, v: str | None) -> str | None:
        if v is None:
            return None
        # NasBase.validate_nasname handles strip and regex
        return NasBase.validate_nasname(v)

    @field_validator("shortname")
    @classmethod
    def validate_shortname(cls, v: str | None) -> str | None:
        return NasBase.validate_shortname(v)

    @field_validator("management_mac")
    @classmethod
    def validate_management_mac(cls, v: str | None) -> str | None:
        return _normalize_management_mac(v)

    @field_validator("type_", mode="before")
    @classmethod
    def validate_type_case(cls, v: Any) -> Any:
        return NasBase.validate_type_case(v)

    @field_validator("tags", mode="before")
    @classmethod
    def validate_tags_robust(cls, v: Any) -> list[str] | None:
        if v is None:
            return None
        return NasBase.validate_tags_robust(v)

    @field_validator("tags")
    @classmethod
    def normalize_tags(cls, v: list[str] | None) -> list[str] | None:
        return NasBase.normalize_tags(v) if v is not None else None

    @field_validator("rack_face")
    @classmethod
    def normalize_rack_face(cls, v: str | None) -> str | None:
        return NasBase.normalize_rack_face(v)


# ============================================================================
# Read - data yang dikembalikan ke client
# ============================================================================


# [2026-05-21] Codex
# CHANGE  : Add normalized NAS telemetry channel and flow summary contracts.
# REASON  : NAS list/detail must consume one backend-owned shape for Rust SNMP,
#           flow, DNS, and RADIUS state instead of ad hoc optional fields.
# IMPACT  : NAS API schema and frontend telemetry contracts.
# REF     : NAS-RUST-TELEMETRY-CONTRACT
TelemetryChannelState = Literal["healthy", "degraded", "stale", "inactive", "unknown"]


class NasTelemetryChannel(BaseModel):
    """Normalized health view for one NAS telemetry source."""

    state: TelemetryChannelState = "unknown"
    last_seen: datetime | None = None
    reason: str | None = None
    source: str


class NasTelemetryChannels(BaseModel):
    """Protocol-level telemetry view consumed by NAS inventory and detail UIs."""

    snmp: NasTelemetryChannel = Field(
        default_factory=lambda: NasTelemetryChannel(
            source="rust_snmp",
            reason="no_snmp_sample",
        ),
    )
    icmp: NasTelemetryChannel = Field(
        default_factory=lambda: NasTelemetryChannel(
            source="rust_icmp",
            reason="no_icmp_sample",
        ),
    )
    flow: NasTelemetryChannel = Field(
        default_factory=lambda: NasTelemetryChannel(
            source="rust_flow_aggregate",
            reason="no_flow_sample",
        ),
    )
    dns: NasTelemetryChannel = Field(
        default_factory=lambda: NasTelemetryChannel(
            source="rust_dns_syslog",
            reason="no_dns_sample",
        ),
    )
    radius: NasTelemetryChannel = Field(
        default_factory=lambda: NasTelemetryChannel(
            source="freeradius",
            reason="no_radius_sample",
        ),
    )


class NasFlowPeer(BaseModel):
    """Flow aggregate entry for a NAS-side peer drilldown."""

    ip: str
    bytes: int = 0
    packets: int = 0
    flows: int = 0


class NasFlowSummary(BaseModel):
    """Aggregated flow read model for the NAS analytics drilldown."""

    nas_id: int
    exporter: str
    window_hours: int
    state: TelemetryChannelState = "unknown"
    latest_seen: datetime | None = None
    bytes: int = 0
    packets: int = 0
    flows: int = 0
    top_sources: list[NasFlowPeer] = Field(default_factory=list)
    top_destinations: list[NasFlowPeer] = Field(default_factory=list)
    reason: str | None = None


# [2026-05-31] Codex
# CHANGE  : Added a typed backend websocket contract for NAS realtime telemetry fan-out.
# REASON  : Realtime NAS events arrive from multiple services with partial payloads; a tolerant typed schema keeps the contract modern without breaking additive evolution.
# IMPACT  : Backend websocket telemetry consumers, frontend NAS live updates, inter-service contract SSOT.
# REF     : docs/architecture/inter_service_contracts.md
class NasRealtimeInterfaceMetric(BaseModel):
    """Typed realtime interface metric entry for websocket NAS updates."""

    name: str
    index: int
    status: str
    speed_bps: int
    traffic_in_bps: int
    traffic_out_bps: int
    packets_in: int | None = None
    packets_out: int | None = None


class NasRealtimeTelemetryEvent(BaseModel):
    """Additive websocket payload contract for NAS realtime telemetry updates."""

    nas_id: int
    status: str | None = None
    is_online: bool | None = None
    is_snmp_active: bool | None = None
    nas_ip: str | None = None
    nas_name: str | None = None
    traffic_in_bps: int | None = None
    traffic_out_bps: int | None = None
    cpu_percent: float | None = None
    cpu_temperature: float | None = None
    memory_percent: float | None = None
    # [DATE: 2026-08-24] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE  : Type the dynamic resource metrics already emitted by Rust.
    # REASON  : Extra-field tolerance preserved values at runtime, but left the
    #           NATS/WebSocket contract undocumented and unchecked end to end.
    # IMPACT  : Rust-to-backend-to-frontend realtime telemetry contract.
    # REF     : NAS-SNMP-MULTIVENDOR-PROFILE-2026-08-24
    memory_metric_source: str | None = None
    memory_metric_reason: str | None = None
    storage_percent: float | None = Field(default=None, ge=0.0, le=100.0)
    storage_size_bytes: int | None = Field(default=None, ge=0)
    storage_metric_source: str | None = None
    storage_metric_reason: str | None = None
    storage_semantics: str | None = None
    snmp_profile_version: str | None = None
    active_sessions: int | None = None
    latency_ms: float | None = None
    uptime_seconds: int | None = None
    telemetry_state: str | None = None
    reason: str | None = None
    last_seen: datetime | None = None
    interfaces: list[NasRealtimeInterfaceMetric] | None = None
    telemetry_channels: NasTelemetryChannels | None = None
    source: str
    channel: str
    contract_version: str = "nas.telemetry.v1"
    subject: str | None = None
    timestamp: datetime

    model_config = ConfigDict(extra="allow")


class NasRead(NasBase):
    """Representasi NAS untuk response API.

    Catatan:
    - Field `secret` HANYA berisi masking `"********"`, bukan nilai asli.
    """

    id: int

    # [SECURITY] Secret di-masking di response.
    # Field alias='secret' menangkap value dari ORM, lalu validator menimpanya.
    secret: str = Field(
        default="********",  # nosec S105
        alias="secret",
        description="Masked. Nilai asli tidak pernah dikirim ke client.",
    )
    snmp_auth_password: str | None = Field(
        default="********",  # nosec S105
        description="Masked SNMPv3 Auth Password.",
    )
    snmp_priv_password: str | None = Field(
        default="********",  # nosec S105
        description="Masked SNMPv3 Priv Password.",
    )

    # [TELEMETRY] Metadata operasional untuk security audit
    has_secret: bool = Field(
        default=False,
        description="Indikator apakah shared secret sudah dikonfigurasi.",
    )

    @model_validator(mode="before")
    @classmethod
    def compute_has_secret(cls, data: Any) -> Any:
        if isinstance(data, dict):
            sec = data.get("secret")
            data["has_secret"] = bool(sec and str(sec).strip())
        elif hasattr(data, "secret"):
            sec = getattr(data, "secret", None)
            if hasattr(sec, "get_secret_value"):
                sec = sec.get_secret_value()
            data_dict = getattr(data, "__dict__", {})
            if "has_secret" not in data_dict:
                # [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
                # CHANGE  : Log ORM metadata assignment failures instead of silently discarding them.
                # REASON  : A failed has_secret projection must be observable without logging secret values.
                # IMPACT  : NAS response-schema diagnostics; secret masking behavior is unchanged.
                # REF     : CNIAP-0155
                try:
                    data.has_secret = bool(sec and str(sec).strip())
                except Exception as exc:
                    logger.debug(
                        "nas.schema.has_secret_assignment_failed",
                        error=str(exc),
                    )
        return data

    # [TELEMETRY] Real-time operational data (cached from DeviceStatus)
    # [2026-05-19] engineer@sistem.id
    # CHANGE  : Added is_snmp_active, is_radius_active, and last_radius_seen fields to NasRead schema.
    # REASON  : Supporting Solusi B (Model Status Ganda) to serialize new NOC-grade telemetry status fields to API clients.
    # IMPACT  : NasRead API response schema, nas list endpoints
    # REF     : none
    is_online: bool = Field(default=False, description="Current operational status.")
    is_snmp_active: bool = Field(
        default=False,
        description="Whether SNMP polling is actively responding.",
    )
    is_radius_active: bool = Field(
        default=False,
        description="Whether the device is successfully communicating with the RADIUS server.",
    )
    last_radius_seen: datetime | None = Field(
        default=None,
        description="Last accounting/auth activity from this device in RADIUS.",
    )
    # [2026-05-26] Codex
    # CHANGE  : Expose Rust SNMP poll latency as diagnostic metadata.
    # REASON  : NAS detail must distinguish ICMP RTT from SNMP request duration.
    # IMPACT  : NasRead API response and frontend SNMP diagnostics.
    # REF     : NAS-RUST-SNMP-STABILITY
    snmp_poll_latency_ms: float | None = Field(
        default=None,
        description="Last Rust SNMP poll duration in milliseconds.",
    )
    mac_address: str | None = Field(default=None, description="Hardware MAC Address.")
    serial_number: str | None = Field(
        default=None,
        description="Hardware Serial Number.",
    )
    cpu_percent: float | None = Field(
        default=None,
        description="Current CPU utilization.",
    )
    cpu_temperature: float | None = Field(
        default=None,
        description="Current CPU temperature (Celsius).",
    )
    memory_percent: float | None = Field(
        default=None,
        description="Current RAM utilization.",
    )
    storage_percent: float | None = Field(
        default=None,
        description="Current Storage/Disk utilization.",
    )
    storage_size_bytes: int | None = Field(
        default=None,
        description="Total storage size in bytes.",
    )
    # [DATE: 2026-08-24] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE  : Expose additive memory/storage source and reason metadata.
    # REASON  : Operators must distinguish runtime discovery from catalog fallback
    #           and verified absence from transport failure without guessed values.
    # IMPACT  : NasRead API contract; existing consumers remain compatible.
    # REF     : NAS-SNMP-MULTIVENDOR-PROFILE-2026-08-24
    memory_metric_source: str | None = None
    memory_metric_reason: str | None = None
    storage_metric_source: str | None = None
    storage_metric_reason: str | None = None
    storage_semantics: str | None = None
    snmp_profile_version: str | None = None
    uptime_seconds: int | None = Field(
        default=None,
        description="Device uptime in seconds.",
    )
    active_sessions: int | None = Field(
        default=None,
        description="Active RADIUS sessions.",
    )
    traffic_in_bps: int | None = Field(
        default=None,
        description="Inbound throughput (bps).",
    )
    traffic_out_bps: int | None = Field(
        default=None,
        description="Outbound throughput (bps).",
    )
    # [2026-05-13] Antigravity
    # CHANGE  : Exposed dynamic per-port interfaces list in schema.
    # REASON  : Pydantic's extra='ignore' setting strips dynamically injected attributes. Explicit declaration ensures interface metrics array serializes to API responses.
    # IMPACT  : radius_nas_schema, frontend_interface_registry
    interfaces: list[dict[str, Any]] | None = Field(
        default=None,
        description="Granular real-time per-port interfaces telemetry.",
    )
    telemetry_channels: NasTelemetryChannels = Field(
        default_factory=NasTelemetryChannels,
        description="Normalized SNMP, ICMP, flow, DNS, and RADIUS telemetry source states.",
    )

    # [PHASE-1C] Centralized freshness metadata
    overall_freshness_state: str = Field(
        default="unknown",
        description="Aggregate freshness of all telemetry channels: fresh, stale, no_sample, unknown.",
    )
    freshness_policy_version: str = Field(
        default="v1",
        description="Version of the freshness policy used to compute overall_freshness_state.",
    )

    # Connectivity
    latency_ms: float | None = Field(default=None, description="Round-trip time (ms).")
    packet_loss: float | None = Field(
        default=None,
        description="Packet loss percentage.",
    )
    availability_pct: float | None = Field(
        default=None,
        description="SLA Availability percentage.",
    )

    last_seen: datetime | None = Field(
        default=None,
        description="Last telemetry synchronization.",
    )

    # [2026-08-20] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE  : Expose topology join labels in the NAS read contract.
    # REASON  : Cursor inventory joins site/rack names before applying telemetry overlays.
    # IMPACT  : /radius/nas/page response schema and frontend inventory display.
    # REF     : NAS-CURSOR-INVENTORY-2026-08-20
    site_name: str | None = None
    rack_name: str | None = None
    uptime_human: str | None = Field(default=None, description="Human readable uptime.")

    created_at: datetime | None = None
    created_by: str | None = None

    model_config = ConfigDict(
        from_attributes=True,  # ORM mode (SQLModel)
        extra="ignore",
        str_strip_whitespace=True,
        populate_by_name=True,  # penting agar alias 'secret' bekerja
    )

    @model_validator(mode="after")
    def compute_security_metadata(self) -> NasRead:
        """[SECURITY] Compute telemetry flags and mask sensitive credentials.

        This validator runs after the model is populated from the ORM object.
        It allows us to check for the presence of a secret before masking it.
        """
        # 1. Determine if a secret is set in the database
        self.has_secret = bool(self.secret and self.secret != "********")  # noqa: S105

        # ============================================================
        # 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
        # ============================================================
        # [DATE: 2026-07-20] [randyhartonosetiawan23@mhs.politala.ac.id]
        # CHANGE      : Mask SNMP v1/v2c community strings in every NAS read response.
        # REASON      : Runtime list and detail responses exposed the configured device credential.
        # RISK        : Clients can no longer prefill the existing community while editing a NAS.
        # MITIGATION  : Empty/masked community values are omitted from PATCH requests by the frontend.
        # TESTING     : NasRead security regression test and authenticated runtime response inspection.
        # APPROVAL    : Pending security review.
        # REF         : NAS-SECURITY-COMMUNITY-MASK-2026-07-20
        # ============================================================
        self.community = "********" if self.community else None
        self.secret = "********"  # noqa: S105
        self.snmp_auth_password = "********"  # noqa: S105
        self.snmp_priv_password = "********"  # noqa: S105

        # 3. Compute Human Uptime if available
        if self.uptime_seconds is not None:
            days, rem = divmod(self.uptime_seconds, 86400)
            hours, rem = divmod(rem, 3600)
            minutes, _ = divmod(rem, 60)
            if days > 0:
                self.uptime_human = f"{days}d {hours}h"
            elif hours > 0:
                self.uptime_human = f"{hours}h {minutes}m"
            else:
                self.uptime_human = f"{minutes}m"

        return self


# [FIX] Force Pydantic to rebuild the model to ensure all types (like datetime) are resolved
NasRead.model_rebuild()


# [2026-05-18] engineer@sistem.id
# CHANGE  : Added NasTelemetrySummary schema.
# REASON  : Support high-performance centralized live telemetry aggregation.
# IMPACT  : nas schema definitions, new telemetry dashboard endpoints
# REF     : none
class NasTelemetrySummary(BaseModel):
    """Schema for aggregated real-time telemetry across all monitored devices."""

    total: int
    monitored: int
    online: int
    offline: int
    reachable: int
    unreachable: int
    unknown: int
    degraded: int
    sessions: int
    traffic_in_bps: int
    traffic_out_bps: int
    average_latency_ms: float
    current_reachability_pct: float
    availability_pct: float
    failed_auth: int = 0


# [2026-07-27] randyhartonosetiawan23@mhs.politala.ac.id
# CHANGE  : Added cursor-based pagination schemas for NAS inventory.
# REASON  : Legacy /nas endpoint loads all NAS into memory. New /nas/page uses keyset pagination.
# IMPACT  : NAS inventory API schema
# REF     : Phase 3 — Cursor-based Inventory


class NasInventoryMeta(BaseModel):
    """Pagination metadata for cursor-based NAS inventory."""

    # [2026-08-21] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE  : Widen next_cursor to int | str for composite keyset cursors.
    # REASON  : Non-ID sorts emit an opaque (key_value, id) token; id-sort keeps
    #           the legacy integer cursor so existing consumers stay compatible.
    # IMPACT  : /radius/nas/page meta contract and pagination clients.
    # REF     : NAS-PAGE-COMPOSITE-CURSOR-2026-08-21
    next_cursor: int | str | None = Field(
        default=None,
        description=(
            "Opaque cursor for the next page. Legacy integer NAS id when sorting"
            " by 'id'; encoded composite token for any other sort."
            " Null when no more pages."
        ),
    )
    has_more: bool = Field(
        default=False,
        description="Whether more pages exist after this one.",
    )
    total: int = Field(
        default=0,
        description="Total count of non-deleted NAS devices.",
    )
    page_size: int = Field(
        default=50,
        description="Number of items per page.",
    )
    snapshot_at: str = Field(
        default="",
        description="ISO timestamp of when this page was generated.",
    )


class NasInventoryPage(BaseModel):
    """Cursor-based paginated NAS inventory response."""

    items: list[NasRead] = Field(
        default_factory=list,
        description="List of NAS devices for this page.",
    )
    meta: NasInventoryMeta = Field(
        default_factory=NasInventoryMeta,
        description="Pagination metadata.",
    )
