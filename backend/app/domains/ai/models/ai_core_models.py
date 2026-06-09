from datetime import UTC, datetime
from typing import TYPE_CHECKING
from uuid import UUID, uuid4

import sqlalchemy as sa
from sqlmodel import Field, SQLModel

if TYPE_CHECKING:
    from app.domains.ai.schemas import AnomalySeverity


class ModelMetricsHistory(SQLModel, table=True):
    """Time-series record of ML model evaluation metrics per training run.
    Enables model drift detection and performance tracking over time.
    """

    __tablename__ = "model_metrics_history"
    __table_args__ = (
        sa.Index("ix_model_metrics_model_time", "model_name", sa.text("recorded_at DESC")),
        sa.Index("ix_model_metrics_tier_time", "tier", sa.text("recorded_at DESC")),
    )

    id: UUID = Field(default_factory=uuid4, primary_key=True)
    recorded_at: datetime = Field(
        default_factory=datetime.now,
        sa_type=sa.DateTime(timezone=True),
        index=True,
    )

    # Model identity
    model_name: str = Field(index=True)  # e.g. "isolation_forest_v1.2.0"
    model_version: str  # e.g. "v1.2.0"
    tier: int = Field(default=2)  # 2=sklearn, 3=LSTM

    # Classification metrics (Tier 2)
    f1_score: float | None = Field(default=None)
    precision_score: float | None = Field(default=None)
    recall_score: float | None = Field(default=None)
    accuracy: float | None = Field(default=None)
    auc_roc: float | None = Field(default=None)

    # Regression / deep-learning metrics (Tier 3)
    loss_train: float | None = Field(default=None)
    loss_val: float | None = Field(default=None)
    mae: float | None = Field(default=None)
    rmse: float | None = Field(default=None)

    # Training context
    samples_used: int | None = Field(default=None)
    training_secs: float | None = Field(default=None)
    epochs: int | None = Field(default=None)
    notes: str | None = Field(default=None)

    # Link to analytics_training_jobs (optional)
    training_job_id: UUID | None = Field(default=None)


class AnomalyEvent(SQLModel, table=True):
    """Persisted anomaly event from Rust Engine or AI Analysis.
    """

    __tablename__ = "anomaly_events"

    id: UUID = Field(default_factory=uuid4, primary_key=True)
    timestamp: datetime = Field(
        default_factory=datetime.now,
        sa_type=sa.DateTime(timezone=True),
        index=True,
    )

    # Core Data
    type: str = Field(index=True)  # traffic_spike, port_scan, etc.
    severity: AnomalySeverity = Field(index=True)
    description: str
    affected_entity: str = Field(index=True)  # IP, User, etc.

    # Forensic Data
    confidence_score: float = Field(default=0.0)
    narrative_report: str | None = Field(default=None)  # Full AI report

    # Metadata
    source: str = Field(default="rust_engine")  # rust_engine, manual, etc.
    raw_event_id: str | None = Field(default=None, index=True)  # Link to Rust/Zabbix ID
    action_taken: str | None = Field(default=None)  # auto_blocked, notified, none
    is_resolved: bool = Field(default=False)
    is_false_positive: bool = Field(default=False, index=True)  # Req 14.1: operator FP label
    fingerprint: str | None = Field(default=None, index=True)   # Req 10.3: dedup fingerprint


class AnomalyFeedback(SQLModel, table=True):
    """Per-IP false-positive feedback store for the operator feedback loop.

    Records how many times an operator has labeled anomalies from a source IP
    as false positives, and whether that IP has been allow-listed.
    """

    __tablename__ = "anomaly_feedback"

    id: UUID = Field(default_factory=uuid4, primary_key=True)
    source_ip: str = Field(index=True, unique=True)
    false_positive_count: int = Field(default=0)
    allow_listed: bool = Field(default=False, index=True)  # set when count crosses a threshold
    updated_at: datetime = Field(default_factory=lambda: datetime.now(UTC))
