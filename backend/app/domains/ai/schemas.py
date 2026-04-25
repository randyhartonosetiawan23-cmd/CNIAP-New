from enum import StrEnum
from typing import TYPE_CHECKING

from pydantic import BaseModel

if TYPE_CHECKING:
    from datetime import datetime


class AnomalySeverity(StrEnum):
    UNKNOWN = "unknown"
    INFO = "info"
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class AnomalyEvent(BaseModel):
    id: str
    timestamp: datetime
    type: str  # e.g. "traffic_spike", "auth_brute_force", "new_device", "port_scan"
    severity: AnomalySeverity
    description: str
    affected_entity: str  # IP, User, or Domain
    confidence_score: float  # 0.0 to 1.0
    action_required: bool = False
    narrative_report: str | None = None


class ForecastMetric(BaseModel):
    metric_name: str
    current_value: float
    predicted_value: float
    peak_value: float | None = None
    average_value: float | None = None
    trend_percentage: float
    is_growth: bool


class SecurityEarlyWarning(BaseModel):
    anomalies: list[AnomalyEvent]
    risk_score: int  # 0-100
    active_threats: int


class AIInsight(BaseModel):
    """
    AI-generated insight for dashboard display.

    Types:
    - prediction: Forecasted trends
    - anomaly: Detected issues
    - recommendation: Suggested actions
    """

    id: str
    type: str  # 'prediction' | 'anomaly' | 'recommendation'
    title: str
    description: str
    confidence: float  # 0.0 to 1.0
    timestamp: str  # ISO format
    engine: str | None = "standard"
