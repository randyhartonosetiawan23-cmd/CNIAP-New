"""
Network Event Correlation Service
=================================
Cross-system correlation engine for actionable network insights.

This service correlates events from multiple sources:
- Zabbix (infrastructure monitoring)
- FreeRADIUS (authentication/accounting)
- Rust Engine (flow anomalies)
- Go Engine (SNMP/CoA events)

Produces correlated insights that are:
- Actionable (clear remediation steps)
- Contextual (related events grouped)
- Prioritized (severity-based ranking)
"""

from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from enum import StrEnum
from typing import Any
from uuid import UUID, uuid4

from structlog import get_logger

from app.domains.observability.services.zabbix_service import zabbix_service

logger = get_logger("service.correlation")


# =============================================================================
# ENUMS & TYPES
# =============================================================================


class EventSource(StrEnum):
    """Source system of the event."""

    ZABBIX = "zabbix"
    FREERADIUS = "freeradius"
    RUST_ENGINE = "rust_engine"
    GO_ENGINE = "go_engine"
    SYSTEM = "system"


class CorrelationSeverity(StrEnum):
    """Severity level of correlated event group."""

    CRITICAL = "critical"  # Service outage, requires immediate action
    HIGH = "high"  # Significant degradation
    MEDIUM = "medium"  # Noticeable impact
    LOW = "low"  # Minor issue
    INFO = "info"  # Informational only


class CorrelationType(StrEnum):
    """Type of correlation pattern detected."""

    NETWORK_DEGRADATION = "network_degradation"
    AUTH_STORM = "auth_storm"
    DEVICE_FAILURE = "device_failure"
    BANDWIDTH_SATURATION = "bandwidth_saturation"
    LATENCY_SPIKE = "latency_spike"
    PACKET_LOSS = "packet_loss"
    SECURITY_INCIDENT = "security_incident"
    CASCADE_FAILURE = "cascade_failure"
    ANOMALY_CLUSTER = "anomaly_cluster"


# =============================================================================
# DATA CLASSES
# =============================================================================


@dataclass
class RawEvent:
    """Raw event from any source system."""

    id: str
    source: EventSource
    timestamp: datetime
    event_type: str
    severity: int  # 0-5 scale (Zabbix compatible)
    host: str | None = None
    host_ip: str | None = None
    message: str = ""
    metadata: dict[str, Any] = field(default_factory=dict)


@dataclass
class CorrelatedEvent:
    """Group of correlated events with analysis."""

    id: UUID
    correlation_type: CorrelationType
    severity: CorrelationSeverity
    title: str
    description: str
    events: list[RawEvent]
    affected_hosts: list[str]
    affected_users: int
    root_cause: str | None
    recommendations: list[str]
    created_at: datetime
    updated_at: datetime
    acknowledged: bool = False
    resolved: bool = False

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary for API response."""
        return {
            "id": str(self.id),
            "correlation_type": self.correlation_type.value,
            "severity": self.severity.value,
            "title": self.title,
            "description": self.description,
            "event_count": len(self.events),
            "affected_hosts": self.affected_hosts,
            "affected_users": self.affected_users,
            "root_cause": self.root_cause,
            "recommendations": self.recommendations,
            "created_at": self.created_at.isoformat(),
            "updated_at": self.updated_at.isoformat(),
            "acknowledged": self.acknowledged,
            "resolved": self.resolved,
        }


@dataclass
class NetworkHealthSummary:
    """Overall network health assessment."""

    status: str  # healthy, degraded, critical
    score: float  # 0-100
    active_incidents: int
    critical_issues: int
    degraded_services: list[str]
    top_issues: list[CorrelatedEvent]
    recommendations: list[str]
    last_updated: datetime


# =============================================================================
# CORRELATION ENGINE
# =============================================================================


class NetworkCorrelationService:
    """
    Network Event Correlation Engine.

    Aggregates events from multiple monitoring systems and applies
    correlation rules to produce actionable insights.
    """

    # Time window for event correlation (events within this window are grouped)
    CORRELATION_WINDOW_MINUTES = 15

    # Thresholds for pattern detection
    AUTH_STORM_THRESHOLD = 50  # auth failures in 5 minutes
    LATENCY_SPIKE_THRESHOLD_MS = 500
    PACKET_LOSS_THRESHOLD_PERCENT = 5
    BANDWIDTH_UTILIZATION_THRESHOLD = 90

    def __init__(self) -> None:
        self._event_buffer: list[RawEvent] = []
        self._correlated_events: dict[UUID, CorrelatedEvent] = {}

    async def ingest_event(self, event: RawEvent) -> None:
        """
        Ingest a raw event into the correlation buffer.

        Args:
            event: Raw event from any source
        """
        self._event_buffer.append(event)

        # Trim old events
        cutoff = datetime.now(UTC) - timedelta(hours=1)
        self._event_buffer = [e for e in self._event_buffer if e.timestamp > cutoff]

        logger.debug(
            "event.ingested",
            source=event.source.value,
            event_type=event.event_type,
            host=event.host,
        )

    async def correlate_events(self) -> list[CorrelatedEvent]:
        """
        Run correlation analysis on buffered events.

        Returns:
            List of newly detected correlated event groups
        """
        new_correlations = []

        # Check for various correlation patterns
        if auth_storm := await self._detect_auth_storm():
            new_correlations.append(auth_storm)

        if latency_spike := await self._detect_latency_spike():
            new_correlations.append(latency_spike)

        if device_failures := await self._detect_device_failures():
            new_correlations.extend(device_failures)

        if bandwidth_issues := await self._detect_bandwidth_saturation():
            new_correlations.append(bandwidth_issues)

        # Store correlations and trigger remediation
        for corr in new_correlations:
            self._correlated_events[corr.id] = corr
            await self._trigger_remediation(corr)

        return new_correlations

    async def _trigger_remediation(self, correlation: CorrelatedEvent) -> None:
        """
        [AUTOMATION] Trigger automatic remediation based on correlation type.
        """
        if correlation.severity not in (
            CorrelationSeverity.HIGH,
            CorrelationSeverity.CRITICAL,
        ):
            return

        logger.info(
            "correlation.remediation.trigger",
            type=correlation.correlation_type,
            id=str(correlation.id),
        )

        try:
            if correlation.correlation_type == CorrelationType.AUTH_STORM:
                # Trigger XDP Block for the primary root cause IP
                if correlation.root_cause and "Top source: " in correlation.root_cause:
                    ip_to_block = correlation.root_cause.replace(
                        "Top source: ",
                        "",
                    ).split(" ")[0]

                    from app.domains.security.services.xdp_service import (
                        BlockReason,
                        xdp_service,
                    )

                    logger.warning(
                        "correlation.remediation.xdp_block",
                        ip=ip_to_block,
                        reason="auth_storm",
                    )
                    await xdp_service.block_ip(
                        ip_address=ip_to_block,
                        reason=BlockReason.BRUTE_FORCE,
                        duration_seconds=3600,  # Block for 1 hour
                        correlation_id=str(correlation.id),
                    )

            elif correlation.correlation_type == CorrelationType.SECURITY_INCIDENT:
                # Placeholder for other security remediation
                logger.info("correlation.remediation.security_incident_not_implemented")

        except Exception as e:
            logger.exception("correlation.remediation.failed", error=str(e))

    async def get_network_health(self) -> NetworkHealthSummary:
        """
        Get overall network health assessment.

        Returns:
            NetworkHealthSummary with current status
        """
        # Fetch current issues from Zabbix
        try:
            problems = await zabbix_service.get_problems(severity_min=2, limit=100)
        except Exception as e:
            logger.warning("zabbix.problems.fetch_failed", error=str(e))
            problems = []

        # Calculate health score
        critical_count = sum(1 for p in problems if int(p.get("severity", 0)) >= 4)
        high_count = sum(1 for p in problems if int(p.get("severity", 0)) == 3)

        # Score: 100 - (critical * 20) - (high * 5) - (others * 1)
        score = max(
            0,
            100
            - (critical_count * 20)
            - (high_count * 5)
            - (len(problems) - critical_count - high_count),
        )

        if score >= 90:
            status = "healthy"
        elif score >= 70:
            status = "degraded"
        else:
            status = "critical"

        # Get degraded services
        degraded = []
        for p in problems:
            host_info = p.get("hosts", [{}])[0]
            host_name = host_info.get("name", "Unknown")
            if host_name not in degraded:
                degraded.append(host_name)

        # Build recommendations
        recommendations = []
        if critical_count > 0:
            recommendations.append(
                f"Investigate {critical_count} critical alert(s) immediately",
            )
        if high_count > 0:
            recommendations.append(f"Review {high_count} high-severity issue(s)")
        if len(problems) > 10:
            recommendations.append("Consider bulk acknowledgment for recurring issues")

        # Get top issues
        top_issues = list(self._correlated_events.values())[:5]

        return NetworkHealthSummary(
            status=status,
            score=score,
            active_incidents=len(problems),
            critical_issues=critical_count,
            degraded_services=degraded[:10],
            top_issues=top_issues,
            recommendations=recommendations,
            last_updated=datetime.now(UTC),
        )

    async def get_correlated_events(
        self,
        severity: CorrelationSeverity | None = None,
        correlation_type: CorrelationType | None = None,
        include_resolved: bool = False,
    ) -> list[CorrelatedEvent]:
        """
        Get correlated events with optional filtering.

        Args:
            severity: Filter by severity
            correlation_type: Filter by type
            include_resolved: Include resolved events

        Returns:
            List of matching correlated events
        """
        events = list(self._correlated_events.values())

        if severity:
            events = [e for e in events if e.severity == severity]

        if correlation_type:
            events = [e for e in events if e.correlation_type == correlation_type]

        if not include_resolved:
            events = [e for e in events if not e.resolved]

        return sorted(events, key=lambda e: e.created_at, reverse=True)

    async def acknowledge_event(self, event_id: UUID, by_user: str) -> bool:
        """Acknowledge a correlated event."""
        if event_id in self._correlated_events:
            self._correlated_events[event_id].acknowledged = True
            logger.info("correlation.acknowledged", event_id=str(event_id), by=by_user)
            return True
        return False

    async def resolve_event(
        self,
        event_id: UUID,
        by_user: str,
        resolution: str,
    ) -> bool:
        """Mark a correlated event as resolved."""
        if event_id in self._correlated_events:
            event = self._correlated_events[event_id]
            event.resolved = True
            event.updated_at = datetime.now(UTC)
            logger.info(
                "correlation.resolved",
                event_id=str(event_id),
                by=by_user,
                resolution=resolution,
            )
            return True
        return False

    # =========================================================================
    # CORRELATION PATTERN DETECTORS
    # =========================================================================

    async def _detect_auth_storm(self) -> CorrelatedEvent | None:
        """Detect authentication storm (many auth failures in short time)."""
        window_start = datetime.now(UTC) - timedelta(minutes=5)

        auth_failures = [
            e
            for e in self._event_buffer
            if e.source == EventSource.FREERADIUS
            and e.event_type in ("auth_failure", "reject")
            and e.timestamp > window_start
        ]

        if len(auth_failures) < self.AUTH_STORM_THRESHOLD:
            return None

        # Group by source IP to find attack vectors
        sources: dict[str, int] = {}
        for e in auth_failures:
            src = e.host_ip or "unknown"
            sources[src] = sources.get(src, 0) + 1

        top_sources = sorted(sources.items(), key=lambda x: x[1], reverse=True)[:5]

        return CorrelatedEvent(
            id=uuid4(),
            correlation_type=CorrelationType.AUTH_STORM,
            severity=CorrelationSeverity.HIGH,
            title="Authentication Storm Detected",
            description=f"{len(auth_failures)} authentication failures in 5 minutes",
            events=auth_failures,
            affected_hosts=[s[0] for s in top_sources],
            affected_users=len(
                {
                    e.metadata.get("username")
                    for e in auth_failures
                    if e.metadata.get("username")
                },
            ),
            root_cause=(
                f"Top source: {top_sources[0][0]} ({top_sources[0][1]} failures)"
                if top_sources
                else None
            ),
            recommendations=[
                "Check for brute-force attack patterns",
                "Verify RADIUS client configurations",
                "Review recent password policy changes",
                "Consider temporary IP blocking if attack detected",
            ],
            created_at=datetime.now(UTC),
            updated_at=datetime.now(UTC),
        )

    async def _detect_latency_spike(self) -> CorrelatedEvent | None:
        """Detect network latency spikes across multiple hosts."""
        window_start = datetime.now(UTC) - timedelta(
            minutes=self.CORRELATION_WINDOW_MINUTES,
        )

        latency_events = [
            e
            for e in self._event_buffer
            if e.event_type == "high_latency" and e.timestamp > window_start
        ]

        if len(latency_events) < 3:  # Need at least 3 hosts affected
            return None

        affected_hosts = list({e.host for e in latency_events if e.host})
        avg_latency = sum(
            e.metadata.get("latency_ms", 0) for e in latency_events
        ) / len(latency_events)

        return CorrelatedEvent(
            id=uuid4(),
            correlation_type=CorrelationType.LATENCY_SPIKE,
            severity=(
                CorrelationSeverity.MEDIUM
                if avg_latency < 1000
                else CorrelationSeverity.HIGH
            ),
            title="Network Latency Spike",
            description=f"Average latency {avg_latency:.0f}ms across {len(affected_hosts)} hosts",
            events=latency_events,
            affected_hosts=affected_hosts,
            affected_users=0,  # Would need to calculate from sessions
            root_cause=None,  # Would need topology analysis
            recommendations=[
                "Check core switch/router CPU utilization",
                "Verify WAN link status and utilization",
                "Review QoS policies for congestion",
                "Check for broadcast storms or loops",
            ],
            created_at=datetime.now(UTC),
            updated_at=datetime.now(UTC),
        )

    async def _detect_device_failures(self) -> list[CorrelatedEvent]:
        """Detect device failures and potential cascade effects."""
        correlations = []
        window_start = datetime.now(UTC) - timedelta(
            minutes=self.CORRELATION_WINDOW_MINUTES,
        )

        # Get device-down events
        down_events = [
            e
            for e in self._event_buffer
            if e.event_type in ("host_down", "unreachable", "no_response")
            and e.timestamp > window_start
        ]

        if not down_events:
            return correlations

        # Group by potential root cause (same network segment)
        for event in down_events:
            # Check if this device being down affects others
            downstream = [
                e
                for e in down_events
                if e.host != event.host and e.timestamp > event.timestamp
            ]

            if len(downstream) >= 2:
                # Potential cascade failure
                correlations.append(
                    CorrelatedEvent(
                        id=uuid4(),
                        correlation_type=CorrelationType.CASCADE_FAILURE,
                        severity=CorrelationSeverity.CRITICAL,
                        title=f"Cascade Failure from {event.host}",
                        description=f"Device {event.host} failure caused {len(downstream)} downstream outages",
                        events=[event, *downstream],
                        affected_hosts=[event.host]
                        + [e.host for e in downstream if e.host],
                        affected_users=0,
                        root_cause=f"Primary failure: {event.host}",
                        recommendations=[
                            f"Prioritize recovery of {event.host}",
                            "Check redundancy paths",
                            "Verify spanning tree reconvergence",
                            "Review network topology for single points of failure",
                        ],
                        created_at=datetime.now(UTC),
                        updated_at=datetime.now(UTC),
                    ),
                )

        return correlations

    async def _detect_bandwidth_saturation(self) -> CorrelatedEvent | None:
        """Detect bandwidth saturation across links."""
        window_start = datetime.now(UTC) - timedelta(
            minutes=self.CORRELATION_WINDOW_MINUTES,
        )

        bw_events = [
            e
            for e in self._event_buffer
            if e.event_type in ("high_bandwidth", "interface_saturation")
            and e.timestamp > window_start
        ]

        if len(bw_events) < 2:
            return None

        affected = list({e.host for e in bw_events if e.host})
        avg_util = sum(e.metadata.get("utilization", 0) for e in bw_events) / len(
            bw_events,
        )

        return CorrelatedEvent(
            id=uuid4(),
            correlation_type=CorrelationType.BANDWIDTH_SATURATION,
            severity=(
                CorrelationSeverity.HIGH
                if avg_util > 95
                else CorrelationSeverity.MEDIUM
            ),
            title="Bandwidth Saturation Detected",
            description=f"Average {avg_util:.1f}% utilization on {len(affected)} interfaces",
            events=bw_events,
            affected_hosts=affected,
            affected_users=0,
            root_cause=None,
            recommendations=[
                "Identify top bandwidth consumers",
                "Check for unusual traffic patterns",
                "Consider traffic shaping or QoS adjustments",
                "Review capacity planning for affected links",
            ],
            created_at=datetime.now(UTC),
            updated_at=datetime.now(UTC),
        )

    # =========================================================================
    # INTEGRATION HELPERS
    # =========================================================================

    async def ingest_from_zabbix(self, problems: list[dict[str, Any]]) -> None:
        """Ingest Zabbix problems as raw events."""
        for p in problems:
            host_info = p.get("hosts", [{}])[0]
            event = RawEvent(
                id=p.get("eventid", str(uuid4())),
                source=EventSource.ZABBIX,
                timestamp=datetime.fromtimestamp(int(p.get("clock", 0)), tz=UTC),
                event_type=self._map_zabbix_event_type(p),
                severity=int(p.get("severity", 0)),
                host=host_info.get("name"),
                host_ip=host_info.get("host"),  # Often the IP for agent hosts
                message=p.get("name", ""),
                metadata={
                    "objectid": p.get("objectid"),
                    "acknowledged": p.get("acknowledged") == "1",
                    "suppressed": p.get("suppressed") == "1",
                },
            )
            await self.ingest_event(event)

    def _map_zabbix_event_type(self, problem: dict[str, Any]) -> str:
        """Map Zabbix problem to event type."""
        name = problem.get("name", "").lower()

        if "unreachable" in name or "down" in name:
            return "host_down"
        if "high cpu" in name or "cpu load" in name:
            return "high_cpu"
        if "memory" in name:
            return "high_memory"
        if "disk" in name:
            return "disk_issue"
        if "interface" in name and ("utilization" in name or "bandwidth" in name):
            return "high_bandwidth"
        if "latency" in name or "ping" in name:
            return "high_latency"
        if "packet loss" in name:
            return "packet_loss"

        return "generic_alert"

    async def sync_with_zabbix(self) -> int:
        """
        Sync current Zabbix problems into correlation engine.

        Returns:
            Number of events ingested
        """
        try:
            problems = await zabbix_service.get_problems(severity_min=2, limit=200)
            await self.ingest_from_zabbix(problems)
            return len(problems)
        except Exception as e:
            logger.exception("zabbix.sync.failed", error=str(e))
            return 0


# Singleton instance
correlation_service = NetworkCorrelationService()
