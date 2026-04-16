# [CRITICAL] Do NOT use '' here.
"""
Analytics Core Models - CNIAP Enterprise v2.3.0.

Standard: OWASP ASVS V7 (Logging) + Zero Trust + GDPR Privacy.
[TIMESCALEDB] Optimized for high-velocity write (Append-Only).
"""


import hashlib
import hmac
import ipaddress
import os
from datetime import UTC, datetime
from enum import IntEnum
from typing import Any

from sqlalchemy import (
    BigInteger,
    Column,
    DateTime,
    Index,
    Integer,
    PrimaryKeyConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlmodel import Field, SQLModel


def utcnow() -> datetime:
    """Helper for timezone-aware UTC datetime."""
    return datetime.now(UTC)


# ==============================================================================
# ENUMS
# ==============================================================================


class LogSeverity(IntEnum):
    """
    Standard Syslog Severity (RFC 5424).
    Facilitates integration with external SIEM (Splunk, ELK, Wazuh).
    """

    EMERGENCY = 0  # System is unusable
    ALERT = 1  # Action must be taken immediately
    CRITICAL = 2  # Critical conditions
    ERROR = 3  # Error conditions
    WARNING = 4  # Warning conditions
    NOTICE = 5  # Normal but significant condition
    INFO = 6  # Informational messages
    DEBUG = 7  # Debug-level messages


# ==============================================================================
# ANALYTICS & TELEMETRY
# ==============================================================================


class UserSessionEvent(SQLModel, table=True):
    """
    [BIG DATA] User Activity & Telemetry Timeline.

    [RUST INTEGRATION]
    - This model is intensively consumed by the Rust Engine for real-time stream processing.
    - Data structure (schema) must remain stable for compatibility with Rust structs.
    - Rust Engine uses this table for anomaly detection (IDS/IPS) and mobility analytics.

    Architecture Note (TimescaleDB Hypertable):
    - Designed for time-partitioning (Time-Series).
    - Primary Key is Composite: (timestamp, id).
    - Data is Append-Only (Immutable).

    Privacy Strategy (GDPR/PDP):
    - PII (Username, IP, MAC) can be anonymized using HMAC.
    - Old data partitions can be dropped automatically (Retention Policy).
    """

    __tablename__ = "user_session_events"
    __table_args__ = (
        # [PERFORMANCE] Dashboard Index
        Index("ix_use_user_time_sev", "username", "timestamp", "severity"),
        # [PERFORMANCE] Infrastructure Troubleshooting Index
        Index("ix_use_nas_time", "nas_ip", "timestamp"),
        # [TRACING] Distributed Tracing Index
        Index("ix_use_correlation", "correlation_id"),
        # [ANALYTICS] Event Type Index
        Index("ix_use_event_stats", "event_type", "timestamp"),
        # [PERFORMANCE] GIN Index for JSONB details search
        Index("ix_use_details_gin", "details", postgresql_using="gin"),
        # [PARTITIONING] Composite PK for TimescaleDB (Time + ID)
        PrimaryKeyConstraint("timestamp", "id"),
    )

    # [SCALABILITY] BigInteger (Max 9 Trillion rows).
    # Autoincrement works, but global uniqueness is guaranteed by Composite PK.
    id: int | None = Field(
        default=None,
        sa_column=Column(BigInteger, autoincrement=True, nullable=False),
    )

    # Time Series Key (Leading column for partitioning)
    timestamp: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            nullable=False,
            server_default=text("now()"),
            index=True,
        ),
    )

    # --- CONTEXT (Who & Where) - Contains PII ---
    username: str = Field(
        index=True,
        max_length=64,
        nullable=False,
        description="User Identity (PII).",
    )

    # [ZERO TRUST] Source Attribution
    source_component: str = Field(
        default="unknown",
        max_length=50,
        description="Reporting service (e.g. 'radius-engine', 'api-backend').",
    )

    nas_ip: str | None = Field(
        default=None,
        max_length=45,
        description="Device IP (Potential PII).",
    )
    client_mac: str | None = Field(
        default=None,
        max_length=17,
        description="Client MAC Address (PII).",
    )
    site_code: str | None = Field(
        default=None,
        max_length=20,
        description="Physical Location Code.",
    )

    # --- TRACING ---
    session_id: str | None = Field(
        default=None,
        index=True,
        max_length=64,
        description="Acct-Session-Id (RADIUS) or Session Token.",
    )
    correlation_id: str | None = Field(
        default=None,
        max_length=64,
        description="Global Trace ID for cross-service debugging.",
    )

    # --- PAYLOAD ---
    event_type: str = Field(
        index=True,
        max_length=50,
        description="Standard Event Code (e.g. AUTH_LOGIN, AUTH_FAIL).",
    )
    severity: LogSeverity = Field(
        default=LogSeverity.INFO,
        description="Criticality Level (0-7).",
    )
    message: str = Field(max_length=512, description="Human-readable log message.")

    # [METRICS] Performance Monitoring
    duration_ms: int | None = Field(
        default=None,
        sa_column=Column(Integer),
        description="Process duration in ms (SLA).",
    )

    # Structured Data
    # repr=False for security (not printed in app debug logs)
    details: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSONB, nullable=False, server_default=text("'{}'::jsonb")),
        repr=False,
    )

    # Network Experience Score (NXS)
    experience_score: int | None = Field(
        default=None,
        description="User Experience Quality (0=Poor, 100=Perfect).",
    )

    # [PRIVACY] Compliance Flag
    is_anonymized: bool = Field(
        default=False,
        description="True if PII has been removed/hashed (GDPR Compliance).",
    )

    def anonymize(self, secret_key: str = "") -> None:  # nosec B107
        """
        [GDPR/Security] Secure Anonymization.

        Uses HMAC-SHA256 to obfuscate PII.
        Uses application 'secret_key' as salt to prevent rainbow table attacks.

        Features:
        1. Hash Username with HMAC.
        2. Mask IP (IPv4 subnet /24, IPv6 subnet /48).
        3. Remove MAC Address.
        4. Sanitize JSON details.
        """
        if self.is_anonymized:
            return

        # Fallback key if not provided (Preferably from Settings.SECRET_KEY)
        key_bytes = (
            secret_key.encode()
            if secret_key
            else os.getenv("SECRET_KEY", "default_salt").encode()
        )

        # 1. Secure Hash Username (HMAC)
        if self.username:
            self.username = hmac.new(
                key_bytes,
                self.username.encode(),
                hashlib.sha256,
            ).hexdigest()[:16]  # Truncate to save storage, sufficient for unique count

        # 2. Smart IP Masking (IPv4/IPv6 aware)
        if self.nas_ip:
            try:
                ip_obj = ipaddress.ip_address(self.nas_ip)
                if ip_obj.version == 4:
                    # Masking last octet (192.168.1.0)
                    # Using bitwise operation for performance
                    masked_ip = ipaddress.IPv4Interface(
                        f"{self.nas_ip}/24",
                    ).network.network_address
                    self.nas_ip = str(masked_ip)
                elif ip_obj.version == 6:
                    # Masking interface ID, keep prefix /48 usually safe
                    masked_ip = ipaddress.IPv6Interface(
                        f"{self.nas_ip}/48",
                    ).network.network_address
                    self.nas_ip = str(masked_ip)
            except ValueError:
                # If IP invalid, clear it for security
                self.nas_ip = None

        # 3. Remove MAC Address (Hard PII)
        self.client_mac = None

        # 4. Deep Clean JSON Details
        if self.details:
            sensitive_keys = {
                "password",
                "token",
                "secret",
                "key",
                "location",
                "lat",
                "lon",
                "address",
                "phone",
            }
            # Copy dict to be safe during iteration
            clean_details = self.details.copy()
            keys_to_remove = [
                k for k in clean_details if any(s in k.lower() for s in sensitive_keys)
            ]

            for k in keys_to_remove:
                del clean_details[k]

            self.details = clean_details

        self.is_anonymized = True
        self.message = "[ANONYMIZED] " + (self.message[:50] if self.message else "")

    def __repr__(self) -> str:
        """Concise & secure string representation for debugging."""
        return (
            f"<UserSessionEvent("
            f"ts={self.timestamp}, "
            f"user='{self.username}', "
            f"type='{self.event_type}', "
            f"sev={self.severity.name}"
            f")>"
        )
