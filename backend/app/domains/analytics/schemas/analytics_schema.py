# [DATE: 2026-07-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Resolve Pydantic schema field types at runtime.
# REASON  : Pydantic 2.13 requires schema field types while generating OpenAPI.
# IMPACT  : OpenAPI metadata only; request and response JSON contracts unchanged.
# REF     : none

from datetime import datetime
from typing import Any

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    IPvAnyAddress,
    field_validator,
)

from app.domains.analytics.models.event_models import LogSeverity

# ==============================================================================
# USER SESSION EVENT SCHEMAS
# ==============================================================================


class UserSessionEventPublic(BaseModel):
    """Schema publik untuk Log Aktivitas & Telemetri.

    Security Note:
    - Field 'details' disanitasi ulang di level ini (Defense in Depth)
      untuk memastikan tidak ada key sensitif (password/secret) yang lolos ke API.
    """

    model_config = ConfigDict(
        from_attributes=True,  # ORM mode
        populate_by_name=True,
    )

    id: int = Field(..., description="Unique Event ID (BigInt).")
    timestamp: datetime = Field(..., description="Waktu kejadian (UTC).")

    # --- Context (Who & Where) ---
    username: str = Field(..., description="Identitas User.")
    source_component: str = Field(
        ...,
        description="Komponen pelapor (mis. radius-engine, api, worker).",
    )

    nas_ip: IPvAnyAddress | None = Field(
        default=None,
        description="IP Address NAS/Device.",
    )
    client_mac: str | None = Field(
        default=None,
        description="MAC Address client (Mungkin sudah di-anonymize).",
    )
    site_code: str | None = Field(default=None, description="Kode lokasi fisik.")

    # --- Tracing (Distributed Observability) ---
    session_id: str | None = Field(
        default=None,
        description="ID Sesi RADIUS (Acct-Session-Id).",
    )
    correlation_id: str | None = Field(
        default=None,
        description="Global Trace ID untuk debugging lintas servis.",
    )

    # --- Payload ---
    event_type: str = Field(..., description="Kode Event (mis. AUTH_LOGIN).")
    severity: LogSeverity = Field(..., description="Level Log (0-7).")
    message: str = Field(..., description="Pesan human-readable.")

    # --- Metrics ---
    duration_ms: int | None = Field(
        default=None,
        description="Durasi eksekusi proses (ms).",
    )
    experience_score: int | None = Field(
        default=None,
        description="Skor kualitas jaringan (0-100).",
    )

    # --- Structured Data ---
    details: dict[str, Any] = Field(
        default_factory=dict,
        description="Metadata tambahan (JSON).",
    )

    is_anonymized: bool = Field(
        ...,
        description="Apakah PII dalam log ini sudah dihapus (GDPR Compliance).",
    )

    # --------------------------------------------------------------------------
    # Validators / Sanitizers
    # --------------------------------------------------------------------------

    @field_validator("details")
    @classmethod
    def sanitize_details(cls, v: dict[str, Any]) -> dict[str, Any]:
        """[DEFENSE IN DEPTH]
        Memastikan tidak ada key sensitif yang bocor ke API response,
        terlepas dari status anonymized di DB.
        """
        if not v:
            return {}

        sensitive_keys = {
            "password",
            "pass",
            "secret",
            "token",
            "key",
            "auth_token",
            "access_token",
            "refresh_token",
        }

        # Shallow sanitization (Level 1)
        # Jika butuh deep/recursive, gunakan fungsi utilitas terpisah
        cleaned = {}
        for key, val in v.items():
            if any(s in key.lower() for s in sensitive_keys):
                cleaned[key] = "********"  # Redacted
            else:
                cleaned[key] = val

        return cleaned


# ==============================================================================
# API RESPONSE SCHEMAS
# ==============================================================================


class UsageBySiteResponse(BaseModel):
    """Response schema for `/analytics/usage/sites`."""

    site_name: str
    site_code: str
    session_count: int
    total_upload_bytes: int
    total_download_bytes: int
    total_bytes: int
    unique_users: int


class UsageTrendResponse(BaseModel):
    """Response schema for `/analytics/usage/trends`."""

    date: str | None
    sessions: int
    upload_bytes: int
    download_bytes: int


class TopUserResponse(BaseModel):
    """Response schema for `/analytics/usage/top-users`."""

    username: str
    upload_bytes: int
    download_bytes: int
    total_bytes: int
    duration_sec: int


# ==============================================================================
# ANOMALY DETECTION SCHEMAS
# ==============================================================================


class AnomalyTrafficItem(BaseModel):
    """Schema for individual traffic anomaly."""

    username: str
    type: str = Field(..., description="Type of anomaly (e.g., traffic_spike)")
    severity: str = Field(..., description="Severity level (low, medium, high)")
    z_score: float
    current_bytes: int
    baseline_mean: float
    baseline_std_dev: float
    timestamp: str


class AnomalyDeviceItem(BaseModel):
    """Schema for individual device anomaly."""

    device_id: int
    device_name: str
    device_ip: str | None
    type: str
    severity: str
    z_score_download: float
    z_score_upload: float


class AnomalySummaryResponse(BaseModel):
    """Response schema for `/analytics/anomaly/summary`."""

    total: int
    traffic_anomalies: int
    device_anomalies: int
    traffic: list[AnomalyTrafficItem]
    devices: list[AnomalyDeviceItem]
