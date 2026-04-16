"""
AI Services Package
==================
Central AI/ML services for network intelligence.

Services:
- anomaly_service: Security threat detection with Rust Engine integration
- forecasting_service: Long-term growth forecasting
- recommendation_engine: Actionable AI recommendations
- orchestrator: Central coordinator for all AI components

ML Pipeline (Tier 2+3):
- ml.training_service: Nightly training pipeline (IsolationForest, LSTM/GRU)
- ml.inference_service: Runtime model serving
- ml.persistence: Model versioning and registry
"""

from app.domains.ai.services.anomaly_service import ai_anomaly_service
from app.domains.ai.services.forecasting_service import forecasting_service
from app.domains.ai.services.orchestrator import ai_orchestrator
from app.domains.ai.services.recommendation_engine import recommendation_engine

__all__ = [
    "ai_anomaly_service",
    "ai_orchestrator",
    "forecasting_service",
    "recommendation_engine",
]
