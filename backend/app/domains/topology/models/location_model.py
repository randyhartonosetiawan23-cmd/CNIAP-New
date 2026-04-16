# [CRITICAL] Do NOT use '' here.
"""
Location Tracking Models - CNIAP Enterprise v2.3.0
Enhanced: Privacy Compliance (GDPR/CCPA) + Data Retention + Zero Trust
"""

# Use explicit typing.Optional, typing.List, typing.Dict for compatibility.

from datetime import UTC, datetime
from enum import StrEnum

from sqlalchemy import BigInteger, Column, DateTime, Index, text
from sqlmodel import Field, SQLModel


def utcnow() -> datetime:
    """Helper timestamp UTC timezone-aware."""
    return datetime.now(UTC)


# ==============================================================================
# PRIVACY & RETENTION ENUMS
# ==============================================================================


class DataRetentionPolicy(StrEnum):
    """
    Data retention policies for compliance.

    GDPR Article 5(1)(e): Storage limitation principle
    """

    REALTIME = "realtime"  # Current location only (hot storage)
    SHORT_TERM = "30_days"  # 30 days historical
    MEDIUM_TERM = "90_days"  # 90 days for investigation
    LONG_TERM = "1_year"  # 1 year for compliance
    PERMANENT = "permanent"  # No expiry (requires justification)


class PrivacyLevel(StrEnum):
    """
    Privacy classification for location data.

    OWASP ASVS V8.3.4: Sensitive data inventory
    """

    PUBLIC = "public"  # No PII (aggregated/anonymized)
    INTERNAL = "internal"  # Regular username tracking
    CONFIDENTIAL = "confidential"  # VIP/Admin tracking
    RESTRICTED = "restricted"  # Under investigation/law enforcement


# ==============================================================================
# LOCATION MODELS
# ==============================================================================


class UserCurrentLocation(SQLModel, table=True):
    """
    HOT STORAGE: Snapshot posisi terakhir user. Overwrite terus.

    Query: 'Tampilkan semua mahasiswa di Gedung A'.
    Designed for high-read performance (Dashboard/Live Map).

    Security & Privacy:
    - GDPR Article 6: Legitimate interest for network operations
    - GDPR Article 32: Appropriate security measures
    - OWASP ASVS V8.2.2: Data classification
    """

    __tablename__ = "user_current_locations"
    __table_args__ = (
        Index("ix_ucl_site_room", "site_code", "room_name"),
        Index("ix_ucl_last_seen", "last_seen"),
        Index("ix_ucl_privacy", "privacy_level"),  # [NEW] Privacy filtering
    )

    # Primary Key is Username (One record per user)
    username: str = Field(primary_key=True, max_length=64)
    mac_address: str = Field(index=True, max_length=17)

    # Lokasi Normalized (Denormalized names/codes for fast read)
    ap_name: str = Field(description="Nama/IP AP (Called-Station-ID / NAS-Name)")

    # IDs for relational integrity (Nullable if AP is unknown)
    site_id: int | None = Field(default=None, description="ID Gedung (Site)")
    room_id: int | None = Field(default=None, description="ID Ruangan")

    # Human Readable Labels (Untuk Dashboard tanpa Join)
    site_code: str | None = Field(
        default=None,
        max_length=20,
        description="Kode Gedung (mis. GDG-A)",
    )
    room_name: str | None = Field(
        default=None,
        max_length=100,
        description="Nama Ruangan",
    )

    last_seen: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), nullable=False),
        description="Waktu terakhir paket accounting diterima",
    )
    updated_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            onupdate=text("now()"),
        ),
    )

    # Context
    session_id: str = Field(
        index=True,
        max_length=64,
        description="Link ke RadAcct Acct-Session-Id",
    )
    ip_address: str = Field(max_length=45)

    # [NEW] Privacy & Compliance Fields
    privacy_level: PrivacyLevel = Field(
        default=PrivacyLevel.INTERNAL,
        index=True,
        description="Privacy classification. OWASP ASVS V8.2.2",
    )

    is_anonymized: bool = Field(
        default=False,
        description="True if PII has been anonymized/hashed. GDPR Article 32",
    )

    consent_given: bool = Field(
        default=True,
        description="User consent for location tracking. GDPR Article 7",
    )

    # [NEW] Data retention
    retention_policy: DataRetentionPolicy = Field(
        default=DataRetentionPolicy.REALTIME,
        description="How long to keep this data. GDPR Article 5(1)(e)",
    )

    expires_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
        description="Auto-delete timestamp for data retention compliance",
    )

    # --------------------------------------------------------------------------
    #  PRIVACY HELPERS
    # --------------------------------------------------------------------------

    def anonymize(self) -> None:
        """
        Anonymize PII while maintaining location analytics.

        GDPR Article 4(5): Pseudonymisation
        OWASP ASVS V8.3.4: Data minimization
        """
        if self.is_anonymized:
            return

        # Hash username to maintain uniqueness for counting
        import hashlib

        self.username = hashlib.sha256(self.username.encode()).hexdigest()[:16]

        # Keep location data for analytics
        # MAC can be kept (not directly identifying without correlation)

        self.is_anonymized = True

    def is_expired(self) -> bool:
        """Check if this record should be purged based on retention policy."""
        if self.expires_at is None:
            return False
        return datetime.now(UTC) > self.expires_at

    def can_be_viewed_by(self, user_privacy_clearance: PrivacyLevel) -> bool:
        """
        Check if user has clearance to view this location data.

        Privacy hierarchy: PUBLIC < INTERNAL < CONFIDENTIAL < RESTRICTED

        OWASP ASVS V4.1.2: Context-based access control
        """
        clearance_levels = {
            PrivacyLevel.PUBLIC: 0,
            PrivacyLevel.INTERNAL: 1,
            PrivacyLevel.CONFIDENTIAL: 2,
            PrivacyLevel.RESTRICTED: 3,
        }

        user_level = clearance_levels.get(user_privacy_clearance, 0)
        data_level = clearance_levels.get(self.privacy_level, 0)

        return user_level >= data_level


class UserLocationHistory(SQLModel, table=True):
    """
    COLD STORAGE: Log perpindahan.

    Diisi oleh Service hanya jika memenuhi syarat 'Tracking Mode'.

    Privacy & Compliance:
    - GDPR Article 17: Right to erasure
    - GDPR Article 20: Right to data portability
    - OWASP ASVS V8.3.3: Sensitive data retention
    """

    __tablename__ = "user_location_history"
    __table_args__ = (
        Index("ix_ulh_user_time", "username", "timestamp"),
        Index("ix_ulh_site_move", "prev_site", "curr_site"),
        Index("ix_ulh_privacy", "privacy_level"),  # [NEW]
        Index("ix_ulh_expires", "expires_at"),  # [NEW] For cleanup jobs
    )

    id: int | None = Field(
        default=None,
        sa_column=Column(BigInteger, autoincrement=True, primary_key=True),
    )

    username: str = Field(index=True, max_length=64, nullable=False)
    mac_address: str = Field(max_length=17, nullable=False)

    timestamp: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )

    event_type: str = Field(
        max_length=50,
        description="ROAMING, BUILDING_CHANGE, NEW_SESSION",
    )

    # Building/Site Changes (Codes/Names)
    prev_site: str | None = Field(default=None, max_length=50)
    curr_site: str | None = Field(default=None, max_length=50)

    # AP/Room Changes (More granular)
    prev_ap: str | None = Field(default=None, max_length=128)
    curr_ap: str | None = Field(default=None, max_length=128)

    rssi: int | None = Field(default=None, description="Signal strength (jika ada)")

    # [NEW] Privacy & Compliance Fields
    privacy_level: PrivacyLevel = Field(
        default=PrivacyLevel.INTERNAL,
        index=True,
        description="Privacy classification",
    )

    is_anonymized: bool = Field(
        default=False,
        description="True if PII has been anonymized",
    )

    retention_policy: DataRetentionPolicy = Field(
        default=DataRetentionPolicy.MEDIUM_TERM,
        description="Default 90 days for historical analysis",
    )

    expires_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
        # NOTE: Index defined in __table_args__ as ix_ulh_expires
        description="Auto-delete timestamp. GDPR Article 5(1)(e)",
    )

    # [NEW] Legal hold flag
    legal_hold: bool = Field(
        default=False,
        description="Prevent deletion due to legal/investigation requirements",
    )
    legal_hold_reason: str | None = Field(
        default=None,
        max_length=255,
        description="Reason for legal hold (case number, etc.)",
    )

    # --------------------------------------------------------------------------
    #  PRIVACY HELPERS
    # --------------------------------------------------------------------------

    def anonymize(self) -> None:
        """
        Anonymize historical location data.

        GDPR Article 4(5): Pseudonymisation technique
        """
        if self.is_anonymized:
            return

        import hashlib

        self.username = hashlib.sha256(self.username.encode()).hexdigest()[:16]
        self.is_anonymized = True

    def is_expired(self) -> bool:
        """Check if record has expired (considering legal hold)."""
        if self.legal_hold:
            return False  # Never expire during legal hold

        if self.expires_at is None:
            return False

        return datetime.now(UTC) > self.expires_at

    def can_be_deleted(self) -> bool:
        """Check if record can be safely deleted."""
        return self.is_expired() and not self.legal_hold

    def export_for_gdpr(self) -> dict:
        """
        Export data in machine-readable format for GDPR data portability.

        GDPR Article 20: Right to data portability
        """
        return {
            "timestamp": self.timestamp.isoformat(),
            "event_type": self.event_type,
            "previous_location": {
                "site": self.prev_site,
                "access_point": self.prev_ap,
            },
            "current_location": {
                "site": self.curr_site,
                "access_point": self.curr_ap,
            },
            "signal_strength": self.rssi,
            "is_anonymized": self.is_anonymized,
        }


# ==============================================================================
# UTILITY FUNCTIONS
# ==============================================================================


def calculate_retention_expiry(
    created_at: datetime,
    policy: DataRetentionPolicy,
) -> datetime | None:
    """
    Calculate expiry timestamp based on retention policy.

    Args:
        created_at: When the record was created
        policy: Retention policy to apply

    Returns:
        Expiry datetime or None for permanent retention
    """
    from datetime import timedelta

    if policy == DataRetentionPolicy.PERMANENT:
        return None
    if policy == DataRetentionPolicy.REALTIME:
        return created_at + timedelta(hours=24)
    if policy == DataRetentionPolicy.SHORT_TERM:
        return created_at + timedelta(days=30)
    if policy == DataRetentionPolicy.MEDIUM_TERM:
        return created_at + timedelta(days=90)
    if policy == DataRetentionPolicy.LONG_TERM:
        return created_at + timedelta(days=365)

    # Default to 90 days if unknown
    return created_at + timedelta(days=90)


def should_track_location(
    username: str,
    privacy_level: PrivacyLevel,
    *,
    consent_given: bool,
) -> bool:
    """
    Determine if location tracking is allowed based on privacy settings.

    GDPR Article 6: Lawfulness of processing
    GDPR Article 7: Conditions for consent

    Args:
        username: User identifier (system users not tracked)
        privacy_level: Classification level
        consent_given: Whether user gave explicit consent

    Returns:
        True if tracking is allowed
    """
    # System/service accounts should not be tracked
    system_users = {"system", "admin", "root", "guest", "monitoring"}
    if username.lower() in system_users:
        return False

    # Always track RESTRICTED (legal/security requirement)
    if privacy_level == PrivacyLevel.RESTRICTED:
        return True

    # Require consent for CONFIDENTIAL
    if privacy_level == PrivacyLevel.CONFIDENTIAL:
        return consent_given

    # INTERNAL and PUBLIC: legitimate interest (network operations)
    return True
