"""
AI Recommendation Engine
========================
Generates actionable recommendations based on multi-source correlation.

This engine combines insights from:
- Network correlation events
- Anomaly detection results
- Forecasting predictions
- Historical patterns

To produce context-aware, prioritized recommendations for operators.
"""

from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from enum import StrEnum
from typing import Any
from uuid import uuid4

from structlog import get_logger

logger = get_logger("ai.recommendation")


class RecommendationCategory(StrEnum):
    """Category of recommendation."""

    SECURITY = "security"
    PERFORMANCE = "performance"
    CAPACITY = "capacity"
    MAINTENANCE = "maintenance"
    OPTIMIZATION = "optimization"
    COMPLIANCE = "compliance"


class RecommendationPriority(StrEnum):
    """Priority level for recommendation."""

    CRITICAL = "critical"  # Immediate action required
    HIGH = "high"  # Action within 24 hours
    MEDIUM = "medium"  # Action within 1 week
    LOW = "low"  # Nice to have
    INFO = "info"  # Informational only


class RecommendationStatus(StrEnum):
    """Status of recommendation."""

    NEW = "new"
    ACKNOWLEDGED = "acknowledged"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    DISMISSED = "dismissed"
    EXPIRED = "expired"


@dataclass
class ActionStep:
    """Individual action step within a recommendation."""

    order: int
    action: str
    details: str
    automated: bool = False
    command: str | None = None  # CLI command if applicable
    api_endpoint: str | None = None  # API to call if automated


@dataclass
class Recommendation:
    """AI-generated recommendation with full context."""

    id: str
    category: RecommendationCategory
    priority: RecommendationPriority
    title: str
    description: str
    rationale: str  # Why this recommendation
    impact: str  # What happens if ignored
    confidence: float  # 0.0 to 1.0
    affected_entities: list[str]
    action_steps: list[ActionStep]
    evidence: dict[str, Any]  # Supporting data
    created_at: datetime
    expires_at: datetime | None = None
    status: RecommendationStatus = RecommendationStatus.NEW

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary for API response."""
        return {
            "id": self.id,
            "category": self.category.value,
            "priority": self.priority.value,
            "title": self.title,
            "description": self.description,
            "rationale": self.rationale,
            "impact": self.impact,
            "confidence": self.confidence,
            "affected_entities": self.affected_entities,
            "action_steps": [
                {
                    "order": s.order,
                    "action": s.action,
                    "details": s.details,
                    "automated": s.automated,
                    "command": s.command,
                }
                for s in self.action_steps
            ],
            "evidence": self.evidence,
            "created_at": self.created_at.isoformat(),
            "expires_at": self.expires_at.isoformat() if self.expires_at else None,
            "status": self.status.value,
        }


@dataclass
class RecommendationContext:
    """Context for generating recommendations."""

    anomalies: list[dict[str, Any]] = field(default_factory=list)
    correlations: list[dict[str, Any]] = field(default_factory=list)
    forecasts: list[dict[str, Any]] = field(default_factory=list)
    network_health: dict[str, Any] = field(default_factory=dict)
    recent_incidents: list[dict[str, Any]] = field(default_factory=list)
    device_status: dict[str, Any] = field(default_factory=dict)


class RecommendationEngine:
    """
    AI Recommendation Engine.

    Generates context-aware, actionable recommendations by analyzing
    data from multiple sources and applying rule-based intelligence
    combined with pattern recognition.

    Storage: Redis-backed for persistence across restarts and workers.
    Key: ai:recommendations:store (JSON dict of id → Recommendation.to_dict())
    TTL: 7 days (recommendations auto-expire if not refreshed)
    """

    _REDIS_KEY = "ai:recommendations:store"
    _REDIS_TTL = 86400 * 7  # 7 days

    def __init__(self) -> None:
        # In-memory fallback (used if Redis unavailable)
        self._recommendations: dict[str, Recommendation] = {}
        self._patterns: list[dict[str, Any]] = []

    # ------------------------------------------------------------------
    # Redis persistence helpers
    # ------------------------------------------------------------------

    async def _load_from_redis(self) -> dict[str, Recommendation]:
        """Load recommendations from Redis into local dict. Falls back to in-memory."""
        try:
            from app.core.cache import cache

            raw = await cache.get(self._REDIS_KEY)
            if not raw:
                return {}

            store: dict[str, dict] = raw if isinstance(raw, dict) else {}
            result: dict[str, Recommendation] = {}
            for rec_id, rec_data in store.items():
                try:
                    result[rec_id] = self._from_dict(rec_data)
                except Exception:
                    logger.warning("recommendation.entry_corrupted", rec_id=rec_id)
                    continue  # Skip corrupted entries
            return result
        except Exception as e:
            logger.warning("recommendations.redis_load_failed", error=str(e))
            return self._recommendations

    async def _save_to_redis(self, recommendations: dict[str, Recommendation]) -> None:
        """Persist recommendations to Redis. Falls back to in-memory gracefully."""
        try:
            from app.core.cache import cache

            store = {rec_id: rec.to_dict() for rec_id, rec in recommendations.items()}
            await cache.set(self._REDIS_KEY, store, ttl=self._REDIS_TTL)
            # Also update local cache
            self._recommendations = recommendations
        except Exception as e:
            logger.warning("recommendations.redis_save_failed", error=str(e))
            # Fall back to in-memory
            self._recommendations = recommendations

    def _from_dict(self, data: dict[str, Any]) -> Recommendation:
        """Reconstruct a Recommendation from its serialized dict."""
        steps = [
            ActionStep(
                order=s.get("order", 0),
                action=s.get("action", ""),
                details=s.get("details", ""),
                automated=s.get("automated", False),
                command=s.get("command"),
            )
            for s in data.get("action_steps", [])
        ]
        return Recommendation(
            id=data["id"],
            category=RecommendationCategory(data["category"]),
            priority=RecommendationPriority(data["priority"]),
            title=data["title"],
            description=data["description"],
            rationale=data.get("rationale", ""),
            impact=data.get("impact", ""),
            confidence=data.get("confidence", 0.5),
            affected_entities=data.get("affected_entities", []),
            action_steps=steps,
            evidence=data.get("evidence", {}),
            created_at=datetime.fromisoformat(data["created_at"]),
            expires_at=(
                datetime.fromisoformat(data["expires_at"])
                if data.get("expires_at")
                else None
            ),
            status=RecommendationStatus(data.get("status", "new")),
        )

    async def generate_recommendations(
        self,
        context: RecommendationContext,
    ) -> list[Recommendation]:
        """
        Generate recommendations based on current context.

        Args:
            context: Current system state and recent events

        Returns:
            List of prioritized recommendations
        """
        recommendations: list[Recommendation] = []

        # 1. Security Recommendations
        security_recs = await self._analyze_security(context)
        recommendations.extend(security_recs)

        # 2. Performance Recommendations
        perf_recs = await self._analyze_performance(context)
        recommendations.extend(perf_recs)

        # 3. Capacity Recommendations
        capacity_recs = await self._analyze_capacity(context)
        recommendations.extend(capacity_recs)

        # 4. Maintenance Recommendations
        maint_recs = await self._analyze_maintenance(context)
        recommendations.extend(maint_recs)

        # 5. Optimization Recommendations
        opt_recs = await self._analyze_optimization(context)
        recommendations.extend(opt_recs)

        # Sort by priority and confidence
        recommendations.sort(
            key=lambda r: (
                self._priority_score(r.priority),
                -r.confidence,
            ),
        )

        # Merge with existing Redis store (keep existing + add new)
        existing = await self._load_from_redis()
        for rec in recommendations:
            existing[rec.id] = rec

        # Remove expired entries before saving
        now = datetime.now(UTC)
        existing = {
            k: v for k, v in existing.items() if not v.expires_at or v.expires_at > now
        }

        await self._save_to_redis(existing)

        logger.info(
            "recommendations.generated",
            count=len(recommendations),
            critical=len(
                [
                    r
                    for r in recommendations
                    if r.priority == RecommendationPriority.CRITICAL
                ],
            ),
        )

        return recommendations

    def _priority_score(self, priority: RecommendationPriority) -> int:
        """Convert priority to numeric score for sorting."""
        scores = {
            RecommendationPriority.CRITICAL: 0,
            RecommendationPriority.HIGH: 1,
            RecommendationPriority.MEDIUM: 2,
            RecommendationPriority.LOW: 3,
            RecommendationPriority.INFO: 4,
        }
        return scores.get(priority, 5)

    async def _analyze_security(
        self,
        context: RecommendationContext,
    ) -> list[Recommendation]:
        """Analyze security posture and generate recommendations."""
        recommendations = []

        # Check for auth storms
        auth_anomalies = [
            a
            for a in context.anomalies
            if a.get("type") in ("auth_storm", "brute_force", "auth_failure")
        ]

        if len(auth_anomalies) >= 3:
            affected = list({a.get("affected_entity") for a in auth_anomalies})
            recommendations.append(
                Recommendation(
                    id=str(uuid4()),
                    category=RecommendationCategory.SECURITY,
                    priority=RecommendationPriority.CRITICAL,
                    title="Authentication Attack Detected",
                    description=f"Multiple authentication anomalies detected from {len(affected)} sources",
                    rationale="Pattern indicates possible brute force or credential stuffing attack",
                    impact="Continued attack may compromise user accounts and system integrity",
                    confidence=0.92,
                    affected_entities=affected[:10],
                    action_steps=[
                        ActionStep(
                            order=1,
                            action="Review failed authentication logs",
                            details="Check /var/log/freeradius/radius.log for patterns",
                            automated=False,
                        ),
                        ActionStep(
                            order=2,
                            action="Block suspicious IP addresses",
                            details="Add source IPs to firewall blocklist",
                            automated=True,
                            api_endpoint="/api/v1/firewall/block",
                        ),
                        ActionStep(
                            order=3,
                            action="Enable enhanced monitoring",
                            details="Increase logging verbosity for authentication events",
                            automated=True,
                        ),
                        ActionStep(
                            order=4,
                            action="Notify security team",
                            details="Escalate to security operations if attack persists",
                            automated=False,
                        ),
                    ],
                    evidence={
                        "anomaly_count": len(auth_anomalies),
                        "affected_sources": affected,
                        "time_window": "15 minutes",
                    },
                    created_at=datetime.now(UTC),
                    expires_at=datetime.now(UTC) + timedelta(hours=4),
                ),
            )

        # Check for port scan activity
        scan_anomalies = [
            a
            for a in context.anomalies
            if a.get("type") in ("port_scan", "network_scan")
        ]

        if scan_anomalies:
            recommendations.append(
                Recommendation(
                    id=str(uuid4()),
                    category=RecommendationCategory.SECURITY,
                    priority=RecommendationPriority.HIGH,
                    title="Network Reconnaissance Detected",
                    description="Port scanning activity detected on network",
                    rationale="Scanning often precedes targeted attacks",
                    impact="Attackers may discover vulnerable services",
                    confidence=0.85,
                    affected_entities=[
                        a.get("affected_entity") for a in scan_anomalies[:5]
                    ],
                    action_steps=[
                        ActionStep(
                            order=1,
                            action="Identify scan source",
                            details="Trace source IP and determine if internal or external",
                            automated=False,
                        ),
                        ActionStep(
                            order=2,
                            action="Review exposed services",
                            details="Audit services accessible from scanned segments",
                            automated=False,
                        ),
                    ],
                    evidence={
                        "scan_events": len(scan_anomalies),
                        "sources": [a.get("affected_entity") for a in scan_anomalies],
                    },
                    created_at=datetime.now(UTC),
                    expires_at=datetime.now(UTC) + timedelta(hours=8),
                ),
            )

        # Check network health for security implications
        health = context.network_health
        health_score = health.get("score", 100)
        critical_health_threshold = 50

        if health_score < critical_health_threshold:
            recommendations.append(
                Recommendation(
                    id=str(uuid4()),
                    category=RecommendationCategory.SECURITY,
                    priority=RecommendationPriority.HIGH,
                    title="Network Health Degraded",
                    description=f"Network health score is {health_score}/100",
                    rationale=(
                        "Degraded network may mask ongoing attacks or "
                        "indicate compromise"
                    ),
                    impact=(
                        "Security monitoring effectiveness reduced during degradation"
                    ),
                    confidence=0.80,
                    affected_entities=health.get("degraded_services", [])[:10],
                    action_steps=[
                        ActionStep(
                            order=1,
                            action="Investigate root cause",
                            details="Review correlation events for underlying issues",
                            automated=False,
                        ),
                        ActionStep(
                            order=2,
                            action="Enable backup monitoring",
                            details="Activate secondary monitoring paths",
                            automated=True,
                        ),
                    ],
                    evidence={
                        "health_score": health_score,
                        "issues": health.get("critical_issues", 0),
                    },
                    created_at=datetime.now(UTC),
                ),
            )

        return recommendations

    async def _analyze_performance(
        self,
        context: RecommendationContext,
    ) -> list[Recommendation]:
        """Analyze performance metrics and generate recommendations."""
        recommendations = []

        # Check for latency spikes in correlations
        latency_events = [
            c
            for c in context.correlations
            if c.get("correlation_type") == "latency_spike"
        ]

        if latency_events:
            recommendations.append(
                Recommendation(
                    id=str(uuid4()),
                    category=RecommendationCategory.PERFORMANCE,
                    priority=RecommendationPriority.MEDIUM,
                    title="Network Latency Issues",
                    description=(
                        "Elevated latency detected across multiple network segments"
                    ),
                    rationale=(
                        "User experience may be degraded during high-latency periods"
                    ),
                    impact="Application performance and user productivity affected",
                    confidence=0.78,
                    affected_entities=[
                        e.get("affected_hosts", [])[:5] for e in latency_events
                    ],
                    action_steps=[
                        ActionStep(
                            order=1,
                            action="Check core switch utilization",
                            details=(
                                "Review CPU and memory on distribution/core switches"
                            ),
                            automated=False,
                        ),
                        ActionStep(
                            order=2,
                            action="Analyze traffic patterns",
                            details="Identify bandwidth-heavy applications or users",
                            automated=True,
                            api_endpoint="/api/v1/analytics/top-talkers",
                        ),
                        ActionStep(
                            order=3,
                            action="Review QoS policies",
                            details="Ensure critical traffic is prioritized",
                            automated=False,
                        ),
                    ],
                    evidence={"events": len(latency_events)},
                    created_at=datetime.now(UTC),
                ),
            )

        # Check for bandwidth saturation
        bw_events = [
            c
            for c in context.correlations
            if c.get("correlation_type") == "bandwidth_saturation"
        ]

        if bw_events:
            recommendations.append(
                Recommendation(
                    id=str(uuid4()),
                    category=RecommendationCategory.PERFORMANCE,
                    priority=RecommendationPriority.HIGH,
                    title="Bandwidth Saturation",
                    description="Network links approaching capacity limits",
                    rationale=(
                        "Saturated links cause packet loss and poor performance"
                    ),
                    impact="Service degradation and potential outages",
                    confidence=0.88,
                    affected_entities=[],
                    action_steps=[
                        ActionStep(
                            order=1,
                            action="Identify top consumers",
                            details="Find users/applications using most bandwidth",
                            automated=True,
                            api_endpoint="/api/v1/analytics/bandwidth/top",
                        ),
                        ActionStep(
                            order=2,
                            action="Apply rate limiting",
                            details="Temporarily limit non-critical traffic",
                            automated=True,
                            api_endpoint="/api/v1/policy/rate-limit",
                        ),
                        ActionStep(
                            order=3,
                            action="Plan capacity upgrade",
                            details="Evaluate link upgrade or traffic engineering",
                            automated=False,
                        ),
                    ],
                    evidence={"saturation_events": len(bw_events)},
                    created_at=datetime.now(UTC),
                ),
            )

        return recommendations

    async def _analyze_capacity(
        self,
        context: RecommendationContext,
    ) -> list[Recommendation]:
        """Analyze capacity forecasts and generate recommendations."""
        recommendations = []

        # Constants
        high_growth_threshold = 20
        critical_growth_threshold = 50

        for forecast in context.forecasts:
            metric_name = forecast.get("metric_name", "")
            trend = forecast.get("trend_percentage", 0)
            current = forecast.get("current_value", 0)
            predicted = forecast.get("predicted_value", 0)

            # High growth rate warnings
            if trend > high_growth_threshold and forecast.get("is_growth"):
                priority = (
                    RecommendationPriority.HIGH
                    if trend > critical_growth_threshold
                    else RecommendationPriority.MEDIUM
                )

                recommendations.append(
                    Recommendation(
                        id=str(uuid4()),
                        category=RecommendationCategory.CAPACITY,
                        priority=priority,
                        title=f"Rapid Growth: {metric_name}",
                        description=f"{metric_name} showing {trend:.1f}% growth trend",
                        rationale="Rapid growth may exceed current capacity",
                        impact=f"Current: {current}, Predicted: {predicted}",
                        confidence=0.75,
                        affected_entities=[metric_name],
                        action_steps=[
                            ActionStep(
                                order=1,
                                action="Review capacity headroom",
                                details=f"Ensure sufficient capacity for {metric_name}",
                                automated=False,
                            ),
                            ActionStep(
                                order=2,
                                action="Plan scaling",
                                details="Prepare infrastructure for growth",
                                automated=False,
                            ),
                        ],
                        evidence={
                            "current": current,
                            "predicted": predicted,
                            "growth_rate": trend,
                        },
                        created_at=datetime.now(UTC),
                        expires_at=datetime.now(UTC) + timedelta(days=7),
                    ),
                )

        return recommendations

    async def _analyze_maintenance(
        self,
        context: RecommendationContext,
    ) -> list[Recommendation]:
        """Analyze system state for maintenance recommendations."""
        recommendations = []

        # Check for device issues
        device_failures = [
            c
            for c in context.correlations
            if c.get("correlation_type") in ("device_failure", "cascade_failure")
        ]

        if device_failures:
            recommendations.append(
                Recommendation(
                    id=str(uuid4()),
                    category=RecommendationCategory.MAINTENANCE,
                    priority=RecommendationPriority.CRITICAL,
                    title="Device Failures Detected",
                    description=f"{len(device_failures)} device failure events detected",
                    rationale="Failed devices impact network availability",
                    impact="Service disruption for affected segments",
                    confidence=0.95,
                    affected_entities=[],
                    action_steps=[
                        ActionStep(
                            order=1,
                            action="Verify device status",
                            details="Physically check affected devices",
                            automated=False,
                        ),
                        ActionStep(
                            order=2,
                            action="Check redundancy paths",
                            details="Ensure failover is working",
                            automated=True,
                            command="show spanning-tree summary",
                        ),
                        ActionStep(
                            order=3,
                            action="Schedule replacement",
                            details="Plan hardware replacement if needed",
                            automated=False,
                        ),
                    ],
                    evidence={"failures": len(device_failures)},
                    created_at=datetime.now(UTC),
                ),
            )

        return recommendations

    async def _analyze_optimization(
        self,
        context: RecommendationContext,
    ) -> list[Recommendation]:
        """Analyze for optimization opportunities."""
        recommendations = []

        # If system is healthy, suggest optimizations
        health = context.network_health
        health_score = health.get("score", 0)
        health_threshold = 80
        anomaly_count_threshold = 3

        if (
            health_score > health_threshold
            and len(context.anomalies) < anomaly_count_threshold
        ):
            recommendations.append(
                Recommendation(
                    id="opt-firmware-check",
                    category=RecommendationCategory.MAINTENANCE,
                    priority=RecommendationPriority.LOW,
                    status=RecommendationStatus.NEW,
                    title="Routine Firmware Maintenance",
                    description=(
                        "System is stable. Good time to check for "
                        "non-critical firmware updates."
                    ),
                    rationale="Low-risk period for non-critical changes",
                    impact="Potential performance improvements",
                    confidence=0.9,
                    affected_entities=[],
                    action_steps=[
                        ActionStep(
                            order=1,
                            action="Review pending firmware updates",
                            details=(
                                "Apply device firmware updates during "
                                "maintenance window"
                            ),
                            automated=False,
                        ),
                        ActionStep(
                            order=2,
                            action="Clean up stale configurations",
                            details="Remove unused VLANs, ACLs, and user accounts",
                            automated=False,
                        ),
                        ActionStep(
                            order=3,
                            action="Optimize monitoring",
                            details="Review and tune alerting thresholds",
                            automated=False,
                        ),
                    ],
                    evidence={"health_score": health_score},
                    created_at=datetime.now(UTC),
                    expires_at=datetime.now(UTC) + timedelta(days=1),
                ),
            )

        return recommendations

    async def get_recommendations(
        self,
        category: RecommendationCategory | None = None,
        priority: RecommendationPriority | None = None,
        status: RecommendationStatus | None = None,
        limit: int | None = None,
    ) -> list[Recommendation]:
        """
        Get recommendations with optional filtering.

        Args:
            category: Filter by category
            priority: Filter by priority
            status: Filter by status
            limit: Maximum number of results

        Returns:
            Filtered list of recommendations
        """
        recs_dict = await self._load_from_redis()
        recs = list(recs_dict.values())

        # Apply filters
        if category:
            recs = [r for r in recs if r.category == category]
        if priority:
            recs = [r for r in recs if r.priority == priority]
        if status:
            recs = [r for r in recs if r.status == status]

        # Remove expired
        now = datetime.now(UTC)
        recs = [r for r in recs if not r.expires_at or r.expires_at > now]

        result = sorted(
            recs,
            key=lambda r: (self._priority_score(r.priority), -r.confidence),
        )

        # Apply limit if specified
        if limit and limit > 0:
            result = result[:limit]

        return result

    async def update_status(
        self,
        recommendation_id: str,
        status: RecommendationStatus,
        by_user: str,
    ) -> bool:
        """Update recommendation status in Redis store."""
        recs = await self._load_from_redis()
        if recommendation_id not in recs:
            return False

        recs[recommendation_id].status = status
        await self._save_to_redis(recs)
        logger.info(
            "recommendation.status_updated",
            id=recommendation_id,
            status=status.value,
            by=by_user,
        )
        return True

    async def dismiss_recommendation(
        self,
        recommendation_id: str,
        reason: str,
        by_user: str,
    ) -> bool:
        """Dismiss a recommendation with reason."""
        recs = await self._load_from_redis()
        if recommendation_id not in recs:
            return False

        recs[recommendation_id].status = RecommendationStatus.DISMISSED
        await self._save_to_redis(recs)
        logger.info(
            "recommendation.dismissed",
            id=recommendation_id,
            reason=reason,
            by=by_user,
        )
        return True


# Singleton instance
recommendation_engine = RecommendationEngine()
