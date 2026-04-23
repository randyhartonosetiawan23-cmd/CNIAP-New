# [CRITICAL] REMOVED '' to prevent
"""
Analytics Engine Models - CNIAP Enterprise v0.9.

Standard: OWASP ASVS V7 (Logging) + Zero Trust + GDPR Privacy.
Convention: Better Comments (# [SECURITY], # [PERF], # [AUDIT], etc.)

[RUST INTEGRATION]
- Analytics tables are consumed by Rust Engine for real-time scoring.
- Schema changes require coordination with rust_engine crate.

[TIMESCALEDB]
- Models marked with [TIMESCALEDB HYPERTABLE] must be converted via migration.
- Primary partitioning key is usually 'timestamp' or 'usage_date'.
"""

# Circular Reference errors in SQLModel Relationships.

from datetime import UTC, datetime
from enum import StrEnum
from typing import Any, Optional, List

from sqlalchemy import (
    BigInteger,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped
from sqlmodel import Field, Relationship, SQLModel


def utcnow() -> datetime:
    """[PERF] Helper: timezone-aware UTC timestamp."""
    return datetime.now(UTC)


# ==============================================================================
# ENUMS
# ==============================================================================


class ModelType(StrEnum):
    """Type of ML model for analytics."""

    ANOMALY = "anomaly"  # IsolationForest, AutoEncoder
    CLUSTERING = "clustering"  # KMeans, DBSCAN
    FORECAST = "forecast"  # Prophet, ARIMA, LSTM
    SCORING = "scoring"  # Weighted Composite Score


class HealthStatus(StrEnum):
    """Device/AP health status classification."""

    HEALTHY = "healthy"
    WARNING = "warning"
    CRITICAL = "critical"
    UNKNOWN = "unknown"


class GrowthStatus(StrEnum):
    """Location growth status classification."""

    STABLE = "stable"
    GROWING = "growing"
    RAPID_GROWTH = "rapid_growth"
    DECLINING = "declining"


class AlertSeverity(StrEnum):
    """Security alert severity levels."""

    INFO = "info"
    WARNING = "warning"
    CRITICAL = "critical"


class AnomalyType(StrEnum):
    """Types of detected anomalies."""

    TRAFFIC = "traffic"  # Spike/Drop in bandwidth
    BEHAVIOR = "behavior"  # Unusual login time, new device
    PATTERN = "pattern"  # Port scanning, lateral movement
    SECURITY = "security"  # Brute force, known signature


class ForecastHorizon(StrEnum):
    """Time horizons for capacity forecasting."""

    DAYS_7 = "7_days"
    DAYS_30 = "30_days"
    DAYS_90 = "90_days"


class UxGrade(StrEnum):
    """User experience grade classification."""

    A = "A"  # Excellent (90-100)
    B = "B"  # Good (75-89)
    C = "C"  # Fair (60-74)
    D = "D"  # Poor (40-59)
    F = "F"  # Fail (<40)


# ==============================================================================
# 1. MODEL REGISTRY (ML Model Metadata)
# ==============================================================================


class AnalyticsModelRegistry(SQLModel, table=True):
    """
    [AUDIT] ML Model metadata registry.

    Tracks trained models used for inference.
    """

    __tablename__ = "analytics_model_registry"
    __table_args__ = (
        Index("ix_model_registry_type_active", "model_type", "is_active"),
        Index("ix_model_registry_parameters", "parameters", postgresql_using="gin"),
        Index(
            "ix_model_registry_training_metadata",
            "training_metadata",
            postgresql_using="gin",
        ),
    )

    id: int | None = Field(default=None, primary_key=True)

    model_name: str = Field(
        unique=True,
        index=True,
        max_length=64,
        nullable=False,
        description="Unique model identifier (e.g., 'user_anomaly_v1')",
    )
    model_type: ModelType = Field(
        nullable=False,
        index=True,
        description="anomaly, clustering, forecast, scoring",
    )
    version: str = Field(
        max_length=32,
        nullable=False,
        description="Semantic version (e.g., v1.0.0)",
    )
    algorithm: str = Field(
        max_length=50,
        nullable=False,
        description="Algorithm used (IsolationForest, etc.)",
    )

    # [AUDIT] Training metadata
    parameters: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSONB, nullable=False, server_default=text("'{}'::jsonb")),
        description="Hyperparameters used for training",
    )
    training_metadata: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSONB, nullable=False, server_default=text("'{}'::jsonb")),
        description="Dataset stats (row_count, date_range, accuracy)",
    )

    # Model storage
    file_path: str | None = Field(
        default=None,
        max_length=255,
        description="Path to serialized model file (joblib/onnx)",
    )

    # Status
    is_active: bool = Field(
        default=False,
        index=True,
        description="Is this the current production model?",
    )

    # Timestamps
    trained_at: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False),
        description="When training finished",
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

    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    anomalies: Mapped[List["AnalyticsUserAnomaly"]] = Relationship(back_populates="registry")
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    forecasts: Mapped[List["AnalyticsCapacityForecast"]] = Relationship(
        back_populates="registry",
    )


class AnalyticsTrainingJob(SQLModel, table=True):
    """
    [ML PIPELINE] Training job tracking.
    """

    __tablename__ = "analytics_training_jobs"
    __table_args__ = (
        Index("ix_atj_status", "status"),
        Index("ix_atj_model_type", "model_type"),
        Index("ix_atj_parameters", "parameters", postgresql_using="gin"),
        Index("ix_atj_metrics", "metrics", postgresql_using="gin"),
    )

    id: int | None = Field(default=None, primary_key=True)

    job_name: str = Field(max_length=100, nullable=False)
    model_type: ModelType = Field(nullable=False, index=True)
    algorithm: str = Field(max_length=50, nullable=False)

    status: str = Field(
        default="pending",
        max_length=32,
        nullable=False,
        index=True,
    )
    progress_percent: float = Field(default=0.0, ge=0.0, le=100.0)

    parameters: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSONB, nullable=False, server_default=text("'{}'::jsonb")),
    )
    data_config: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSONB, nullable=False, server_default=text("'{}'::jsonb")),
    )

    metrics: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSONB, nullable=False, server_default=text("'{}'::jsonb")),
    )
    error_message: str | None = Field(default=None, max_length=1000)

    model_registry_id: int | None = Field(
        default=None,
        sa_column=Column(Integer, ForeignKey("analytics_model_registry.id")),
    )

    scheduled_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
    )
    started_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
    )
    completed_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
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


# ==============================================================================
# 2. TRAFFIC & USAGE ANALYTICS
# ==============================================================================


class AnalyticsUserDailyUsage(SQLModel, table=True):
    """
    [TIMESCALEDB HYPERTABLE] Per-user daily traffic aggregation.
    Aggregated from 'radacct'. Partition by 'usage_date'.
    """

    __tablename__ = "analytics_user_daily_usage"
    __table_args__ = (
        Index("ix_udu_username_date", "username", "usage_date", unique=True),
        Index("ix_udu_date", "usage_date"),
        Index("ix_udu_finalized", "is_finalized"),
    )

    id: int | None = Field(
        default=None,
        sa_column=Column(BigInteger, primary_key=True, autoincrement=True),
    )

    username: str = Field(
        max_length=64,
        nullable=False,
        index=True,
        description="RADIUS username",
    )
    usage_date: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False),
        description="Date of aggregation (00:00:00 UTC)",
    )

    # Traffic volumes (BigInt for >2GB support)
    total_upload_bytes: int = Field(
        default=0,
        sa_column=Column(BigInteger, nullable=False, server_default=text("0")),
    )
    total_download_bytes: int = Field(
        default=0,
        sa_column=Column(BigInteger, nullable=False, server_default=text("0")),
    )

    # Stats
    session_count: int = Field(default=0, nullable=False)
    avg_session_duration_sec: int = Field(default=0, nullable=False)
    unique_nas_count: int = Field(default=0, nullable=False)
    active_hours_count: int = Field(default=0, nullable=False)

    # Rolling stats for anomaly detection base
    rolling_mean_7d: float | None = Field(default=None)
    rolling_std_7d: float | None = Field(default=None)
    download_to_mean_ratio: float | None = Field(default=None)

    # [INTEGRITY] Finalization Flag
    is_finalized: bool = Field(
        default=False,
        description="True if day is complete and data wont change.",
    )

    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
        ),
    )


class AnalyticsUserAnomaly(SQLModel, table=True):
    """
    [TIMESCALEDB HYPERTABLE] User traffic anomaly detection results.
    Partition by 'analysis_date'.
    """

    __tablename__ = "analytics_user_anomaly"
    __table_args__ = (
        Index("ix_ua_username_date", "username", "analysis_date"),
        Index("ix_ua_is_anomaly", "is_anomaly"),
        Index("ix_ua_score", "anomaly_score"),
        Index("ix_ua_feature_values", "feature_values", postgresql_using="gin"),
    )

    id: int | None = Field(
        default=None,
        sa_column=Column(BigInteger, primary_key=True, autoincrement=True),
    )

    username: str = Field(max_length=64, nullable=False, index=True)
    analysis_date: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )

    # Score (0.0 - 1.0)
    anomaly_score: float = Field(nullable=False, ge=0.0, le=1.0)
    is_anomaly: bool = Field(nullable=False, index=True)
    anomaly_type: AnomalyType | None = Field(default=None)

    # Explainability
    feature_values: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSONB, nullable=False, server_default=text("'{}'::jsonb")),
    )
    contributing_factors: dict[str, Any] | None = Field(
        default=None,
        sa_column=Column(JSONB, nullable=True),
    )

    model_registry_id: int = Field(
        sa_column=Column(
            Integer,
            ForeignKey("analytics_model_registry.id"),
            nullable=False,
        ),
    )
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    registry: Mapped[Optional["AnalyticsModelRegistry"]] = Relationship(
        back_populates="anomalies",
    )

    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
        ),
    )


class AnalyticsApHourlyStats(SQLModel, table=True):
    """
    [TIMESCALEDB HYPERTABLE] Per-AP hourly traffic statistics.
    Partition by 'timestamp_hour'.
    """

    __tablename__ = "analytics_ap_hourly_stats"
    __table_args__ = (
        Index("ix_aphs_nas_time", "nas_id", "timestamp_hour", unique=True),
        Index("ix_aphs_time", "timestamp_hour"),
        Index("ix_aphs_finalized", "is_finalized"),
    )

    id: int | None = Field(
        default=None,
        sa_column=Column(BigInteger, primary_key=True, autoincrement=True),
    )

    nas_id: int = Field(
        sa_column=Column(Integer, ForeignKey("nas.id"), nullable=False, index=True),
    )
    timestamp_hour: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )

    client_count: int = Field(default=0, nullable=False)
    unique_users: int = Field(default=0, nullable=False)
    session_count: int = Field(default=0, nullable=False)
    avg_session_duration_sec: float | None = Field(default=None)

    total_bytes_in: int = Field(
        default=0,
        sa_column=Column(BigInteger, nullable=False, server_default=text("0")),
    )
    total_bytes_out: int = Field(
        default=0,
        sa_column=Column(BigInteger, nullable=False, server_default=text("0")),
    )

    is_finalized: bool = Field(default=False)

    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
        ),
    )


class AnalyticsVlanDailyStats(SQLModel, table=True):
    """
    [TIMESCALEDB HYPERTABLE] Per-VLAN daily statistics.
    Partition by 'stats_date'.
    """

    __tablename__ = "analytics_vlan_daily_stats"
    __table_args__ = (Index("ix_vds_vlan_date", "vlan_id", "stats_date", unique=True),)

    id: int | None = Field(
        default=None,
        sa_column=Column(BigInteger, primary_key=True, autoincrement=True),
    )

    vlan_id: int = Field(
        sa_column=Column(
            Integer,
            ForeignKey("ipam_vlans.id"),
            nullable=False,
            index=True,
        ),
    )
    stats_date: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )

    peak_client_count: int = Field(default=0, nullable=False)
    total_bytes: int = Field(
        default=0,
        sa_column=Column(BigInteger, nullable=False, server_default=text("0")),
    )
    unique_users: int = Field(default=0, nullable=False)
    unique_aps: int = Field(default=0, nullable=False)

    is_finalized: bool = Field(default=False)

    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
        ),
    )


class AnalyticsPeakPatterns(SQLModel, table=True):
    """
    [ANALYTICS] Peak usage patterns (Heatmap data).
    Not necessarily a Hypertable, just standard analytics aggregation.
    """

    __tablename__ = "analytics_peak_patterns"
    __table_args__ = (
        Index("ix_app_entity", "entity_type", "entity_id"),
        Index("ix_app_pattern", "day_of_week", "hour_of_day"),
    )

    id: int | None = Field(default=None, primary_key=True)

    entity_type: str = Field(
        max_length=32,
        nullable=False,
        description="ap, vlan, site",
    )
    entity_id: int = Field(nullable=False)

    day_of_week: int = Field(
        ge=0,
        le=6,
        nullable=False,
        description="0=Monday, 6=Sunday",
    )
    hour_of_day: int = Field(ge=0, le=23, nullable=False)

    avg_client_count: float = Field(default=0.0, nullable=False)
    avg_bytes_total: float = Field(default=0.0, nullable=False)
    pattern_label: str | None = Field(default=None, max_length=32)

    calculated_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()")),
    )


# ==============================================================================
# 3. AP QUALITY ANALYTICS
# ==============================================================================


class AnalyticsApHealth(SQLModel, table=True):
    """
    [TIMESCALEDB HYPERTABLE] AP health metrics per hour.
    Partition by 'timestamp_hour'.
    """

    __tablename__ = "analytics_ap_health"
    __table_args__ = (
        Index("ix_aph_nas_time", "nas_id", "timestamp_hour", unique=True),
    )

    id: int | None = Field(
        default=None,
        sa_column=Column(BigInteger, primary_key=True, autoincrement=True),
    )

    nas_id: int = Field(
        sa_column=Column(Integer, ForeignKey("nas.id"), nullable=False, index=True),
    )
    timestamp_hour: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )

    client_count: int = Field(default=0, nullable=False)
    error_rate: float = Field(default=0.0, nullable=False)
    reassoc_rate: float = Field(default=0.0, nullable=False)
    retransmit_rate: float = Field(default=0.0, nullable=False)
    disconnect_count: int = Field(default=0, nullable=False)

    health_status: HealthStatus = Field(default=HealthStatus.UNKNOWN)

    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
        ),
    )


class AnalyticsApAnomaly(SQLModel, table=True):
    """
    [TIMESCALEDB HYPERTABLE] AP behavior anomaly detection.
    Partition by 'timestamp_hour'.
    """

    __tablename__ = "analytics_ap_anomaly"

    id: int | None = Field(
        default=None,
        sa_column=Column(BigInteger, primary_key=True, autoincrement=True),
    )

    nas_id: int = Field(
        sa_column=Column(Integer, ForeignKey("nas.id"), nullable=False, index=True),
    )
    timestamp_hour: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )

    anomaly_score: float = Field(nullable=False, ge=0.0, le=1.0)
    is_anomaly: bool = Field(nullable=False, index=True)
    anomaly_type: AnomalyType | None = Field(default=None)

    feature_values: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSONB, nullable=False, server_default=text("'{}'::jsonb")),
    )

    model_registry_id: int | None = Field(
        default=None,
        sa_column=Column(Integer, ForeignKey("analytics_model_registry.id")),
    )

    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
        ),
    )


class AnalyticsApScore(SQLModel, table=True):
    """
    [ANALYTICS] Composite AP health score (0-100).
    """

    __tablename__ = "analytics_ap_score"
    __table_args__ = (Index("ix_aps_nas_date", "nas_id", "score_date", unique=True),)

    id: int | None = Field(default=None, primary_key=True)

    nas_id: int = Field(
        sa_column=Column(Integer, ForeignKey("nas.id"), nullable=False, index=True),
    )
    score_date: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )

    health_score: float = Field(ge=0.0, le=100.0, nullable=False)

    error_component: float = Field(default=0.0)
    capacity_component: float = Field(default=0.0)
    stability_component: float = Field(default=0.0)
    uptime_component: float = Field(default=0.0)

    grade: UxGrade = Field(default=UxGrade.C)

    score_breakdown: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSONB, nullable=True),
    )

    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
        ),
    )


# ==============================================================================
# 4. USER & DEVICE BEHAVIOR
# ==============================================================================


class AnalyticsUserProfile(SQLModel, table=True):
    """
    [ANALYTICS] User segmentation profiles.
    """

    __tablename__ = "analytics_user_profile"
    __table_args__ = (
        Index("ix_aup_username", "username", unique=True),
        Index("ix_aup_profile_features", "profile_features", postgresql_using="gin"),
    )

    id: int | None = Field(default=None, primary_key=True)

    username: str = Field(unique=True, index=True, max_length=64, nullable=False)

    cluster_id: int = Field(nullable=False)
    cluster_label: str = Field(max_length=32, nullable=False)

    avg_daily_download: float = Field(default=0.0, nullable=False)
    avg_session_count: float = Field(default=0.0, nullable=False)
    avg_session_duration: float = Field(default=0.0, nullable=False)
    usage_pattern: str | None = Field(default=None, max_length=50)

    profile_features: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSONB, nullable=False, server_default=text("'{}'::jsonb")),
    )

    model_registry_id: int | None = Field(
        default=None,
        sa_column=Column(Integer, ForeignKey("analytics_model_registry.id")),
    )

    profiled_at: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
        ),
    )


class AnalyticsDeviceBehavior(SQLModel, table=True):
    """
    [ANALYTICS] Device behavior scoring.
    """

    __tablename__ = "analytics_device_behavior"
    __table_args__ = (
        Index("ix_adb_mac", "mac_address"),
        Index("ix_adb_behavior_metrics", "behavior_metrics", postgresql_using="gin"),
    )

    id: int | None = Field(
        default=None,
        sa_column=Column(BigInteger, primary_key=True, autoincrement=True),
    )

    mac_address: str = Field(max_length=17, nullable=False, index=True)
    device_fingerprint: str | None = Field(default=None, max_length=128)
    username: str | None = Field(default=None, max_length=64, index=True)

    session_count_30d: int = Field(default=0, nullable=False)
    disconnect_count_30d: int = Field(default=0, nullable=False)
    error_rate: float = Field(default=0.0, nullable=False)

    behavior_score: float = Field(ge=0.0, le=100.0, nullable=False)
    device_status: HealthStatus = Field(default=HealthStatus.UNKNOWN)

    behavior_metrics: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSONB, nullable=False, server_default=text("'{}'::jsonb")),
    )

    analyzed_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()")),
    )


# ==============================================================================
# 5. SECURITY ANALYTICS
# ==============================================================================


class AnalyticsAuthFailures(SQLModel, table=True):
    """
    [TIMESCALEDB HYPERTABLE] Authentication failure analysis.
    Partition by 'window_start'.
    """

    __tablename__ = "analytics_auth_failures"
    __table_args__ = (
        Index("ix_aaf_username_window", "username", "window_start"),
        Index("ix_aaf_ip_window", "source_ip", "window_start"),
    )

    id: int | None = Field(
        default=None,
        sa_column=Column(BigInteger, primary_key=True, autoincrement=True),
    )

    username: str | None = Field(default=None, max_length=64, index=True)
    source_ip: str = Field(max_length=45, nullable=False, index=True)
    nas_id: int | None = Field(
        default=None,
        sa_column=Column(Integer, ForeignKey("nas.id")),
    )

    window_start: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    window_end: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )

    failure_count: int = Field(nullable=False)
    failure_reasons: str | None = Field(default=None, max_length=255)
    is_brute_force: bool = Field(default=False, index=True)
    anomaly_score: float = Field(default=0.0)

    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
        ),
    )


class AnalyticsSecurityAlerts(SQLModel, table=True):
    """
    [SECURITY] Security alert tracking.
    """

    __tablename__ = "analytics_security_alerts"
    __table_args__ = (
        Index("ix_asa_type_time", "alert_type", "created_at"),
        Index("ix_asa_severity", "severity"),
        Index("ix_asa_alert_details", "alert_details", postgresql_using="gin"),
    )

    id: int | None = Field(
        default=None,
        sa_column=Column(BigInteger, primary_key=True, autoincrement=True),
    )

    alert_type: str = Field(max_length=64, nullable=False, index=True)
    severity: AlertSeverity = Field(nullable=False, index=True)

    entity_type: str = Field(max_length=32, nullable=False)
    entity_id: str = Field(max_length=128, nullable=False)

    description: str = Field(max_length=512, nullable=False)
    alert_details: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSONB, nullable=False, server_default=text("'{}'::jsonb")),
    )

    is_acknowledged: bool = Field(default=False, index=True)
    acknowledged_by: str | None = Field(default=None, max_length=64)
    acknowledged_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
    )

    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
        ),
    )


class AnalyticsSuspiciousTraffic(SQLModel, table=True):
    """
    [TIMESCALEDB HYPERTABLE] Suspicious traffic detection.
    Partition by 'detection_time'.
    """

    __tablename__ = "analytics_suspicious_traffic"

    id: int | None = Field(
        default=None,
        sa_column=Column(BigInteger, primary_key=True, autoincrement=True),
    )

    username: str | None = Field(default=None, max_length=64, index=True)
    source_ip: str = Field(max_length=45, nullable=False, index=True)

    detection_time: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    traffic_type: str = Field(max_length=32, nullable=False)

    bytes_volume: int = Field(default=0, sa_column=Column(BigInteger, nullable=False))
    connection_count: int = Field(default=0, nullable=False)
    destination_pattern: str | None = Field(default=None, max_length=255)

    suspicion_score: float = Field(ge=0.0, le=1.0, nullable=False)
    suspicion_reasons: str | None = Field(default=None, max_length=512)

    model_registry_id: int | None = Field(
        default=None,
        sa_column=Column(Integer, ForeignKey("analytics_model_registry.id")),
    )

    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
        ),
    )


# ==============================================================================
# 6. AVAILABILITY & SLA
# ==============================================================================


class AnalyticsDeviceAvailability(SQLModel, table=True):
    """
    [TIMESCALEDB HYPERTABLE] Device availability logs.
    Partition by 'availability_date'.
    """

    __tablename__ = "analytics_device_availability"
    __table_args__ = (
        Index("ix_ada_nas_date", "nas_id", "availability_date", unique=True),
    )

    id: int | None = Field(
        default=None,
        sa_column=Column(BigInteger, primary_key=True, autoincrement=True),
    )

    nas_id: int = Field(
        sa_column=Column(Integer, ForeignKey("nas.id"), nullable=False, index=True),
    )
    availability_date: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )

    uptime_minutes: int = Field(default=0, nullable=False)
    downtime_minutes: int = Field(default=0, nullable=False)
    uptime_percentage: float = Field(ge=0.0, le=100.0, nullable=False)

    incident_count: int = Field(default=0, nullable=False)
    mtbf_minutes: int | None = Field(default=None)
    mttr_minutes: int | None = Field(default=None)

    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
        ),
    )


class AnalyticsSlaMetrics(SQLModel, table=True):
    """
    [ANALYTICS] SLA Reporting metrics.
    """

    __tablename__ = "analytics_sla_metrics"

    id: int | None = Field(default=None, primary_key=True)

    entity_type: str = Field(max_length=32, nullable=False)
    entity_id: int = Field(nullable=False)

    period_start: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    period_end: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )

    uptime_percentage: float = Field(ge=0.0, le=100.0, nullable=False)
    mtbf_hours: float | None = Field(default=None)
    mttr_minutes: float | None = Field(default=None)
    total_incidents: int = Field(default=0, nullable=False)
    sla_met: bool = Field(nullable=False)

    sla_breakdown: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSONB, nullable=True),
    )

    calculated_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()")),
    )


class AnalyticsEventCorrelations(SQLModel, table=True):
    """
    [TIMESCALEDB HYPERTABLE] Event correlation analysis.
    Partition by 'event_time'.
    """

    __tablename__ = "analytics_event_correlations"

    id: int | None = Field(
        default=None,
        sa_column=Column(BigInteger, primary_key=True, autoincrement=True),
    )

    source_event_id: int = Field(nullable=False)
    source_event_type: str = Field(max_length=64, nullable=False)
    event_time: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )

    affected_users_count: int = Field(default=0, nullable=False)
    affected_sessions_count: int = Field(default=0, nullable=False)
    impact_score: float = Field(ge=0.0, le=100.0, nullable=False)

    correlated_events: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSONB, nullable=False, server_default=text("'{}'::jsonb")),
    )
    correlation_summary: str | None = Field(default=None, max_length=512)

    analyzed_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()")),
    )


# ==============================================================================
# 7. CAPACITY & FORECASTING
# ==============================================================================


class AnalyticsCapacityForecast(SQLModel, table=True):
    """
    [ANALYTICS] Capacity forecasting predictions.
    """

    __tablename__ = "analytics_capacity_forecast"

    id: int | None = Field(default=None, primary_key=True)

    entity_type: str = Field(max_length=32, nullable=False)
    entity_id: int = Field(nullable=False)
    target_metric: str = Field(max_length=50, nullable=False)

    forecast_horizon: ForecastHorizon = Field(nullable=False)
    forecast_date: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )

    predicted_value: float = Field(nullable=False)
    confidence_lower: float | None = Field(default=None)
    confidence_upper: float | None = Field(default=None)

    threshold_reach_date: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
    )
    current_utilization: float | None = Field(default=None, ge=0.0, le=100.0)
    recommendation: str | None = Field(default=None, max_length=255)

    model_registry_id: int | None = Field(
        default=None,
        sa_column=Column(Integer, ForeignKey("analytics_model_registry.id")),
    )
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    registry: Mapped[Optional["AnalyticsModelRegistry"]] = Relationship(  # noqa: UP037 UP045
        back_populates="forecasts",
    )

    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
        ),
    )


class AnalyticsLocationGrowth(SQLModel, table=True):
    """
    [ANALYTICS] Growth trends per location.
    """

    __tablename__ = "analytics_location_growth"

    id: int | None = Field(default=None, primary_key=True)

    site_id: int = Field(
        sa_column=Column(Integer, ForeignKey("sites.id"), nullable=False, index=True),
    )
    building_id: int | None = Field(default=None)
    floor: int | None = Field(default=None)

    period_start: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    period_end: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )

    client_growth_rate: float = Field(default=0.0, nullable=False)
    traffic_growth_rate: float = Field(default=0.0, nullable=False)

    current_capacity: int = Field(default=0, nullable=False)
    projected_demand: int = Field(default=0, nullable=False)
    growth_status: GrowthStatus = Field(default=GrowthStatus.STABLE)

    calculated_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()")),
    )


# ==============================================================================
# 8. POLICY & UX
# ==============================================================================


class AnalyticsConfigImpact(SQLModel, table=True):
    """
    [ANALYTICS] Configuration change impact analysis.
    """

    __tablename__ = "analytics_config_impact"

    id: int | None = Field(default=None, primary_key=True)

    config_type: str = Field(max_length=64, nullable=False)
    config_target: str = Field(max_length=128, nullable=False)
    change_timestamp: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )

    before_metrics: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSONB, nullable=False, server_default=text("'{}'::jsonb")),
    )
    after_metrics: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSONB, nullable=False, server_default=text("'{}'::jsonb")),
    )

    improvement_score: float = Field(nullable=False)
    impact_summary: str | None = Field(default=None, max_length=255)
    is_positive: bool = Field(nullable=False)

    analyzed_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()")),
    )


class AnalyticsUxScore(SQLModel, table=True):
    """
    [ANALYTICS] User Experience (UX) proxy score.
    """

    __tablename__ = "analytics_ux_score"
    __table_args__ = (
        Index("ix_aus_entity_date", "entity_type", "entity_id", "score_date"),
    )

    id: int | None = Field(
        default=None,
        sa_column=Column(BigInteger, primary_key=True, autoincrement=True),
    )

    entity_type: str = Field(
        max_length=32,
        nullable=False,
        description="user, ap, site",
    )
    entity_id: str = Field(max_length=128, nullable=False)
    score_date: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )

    ux_score: float = Field(ge=0.0, le=100.0, nullable=False)

    disconnect_component: float = Field(default=0.0)
    relogin_component: float = Field(default=0.0)
    roaming_component: float = Field(default=0.0)
    timeout_component: float = Field(default=0.0)
    stability_component: float = Field(default=0.0)

    grade: UxGrade = Field(default=UxGrade.C)

    score_details: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSONB, nullable=True),
    )

    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
        ),
    )
