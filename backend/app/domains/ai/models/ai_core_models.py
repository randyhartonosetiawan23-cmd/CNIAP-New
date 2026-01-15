from datetime import datetime
from uuid import UUID, uuid4

import sqlalchemy as sa
from sqlmodel import Field, SQLModel

from app.domains.ai.schemas import AnomalySeverity


class AnomalyEvent(SQLModel, table=True):
    """
    Persisted anomaly event from Rust Engine or AI Analysis.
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
