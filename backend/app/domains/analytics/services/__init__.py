"""Analytics domain services."""

from app.domains.analytics.services.aggregation_service import (
    AggregationService,
    aggregation_service,
)
from app.domains.analytics.services.forensic_engine import (
    ActionType,
    AnomalyType,
    ForensicContext,
    ForensicIntelligenceEngine,
    NarrativeEngine,
    PolicyEngine,
    ResponseAction,
    ResponseEngine,
    RuleRegistry,
    SeverityFactor,
    SeverityLevel,
    SeverityResult,
    StructuredReport,
    forensic_engine,
)

__all__ = [
    "ActionType",
    # Aggregation
    "AggregationService",
    "AnomalyType",
    # Data Classes
    "ForensicContext",
    # Forensic Engine (Primary API)
    "ForensicIntelligenceEngine",
    "NarrativeEngine",
    "PolicyEngine",
    "ResponseAction",
    "ResponseEngine",
    "RuleRegistry",
    "SeverityFactor",
    # Enums
    "SeverityLevel",
    "SeverityResult",
    "StructuredReport",
    "aggregation_service",
    "forensic_engine",
]
