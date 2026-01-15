"""
AI Domain Module
================
Central AI/ML capabilities for network intelligence.

Components:
- Anomaly Detection: Real-time security threat detection
- Forecasting: Capacity planning and trend prediction
- Recommendations: Rule-based actionable insights
- Performance: Caching, batching, and metrics utilities

Usage:
    from app.domains.ai import (
        ai_orchestrator,
        perf_collector,
        TTLCache,
    )
"""

from app.domains.ai.performance import (
    BatchProcessor,
    BatchResult,
    PerformanceCollector,
    ResourceLimiter,
    Timer,
    TTLCache,
    ai_limiter,
    cached_async,
    perf_collector,
    report_cache,
    severity_cache,
)
from app.domains.ai.services.orchestrator import AIOrchestrator, ai_orchestrator

__all__ = [
    "AIOrchestrator",
    "BatchProcessor",
    "BatchResult",
    "PerformanceCollector",
    "ResourceLimiter",
    "TTLCache",
    "Timer",
    "ai_limiter",
    "ai_orchestrator",
    "cached_async",
    "perf_collector",
    "report_cache",
    "severity_cache",
]
