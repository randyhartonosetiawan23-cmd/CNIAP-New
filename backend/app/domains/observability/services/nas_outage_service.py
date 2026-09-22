"""
NAS Outage Audit & SLA Service — Phase 1
══════════════════════════════════════════════════════════════════════════════

Core business logic for the NAS Outage Audit feature:
  - Transition detection (poll Redis channels, detect state changes)
  - Incident lifecycle management (open/close/acknowledge/resolve)
  - Cause estimation (rule-based from signal patterns)
  - SLA calculation (per-period uptime/downtime/MTTR/MTBF)
  - Annotation audit trail
  - Service impact mapping

[2026-07-03] OpenCode
CHANGE  : Initial Phase 1 NAS Outage Audit service.
REASON  : Enable auditable downtime tracking, cause estimation, SLA calculation,
          and service impact mapping via backend polling of Redis canonical channels.
IMPACT  : New service consumed by background task and API endpoints.
REF     : Phase 1 — NAS Outage Audit & SLA
"""

# ============================================================
# CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-09-04] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Derive outage freshness from the shared NAS policy and normalize Rust SNMP failure fields.
# REASON      : A local ICMP aging threshold generated normal-cadence churn, while Rust failure payloads use is_snmp_active and telemetry_state.
# RISK        : Incorrect normalization could delay a real outage classification.
# MITIGATION  : Preserve explicit telemetry states, retain inactive/stale escalation, and cover policy/failure contracts with regressions.
# TESTING     : Focused NAS outage service tests.
# APPROVAL    : Pending repository review.
# REF         : NAS-OUTAGE-FRESHNESS-CONTRACT-2026-09-04
# ============================================================

# [DATE: 2026-09-04] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Remove dead imports and normalize outage-service lint violations.
# REASON  : The affected service had stale imports, legacy type syntax, and
#           incomplete exception diagnostics that blocked zero-warning checks.
# IMPACT  : Outage polling diagnostics, SLA service typing, and source hygiene.
# REF     : NAS-OUTAGE-RUFF-ZERO-2026-09-04

from __future__ import annotations

import hashlib
import json
from datetime import UTC, datetime, timedelta
from typing import Any

import structlog
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import cache
from app.domains.observability.models.monitoring_model import DeviceStatus
from app.domains.observability.models.nas_outage_model import (
    AnnotationAction,
    ImpactLevel,
    NasOutageAnnotation,
    NasOutageIncident,
    NasOutageServiceImpact,
    NasStatusEvent,
    OutageSeverity,
    OutageStatus,
    ServiceCatalog,
    ServiceNasDependency,
    TelemetryChannelState,
)
from app.domains.observability.schemas.nas_outage_schema import (
    CauseEstimate,
    DetectedTransition,
    NasSlaPeriodSummary,
    NasSlaResponse,
)
from app.domains.radius.models import Nas
from app.domains.radius.services.nas_freshness_policy import get_freshness_policy

logger = structlog.get_logger(__name__)


# ═══════════════════════════════════════════════════════════════════════════════
# CONSTANTS
# ═══════════════════════════════════════════════════════════════════════════════

# Redis channel key patterns (mirroring nas_service._canonical_channel_key)
REDIS_CHANNEL_PATTERN = "cniap:nas:{nas_id}:{signal}"

# Signal sources to poll (ordered by criticality)
SIGNAL_SOURCES: list[str] = ["icmp", "snmp", "radius", "flow", "dns"]

# Connectivity signals — used for outage open/close decisions.
# RADIUS, FLOW, DNS are event-driven (depend on actual traffic) and should
# NOT block outage closure when stale, as that is expected behavior.
CONNECTIVITY_SIGNALS: list[str] = ["icmp", "snmp"]

# Stale thresholds (seconds) — matches backend _sample_channel defaults
STALE_THRESHOLDS: dict[str, int] = {
    "icmp": 360,
    "snmp": 300,
    "radius": 600,
    "flow": 900,
    "dns": 1800,
}

# Default SLA target (international standard: 99.9%)
DEFAULT_SLA_TARGET_PCT: float = 99.9


# [DATE: 2026-07-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Clip outage intervals to the requested SLA period and query time.
# REASON  : SLA downtime must not include seconds outside the reporting window,
#           and active incidents must count through the end of the window.
# IMPACT  : NAS SLA response calculations only; no persistence or API schema change.
# REF     : Phase 5 — Outage/SLA validation
def _clip_incident_interval(incident: Any, since: datetime, now: datetime) -> int:
    """Return incident seconds that overlap the inclusive SLA calculation window."""
    opened_at = incident.opened_at
    closed_at = incident.closed_at or now

    if opened_at.tzinfo is None:
        opened_at = opened_at.replace(tzinfo=UTC)
    if closed_at.tzinfo is None:
        closed_at = closed_at.replace(tzinfo=UTC)
    if since.tzinfo is None:
        since = since.replace(tzinfo=UTC)
    if now.tzinfo is None:
        now = now.replace(tzinfo=UTC)

    overlap_start = max(opened_at, since)
    overlap_end = min(closed_at, now)
    if overlap_end <= overlap_start:
        return 0
    return int((overlap_end - overlap_start).total_seconds())


# ═══════════════════════════════════════════════════════════════════════════════
# HELPERS
# ═══════════════════════════════════════════════════════════════════════════════


def _compute_fingerprint(
    nas_id: int,
    signal: str,
    prev_state: str,
    new_state: str,
    observed_at: datetime,
) -> str:
    """Compute a deterministic SHA-256 fingerprint for deduplication."""
    raw = f"{nas_id}|{signal}|{prev_state}|{new_state}|{observed_at.isoformat()}"
    return hashlib.sha256(raw.encode()).hexdigest()


def _stale_after_seconds(signal: str) -> int:
    """Return the canonical freshness window, with a legacy-only fallback."""
    threshold = get_freshness_policy().get_threshold(signal)
    if threshold is not None:
        return threshold.stale_after_seconds
    return STALE_THRESHOLDS.get(signal, 300)


def _derive_channel_state(
    raw: dict[str, Any] | None,
    signal: str,
) -> tuple[str, str | None, float]:
    """Derive a normalized telemetry state from raw Redis data.

    Returns (state, reason_code, confidence).
    Matches the existing _sample_channel logic in nas_service.py.
    """
    if raw is None:
        return TelemetryChannelState.INACTIVE, "no_data", 0.7

    now = datetime.now(UTC)
    is_online = raw.get(
        "is_snmp_active" if signal == "snmp" else "is_online",
        raw.get("is_online", True),
    )
    last_seen_str = raw.get("last_seen") or raw.get("last_attempt_at")
    reason = raw.get("reason")
    state_from_raw = raw.get("state") or raw.get("telemetry_state")

    # If Redis already has a computed state, prefer it
    if state_from_raw and state_from_raw in (
        TelemetryChannelState.HEALTHY,
        TelemetryChannelState.DEGRADED,
        TelemetryChannelState.STALE,
        TelemetryChannelState.INACTIVE,
        TelemetryChannelState.UNKNOWN,
    ):
        return state_from_raw, reason, 0.9

    # Parse last_seen
    last_seen: datetime | None = None
    if last_seen_str:
        try:
            last_seen = datetime.fromisoformat(last_seen_str.replace("Z", "+00:00"))
        except Exception as exc:
            if not isinstance(exc, (ValueError, TypeError)):
                raise
            last_seen = None

    if not is_online:
        return TelemetryChannelState.INACTIVE, reason or "offline", 0.8

    if last_seen is None:
        return TelemetryChannelState.UNKNOWN, "never_seen", 0.5

    # Check staleness
    stale_after = _stale_after_seconds(signal)
    age_seconds = (now - last_seen).total_seconds()

    if age_seconds < stale_after:
        return TelemetryChannelState.HEALTHY, reason, 0.95
    if age_seconds < stale_after * 3:
        return TelemetryChannelState.STALE, reason or "stale", 0.7
    return TelemetryChannelState.INACTIVE, reason or "inactive", 0.9


# ═══════════════════════════════════════════════════════════════════════════════
# TRANSITION DETECTOR
# ═══════════════════════════════════════════════════════════════════════════════


class TransitionDetector:
    """Polls Redis canonical channels and detects state transitions."""

    async def poll_signal(
        self,
        nas_id: int,
        signal: str,
        session: AsyncSession,
    ) -> list[DetectedTransition]:
        """Poll a single Redis channel for a NAS and detect transitions.

        Returns a list of detected transitions (usually 0 or 1).
        """
        channel_key = REDIS_CHANNEL_PATTERN.format(nas_id=nas_id, signal=signal)

        raw_data = await cache.get(channel_key, db_index=0)

        raw_dict: dict[str, Any] | None = None
        if raw_data is not None:
            if isinstance(raw_data, dict):
                raw_dict = raw_data
            elif isinstance(raw_data, str):
                try:
                    raw_dict = json.loads(raw_data)
                except Exception as exc:
                    if not isinstance(exc, (json.JSONDecodeError, TypeError)):
                        raise
                    raw_dict = None

        new_state, reason, confidence = _derive_channel_state(raw_dict, signal)
        observed_at = datetime.now(UTC)

        # Load last known state from DB
        last_event = await self._get_latest_event(nas_id, signal, session)

        prev_state = (
            last_event.new_state if last_event else TelemetryChannelState.UNKNOWN
        )

        # Skip if no meaningful transition
        if prev_state == new_state:
            return []

        # Skip initial "unknown -> healthy" when no history exists (first poll)
        if (
            prev_state == TelemetryChannelState.UNKNOWN
            and new_state == TelemetryChannelState.HEALTHY
        ):
            # Still record it as baseline
            await self._record_event(
                nas_id,
                signal,
                prev_state,
                new_state,
                observed_at,
                reason,
                confidence,
                raw_dict or {},
                session,
            )
            return []

        transition = DetectedTransition(
            nas_id=nas_id,
            signal_source=signal,
            previous_state=prev_state,
            new_state=new_state,
            observed_at=observed_at,
            reason_code=reason,
            confidence=confidence,
            evidence={
                "raw_channel_data": raw_dict,
                "channel_key": channel_key,
            },
        )
        return [transition]

    async def poll_all_signals(
        self,
        nas_id: int,
        session: AsyncSession,
    ) -> list[DetectedTransition]:
        """Poll all signal channels for a single NAS."""
        all_transitions: list[DetectedTransition] = []
        for signal in SIGNAL_SOURCES:
            try:
                transitions = await self.poll_signal(nas_id, signal, session)
                all_transitions.extend(transitions)
            except Exception as exc:
                logger.exception(
                    "nas_outage.poll_signal_error",
                    nas_id=nas_id,
                    signal=signal,
                    error=str(exc),
                )
        return all_transitions

    async def record_transitions(
        self,
        transitions: list[DetectedTransition],
        session: AsyncSession,
    ) -> list[NasStatusEvent]:
        """Persist detected transitions as immutable status events."""
        events: list[NasStatusEvent] = []
        for t in transitions:
            fingerprint = _compute_fingerprint(
                t.nas_id,
                t.signal_source,
                t.previous_state,
                t.new_state,
                t.observed_at,
            )

            # Check for duplicate
            existing = await session.execute(
                select(NasStatusEvent).where(
                    NasStatusEvent.event_fingerprint == fingerprint,
                ),
            )
            if existing.scalars().first():
                logger.debug("nas_outage.duplicate_event", fingerprint=fingerprint)
                continue

            event = NasStatusEvent(
                nas_id=t.nas_id,
                signal_source=t.signal_source,
                previous_state=t.previous_state,
                new_state=t.new_state,
                observed_at=t.observed_at,
                reason_code=t.reason_code,
                confidence=t.confidence,
                evidence_json=t.evidence,
                event_fingerprint=fingerprint,
            )
            session.add(event)
            events.append(event)

        if events:
            await session.commit()
            for e in events:
                await session.refresh(e)

        return events

    async def _get_latest_event(
        self,
        nas_id: int,
        signal: str,
        session: AsyncSession,
    ) -> NasStatusEvent | None:
        """Get the most recent status event for a NAS+signal combo."""
        result = await session.execute(
            select(NasStatusEvent)
            .where(
                NasStatusEvent.nas_id == nas_id,
                NasStatusEvent.signal_source == signal,
            )
            .order_by(NasStatusEvent.observed_at.desc())
            .limit(1),
        )
        return result.scalars().first()

    async def _record_event(
        self,
        nas_id: int,
        signal: str,
        prev_state: str,
        new_state: str,
        observed_at: datetime,
        reason: str | None,
        confidence: float,
        evidence: dict[str, Any],
        session: AsyncSession,
    ) -> None:
        """Record a status event (used for baseline)."""
        fingerprint = _compute_fingerprint(
            nas_id,
            signal,
            prev_state,
            new_state,
            observed_at,
        )
        event = NasStatusEvent(
            nas_id=nas_id,
            signal_source=signal,
            previous_state=prev_state,
            new_state=new_state,
            observed_at=observed_at,
            reason_code=reason,
            confidence=confidence,
            evidence_json=evidence,
            event_fingerprint=fingerprint,
        )
        session.add(event)
        await session.commit()


# ═══════════════════════════════════════════════════════════════════════════════
# CAUSE ESTIMATOR
# ═══════════════════════════════════════════════════════════════════════════════


class CauseEstimator:
    """Rule-based cause estimation from signal state patterns.

    Uses labels like "estimated_cause" + "cause_confidence" rather than
    claiming root cause. Based on multi-signal correlation.
    """

    def estimate(
        self,
        transitions: list[DetectedTransition],
        current_states: dict[str, str],
    ) -> CauseEstimate:
        """Estimate the likely cause of an outage based on signal patterns.

        Args:
            transitions: Detected transitions that triggered the outage.
            current_states: Current state per signal source.

        Returns:
            CauseEstimate with estimated cause, confidence, and reasoning.
        """
        # Collect unhealthy signals
        unhealthy = {
            sig: state
            for sig, state in current_states.items()
            if state
            in (
                TelemetryChannelState.INACTIVE,
                TelemetryChannelState.STALE,
                TelemetryChannelState.UNKNOWN,
            )
        }

        all_signals_down = len(unhealthy) >= 4
        icmp_down = current_states.get("icmp") in (
            TelemetryChannelState.INACTIVE,
            TelemetryChannelState.STALE,
        )
        snmp_down = current_states.get("snmp") in (
            TelemetryChannelState.INACTIVE,
            TelemetryChannelState.STALE,
        )
        radius_down = current_states.get("radius") in (
            TelemetryChannelState.INACTIVE,
            TelemetryChannelState.STALE,
        )
        flow_down = current_states.get("flow") in (
            TelemetryChannelState.INACTIVE,
            TelemetryChannelState.STALE,
        )
        dns_down = current_states.get("dns") in (
            TelemetryChannelState.INACTIVE,
            TelemetryChannelState.STALE,
        )

        evidence_sources: list[str] = []

        # Rule 1: All signals down → device unreachable (power/network path)
        if all_signals_down and icmp_down:
            evidence_sources.extend(["icmp", "snmp", "radius", "flow", "dns"])
            return CauseEstimate(
                estimated_cause="Device unreachable — possible power outage or network path failure",
                confidence=0.85,
                evidence_sources=evidence_sources,
                reasoning="All monitored signals are down including ICMP. "
                "Indicates complete device-level loss of connectivity.",
            )

        # Rule 2: ICMP healthy, SNMP down → SNMP credential/poller issue
        if not icmp_down and snmp_down:
            evidence_sources.append("snmp")
            if radius_down:
                evidence_sources.append("radius")
            cause = CauseEstimate(
                estimated_cause="SNMP polling failure — possible credential or SNMP service issue",
                confidence=0.75,
                evidence_sources=evidence_sources,
                reasoning="ICMP reachable but SNMP is down. "
                "Suggesting SNMP agent or credential problem, not device-level outage.",
            )
            cause.confidence = 0.7 if radius_down else 0.75
            return cause

        # Rule 3: ICMP healthy, RADIUS down → RADIUS path issue
        if not icmp_down and radius_down and not snmp_down:
            evidence_sources.extend(["radius"])
            return CauseEstimate(
                estimated_cause="RADIUS communication issue — possible RADIUS service or filtering problem",
                confidence=0.7,
                evidence_sources=evidence_sources,
                reasoning="ICMP and SNMP healthy, but RADIUS is down. "
                "RADIUS accounting or authentication path may be affected.",
            )

        # Rule 4: Flow/DNS stale only → exporter/log ingestion issue
        if not icmp_down and not snmp_down and not radius_down:
            if flow_down or dns_down:
                evidence_sources.extend(
                    [
                        s
                        for s in ["flow", "dns"]
                        if current_states.get(s)
                        in (
                            TelemetryChannelState.STALE,
                            TelemetryChannelState.INACTIVE,
                        )
                    ],
                )
                return CauseEstimate(
                    estimated_cause="Flow/DNS telemetry ingestion issue — possible exporter or pipeline problem",
                    confidence=0.65,
                    evidence_sources=evidence_sources,
                    reasoning="Core signals (ICMP, SNMP, RADIUS) are healthy. "
                    "Only flow/dns telemetry is stale, indicating exporter or pipeline issue.",
                )

        # Rule 5: Fallback — partial degradation
        if unhealthy:
            evidence_sources = list(unhealthy.keys())
            return CauseEstimate(
                estimated_cause="Partial signal degradation — multiple channels affected",
                confidence=0.5,
                evidence_sources=evidence_sources,
                reasoning=f"Unhealthy signals: {', '.join(unhealthy.keys())}. "
                "No clear single-cause pattern detected.",
            )

        return CauseEstimate(
            estimated_cause="No cause estimated — all signals healthy",
            confidence=0.0,
            evidence_sources=[],
            reasoning="All signal channels are in healthy state.",
        )


# ═══════════════════════════════════════════════════════════════════════════════
# INCIDENT MANAGER
# ═══════════════════════════════════════════════════════════════════════════════


class IncidentManager:
    """Manages the lifecycle of outage incidents."""

    def __init__(self) -> None:
        self.cause_estimator = CauseEstimator()

    async def open_or_update_incident(
        self,
        nas_id: int,
        transitions: list[DetectedTransition],
        current_states: dict[str, str],
        session: AsyncSession,
    ) -> NasOutageIncident | None:
        """Open a new incident or update an existing open one.

        Called when a transition to an unhealthy state is detected.
        """
        # Check for existing open incident
        open_incident = await self._get_open_incident(nas_id, session)

        if open_incident:
            return await self._update_incident(
                open_incident,
                transitions,
                current_states,
                session,
            )

        return await self._create_incident(nas_id, transitions, current_states, session)

    # ============================================================
    # CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
    # ============================================================
    # [DATE: 2026-09-05] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE      : Persist outage state transitions and their audit entries in
    #               one transaction, and store one elapsed SLA duration per incident.
    # REASON      : A close/resolve action double-counted SLA impact and a commit
    #               before its annotation could leave non-auditable state.
    # RISK        : Historical SLA data is not corrected by this forward-only fix.
    # MITIGATION  : Restore the pre-change file backup; review any separate data
    #               correction before it is executed against shared data.
    # TESTING     : Focused regression tests cover close, acknowledge, resolve,
    #               and override lifecycle integrity.
    # APPROVAL    : Pending repository review.
    # REF         : NAS-DETAIL-SLA-AUDIT-INTEGRITY-2026-09-05
    # ============================================================
    async def close_incident(
        self,
        nas_id: int,
        transitions: list[DetectedTransition],
        current_states: dict[str, str],
        session: AsyncSession,
        annotation: str = "All signals recovered",
    ) -> NasOutageIncident | None:
        """Close an open incident when all signals have recovered."""
        open_incident = await self._get_open_incident(nas_id, session)
        if not open_incident:
            return None

        now = datetime.now(UTC)
        duration = int((now - open_incident.opened_at).total_seconds())

        open_incident.status = OutageStatus.CLOSED
        open_incident.closed_at = now
        open_incident.duration_seconds = duration
        open_incident.updated_at = now

        # SLA impact represents this incident's elapsed outage, not a running
        # total across successive updates to the same incident.
        open_incident.sla_impact_seconds = duration

        # Record recovery cause estimate
        estimate = self.cause_estimator.estimate(transitions, current_states)
        if estimate.confidence > 0:
            open_incident.estimated_cause = estimate.estimated_cause
            open_incident.cause_confidence = estimate.confidence

        session.add(open_incident)
        await self._add_annotation(
            open_incident.id,
            AnnotationAction.RESOLVED,
            annotation,
            "system",
            session,
            commit=False,
        )
        await session.commit()
        await session.refresh(open_incident)

        return open_incident

    async def acknowledge_incident(
        self,
        outage_id: int,
        annotation: str,
        created_by: str,
        session: AsyncSession,
    ) -> NasOutageIncident | None:
        """Mark an open incident as acknowledged by an admin."""
        incident = await self._get_incident(outage_id, session)
        if not incident or incident.status != OutageStatus.OPEN:
            return None

        prev_status = incident.status
        incident.status = OutageStatus.ACKNOWLEDGED
        incident.updated_at = datetime.now(UTC)
        session.add(incident)
        await self._add_annotation(
            outage_id,
            AnnotationAction.ACKNOWLEDGED,
            annotation,
            created_by,
            session,
            previous_value=prev_status,
            new_value=OutageStatus.ACKNOWLEDGED,
            commit=False,
        )
        await session.commit()
        await session.refresh(incident)
        return incident

    async def resolve_incident(
        self,
        outage_id: int,
        annotation: str,
        created_by: str,
        estimated_cause: str | None = None,
        cause_confidence: float | None = None,
        session: AsyncSession = None,
        commit: bool = True,
    ) -> NasOutageIncident | None:
        """Manually resolve an outage incident."""
        incident = await self._get_incident(outage_id, session)
        if not incident or incident.status not in (
            OutageStatus.OPEN,
            OutageStatus.ACKNOWLEDGED,
        ):
            return None

        now = datetime.now(UTC)
        prev_status = incident.status
        prev_cause = incident.estimated_cause

        incident.status = OutageStatus.CLOSED
        incident.closed_at = now
        incident.updated_at = now

        if incident.opened_at:
            incident.duration_seconds = int((now - incident.opened_at).total_seconds())
            incident.sla_impact_seconds = incident.duration_seconds

        if estimated_cause:
            incident.estimated_cause = estimated_cause
            incident.cause_confidence = cause_confidence

        session.add(incident)
        await self._add_annotation(
            outage_id,
            AnnotationAction.RESOLVED,
            annotation,
            created_by,
            session,
            previous_value=prev_cause or prev_status,
            new_value=estimated_cause or OutageStatus.CLOSED,
            commit=False,
        )
        if commit:
            await session.commit()
            await session.refresh(incident)
        return incident

    async def override_field(
        self,
        outage_id: int,
        field: str,
        new_value: str,
        annotation: str,
        created_by: str,
        session: AsyncSession,
    ) -> NasOutageIncident | None:
        """Override a field on an incident (cause or severity)."""
        incident = await self._get_incident(outage_id, session)
        if not incident:
            return None

        prev_value: str | None = None
        if field == "estimated_cause":
            prev_value = incident.estimated_cause
            incident.estimated_cause = new_value
            incident.cause_confidence = 1.0  # Manual override = high confidence
        elif field == "severity":
            prev_value = incident.severity
            incident.severity = new_value
        else:
            return None

        incident.updated_at = datetime.now(UTC)
        session.add(incident)
        action = (
            AnnotationAction.OVERRIDE_CAUSE
            if field == "estimated_cause"
            else AnnotationAction.OVERRIDE_SEVERITY
        )
        await self._add_annotation(
            outage_id,
            action,
            annotation,
            created_by,
            session,
            previous_value=prev_value,
            new_value=new_value,
            commit=False,
        )
        await session.commit()
        await session.refresh(incident)
        return incident

    async def add_annotation(
        self,
        outage_id: int,
        annotation: str,
        created_by: str,
        session: AsyncSession,
    ) -> NasOutageAnnotation | None:
        """Add a free-form annotation to an outage."""
        incident = await self._get_incident(outage_id, session)
        if not incident:
            return None
        return await self._add_annotation(
            outage_id,
            AnnotationAction.ANNOTATED,
            annotation,
            created_by,
            session,
        )

    # ── Internal helpers ─────────────────────────────────────────────────────

    async def _get_open_incident(
        self,
        nas_id: int,
        session: AsyncSession,
    ) -> NasOutageIncident | None:
        result = await session.execute(
            select(NasOutageIncident)
            .where(
                NasOutageIncident.nas_id == nas_id,
                NasOutageIncident.status.in_(
                    [
                        OutageStatus.OPEN,
                        OutageStatus.ACKNOWLEDGED,
                    ],
                ),
            )
            .order_by(NasOutageIncident.opened_at.desc())
            .limit(1),
        )
        return result.scalars().first()

    async def _get_incident(
        self,
        outage_id: int,
        session: AsyncSession,
    ) -> NasOutageIncident | None:
        result = await session.execute(
            select(NasOutageIncident).where(NasOutageIncident.id == outage_id),
        )
        return result.scalars().first()

    async def _create_incident(
        self,
        nas_id: int,
        transitions: list[DetectedTransition],
        current_states: dict[str, str],
        session: AsyncSession,
    ) -> NasOutageIncident:
        """Create a new outage incident."""
        now = datetime.now(UTC)

        # Determine primary signal (the first one that transitioned to bad state)
        primary_signal = transitions[0].signal_source if transitions else "icmp"
        severity = (
            OutageSeverity.CRITICAL
            if current_states.get("icmp")
            in (
                TelemetryChannelState.INACTIVE,
                TelemetryChannelState.STALE,
            )
            else OutageSeverity.MAJOR
        )

        # Estimate cause
        estimate = self.cause_estimator.estimate(transitions, current_states)

        incident = NasOutageIncident(
            nas_id=nas_id,
            opened_at=now,
            status=OutageStatus.OPEN,
            severity=severity,
            primary_signal=primary_signal,
            estimated_cause=estimate.estimated_cause
            if estimate.confidence > 0
            else None,
            cause_confidence=estimate.confidence if estimate.confidence > 0 else None,
            evidence_json={
                "transitions": [t.model_dump() for t in transitions],
                "current_states": current_states,
                "cause_estimate": estimate.model_dump(),
            },
            maintenance_excluded_seconds=0,
        )
        session.add(incident)
        await session.flush()

        # Auto-annotate
        await self._add_annotation(
            incident.id,
            AnnotationAction.ANNOTATED,
            f"Outage auto-detected: {estimate.estimated_cause}",
            "system",
            session,
            commit=False,
        )
        await session.commit()
        await session.refresh(incident)

        return incident

    async def _update_incident(
        self,
        incident: NasOutageIncident,
        transitions: list[DetectedTransition],
        current_states: dict[str, str],
        session: AsyncSession,
    ) -> NasOutageIncident:
        """Update an existing open incident with new evidence."""
        now = datetime.now(UTC)
        incident.updated_at = now

        # Update duration
        incident.duration_seconds = int((now - incident.opened_at).total_seconds())
        incident.sla_impact_seconds = incident.duration_seconds

        # Re-estimate cause
        estimate = self.cause_estimator.estimate(transitions, current_states)
        if estimate.confidence > 0:
            incident.estimated_cause = estimate.estimated_cause
            incident.cause_confidence = estimate.confidence

        # Update evidence
        existing_evidence = incident.evidence_json or {}
        transitions_list = existing_evidence.get("transitions", [])
        transitions_list.extend(t.model_dump() for t in transitions)
        existing_evidence["transitions"] = transitions_list
        existing_evidence["current_states"] = current_states
        existing_evidence["cause_estimate"] = estimate.model_dump()
        incident.evidence_json = existing_evidence

        session.add(incident)
        await session.commit()
        await session.refresh(incident)
        return incident

    async def process_transition(
        self,
        nas_id: int,
        signal_source: str,
        previous_state: str,
        new_state: str,
        observed_at: datetime,
        reason_code: str,
        confidence: float,
        evidence: dict,
        session: AsyncSession,
    ) -> None:
        """Process a state transition from the NATS consumer.

        Routes to open/update/close based on the complete connectivity state.
        Called by nas_status_consumer._feed_outage_pipeline.
        """
        # ============================================================
        # CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
        # ============================================================
        # [DATE: 2026-09-03] [randyhartonosetiawan23@mhs.politala.ac.id]
        # CHANGE      : Correlate NATS transitions with all connectivity signals.
        # REASON      : A single event cannot determine device-level outage state.
        # RISK        : Incorrect correlation can create or prematurely close SLA incidents.
        # MITIGATION  : Reuse the persisted latest ICMP/SNMP state and existing lifecycle policy.
        # TESTING     : Regression tests cover telemetry-only degradation and recovery.
        # APPROVAL    : Pending repository review.
        # REF         : NAS-OUTAGE-TRANSITION-CORRELATION-2026-09-03
        # ============================================================
        # Build DetectedTransition

        prev_channel = (
            TelemetryChannelState(previous_state)
            if previous_state in [s.value for s in TelemetryChannelState]
            else TelemetryChannelState.UNKNOWN
        )
        new_channel = (
            TelemetryChannelState(new_state)
            if new_state in [s.value for s in TelemetryChannelState]
            else TelemetryChannelState.UNKNOWN
        )

        transition = DetectedTransition(
            nas_id=nas_id,
            signal_source=signal_source,
            previous_state=prev_channel,
            new_state=new_channel,
            observed_at=observed_at,
            reason_code=reason_code,
            confidence=confidence,
            evidence=evidence,
        )

        # Refresh every signal after the event was persisted.  Device-level
        # outage decisions must not infer connectivity from one event.
        current_states = await nas_outage_service._get_current_states(nas_id, session)

        # Require all connectivity signals to be unhealthy before opening an
        # outage.  RADIUS/FLOW/DNS are event-driven and do not decide device
        # availability.
        unhealthy_states = {
            TelemetryChannelState.INACTIVE.value,
            TelemetryChannelState.STALE.value,
            TelemetryChannelState.DEGRADED.value,
            TelemetryChannelState.UNKNOWN.value,
        }
        connectivity_unhealthy = all(
            current_states.get(signal, TelemetryChannelState.UNKNOWN)
            in unhealthy_states
            for signal in CONNECTIVITY_SIGNALS
        )

        if connectivity_unhealthy:
            # Open or update incident
            await self.open_or_update_incident(
                nas_id=nas_id,
                transitions=[transition],
                current_states=current_states,
                session=session,
            )
        else:
            # Close only when every connectivity signal has recovered.
            open_incident = await self._get_open_incident(nas_id, session)
            if open_incident and nas_outage_service._all_healthy(current_states):
                await self.close_incident(
                    nas_id=nas_id,
                    transitions=[transition],
                    current_states=current_states,
                    session=session,
                    annotation=f"Signal {signal_source} recovered: {reason_code}",
                )

    async def _add_annotation(
        self,
        outage_id: int,
        action: str,
        annotation: str,
        created_by: str,
        session: AsyncSession,
        previous_value: str | None = None,
        new_value: str | None = None,
        commit: bool = True,
    ) -> NasOutageAnnotation:
        record = NasOutageAnnotation(
            outage_id=outage_id,
            action=action,
            annotation=annotation,
            previous_value=previous_value,
            new_value=new_value,
            created_by=created_by,
        )
        session.add(record)
        if commit:
            await session.commit()
            await session.refresh(record)
        return record


# ═══════════════════════════════════════════════════════════════════════════════
# SLA CALCULATOR
# ═══════════════════════════════════════════════════════════════════════════════


class SlaCalculator:
    """Computes SLA metrics for a NAS device over specified time periods.

    Uses closed incidents to compute uptime/downtime/MTTR/MTBF.
    Maintenance time is always counted (per policy: maintenance tetap dihitung).
    """

    DEFAULT_SLA_TARGET: float = DEFAULT_SLA_TARGET_PCT

    async def get_nas_sla(
        self,
        nas_id: int,
        nasname: str,
        session: AsyncSession,
        sla_target: float = DEFAULT_SLA_TARGET,
    ) -> NasSlaResponse:
        """Compute SLA for standard periods (24h, 7d, 30d)."""
        now = datetime.now(UTC)
        periods = []

        for label, hours in [("24h", 24), ("7d", 168), ("30d", 720)]:
            since = now - timedelta(hours=hours)
            summary = await self._compute_period(
                nas_id,
                since,
                now,
                label,
                hours,
                sla_target,
                session,
            )
            periods.append(summary)

        return NasSlaResponse(
            nas_id=nas_id,
            nasname=nasname,
            sla_target_pct=sla_target,
            periods=periods,
        )

    async def get_bulk_nas_sla(
        self,
        nas_rows: list[tuple[int, str]],
        session: AsyncSession,
        sla_target: float = DEFAULT_SLA_TARGET,
    ) -> list[NasSlaResponse]:
        """Compute SLA for multiple NAS devices in a single pass.

        Uses a single SQL query for each period to avoid N+1.
        """
        # [DATE: 2026-09-04] [randyhartonosetiawan23@mhs.politala.ac.id]
        # CHANGE  : Batch incident reads by SLA period for the bulk endpoint.
        # REASON  : The previous implementation queried once per NAS and period.
        # IMPACT  : /radius/nas/sla/bulk query cardinality; response contract unchanged.
        # REF     : NAS-SLA-BULK-QUERY-CARDINALITY-2026-09-04
        now = datetime.now(UTC)
        nas_ids = [nas_id for nas_id, _ in nas_rows]

        if not nas_ids:
            return []

        periods_by_nas: dict[int, list[NasSlaPeriodSummary]] = {
            nas_id: [] for nas_id in nas_ids
        }

        for label, hours in [("24h", 24), ("7d", 168), ("30d", 720)]:
            since = now - timedelta(hours=hours)
            result = await session.execute(
                select(NasOutageIncident).where(
                    NasOutageIncident.nas_id.in_(nas_ids),
                    NasOutageIncident.status.in_(
                        [
                            OutageStatus.CLOSED,
                            OutageStatus.OPEN,
                            OutageStatus.ACKNOWLEDGED,
                            OutageStatus.MAINTENANCE,
                        ],
                    ),
                    NasOutageIncident.severity == OutageSeverity.CRITICAL,
                    NasOutageIncident.opened_at <= now,
                    or_(
                        NasOutageIncident.closed_at.is_(None),
                        NasOutageIncident.closed_at >= since,
                    ),
                ),
            )
            incidents_by_nas: dict[int, list[NasOutageIncident]] = {
                nas_id: [] for nas_id in nas_ids
            }
            for incident in result.scalars().all():
                incidents_by_nas.setdefault(incident.nas_id, []).append(incident)

            for nas_id in nas_ids:
                periods_by_nas[nas_id].append(
                    await self._compute_period(
                        nas_id,
                        since,
                        now,
                        label,
                        hours,
                        sla_target,
                        session,
                        incidents=incidents_by_nas[nas_id],
                    ),
                )

        results: list[NasSlaResponse] = []
        for nas_id, nasname in nas_rows:
            results.append(
                NasSlaResponse(
                    nas_id=nas_id,
                    nasname=nasname,
                    sla_target_pct=sla_target,
                    periods=periods_by_nas[nas_id],
                ),
            )

        return results

    async def _compute_period(
        self,
        nas_id: int,
        since: datetime,
        now: datetime,
        label: str,
        period_hours: int,
        sla_target: float,
        session: AsyncSession,
        incidents: list[NasOutageIncident] | None = None,
    ) -> NasSlaPeriodSummary:
        """Compute SLA for a single time period."""
        total_seconds = int((now - since).total_seconds())

        # [2026-07-06] [randyhartonosetiawan23@mhs.politala.ac.id]
        # CHANGE  : Limit SLA downtime to critical device-level outage incidents.
        # REASON  : SNMP/RADIUS monitoring degradations were being counted as NAS availability downtime, making all rows show the same 99.31% after a shared telemetry restart window.
        # IMPACT  : /radius/nas/{id}/sla and /radius/nas/sla/bulk availability math; incident audit records remain unchanged.
        # REF     : NAS-SLA-DEVICE-OUTAGE-ONLY-2026-07-06
        if incidents is None:
            result = await session.execute(
                select(NasOutageIncident).where(
                    NasOutageIncident.nas_id == nas_id,
                    NasOutageIncident.status.in_(
                        [
                            OutageStatus.CLOSED,
                            OutageStatus.OPEN,
                            OutageStatus.ACKNOWLEDGED,
                            OutageStatus.MAINTENANCE,
                        ],
                    ),
                    NasOutageIncident.severity == OutageSeverity.CRITICAL,
                    NasOutageIncident.opened_at <= now,
                    or_(
                        NasOutageIncident.closed_at.is_(None),
                        NasOutageIncident.closed_at >= since,
                    ),
                ),
            )
            incidents = result.scalars().all()
        incidents = incidents or []

        def _sla_duration_seconds(incident: NasOutageIncident) -> int | None:
            return (
                incident.duration_seconds
                if incident.duration_seconds is not None
                else incident.sla_impact_seconds
            )

        # Sum only the incident interval that overlaps this SLA period. Active
        # incidents are clipped at `now`, so the current outage affects uptime.
        total_downtime = sum(
            _clip_incident_interval(incident, since, now) for incident in incidents
        )

        # Count only device-level outages for availability SLA.
        outage_count = len(incidents)

        # Compute MTTR (mean time to repair = average duration of resolved device outages)
        mttr: float | None = None
        resolved = [
            inc
            for inc in incidents
            if inc.status == OutageStatus.CLOSED
            and _sla_duration_seconds(inc) is not None
        ]
        if resolved:
            mttr = sum(_sla_duration_seconds(inc) or 0 for inc in resolved) / len(
                resolved,
            )

        # Compute MTBF (mean time between failures)
        mtbf: float | None = None
        resolved_incidents = [
            inc
            for inc in incidents
            if inc.status == OutageStatus.CLOSED and inc.closed_at is not None
        ]
        if len(resolved_incidents) > 1:
            sorted_incidents = sorted(resolved_incidents, key=lambda x: x.opened_at)
            gaps: list[float] = []
            for i in range(1, len(sorted_incidents)):
                gap = (
                    sorted_incidents[i].opened_at - sorted_incidents[i - 1].closed_at
                ).total_seconds()
                if gap > 0:
                    gaps.append(gap)
            if gaps:
                mtbf = sum(gaps) / len(gaps)

        # Compute uptime percentage
        uptime_seconds = total_seconds - total_downtime
        uptime_pct = round(
            (uptime_seconds / total_seconds * 100) if total_seconds > 0 else 100.0,
            3,
        )

        return NasSlaPeriodSummary(
            period_label=label,
            period_hours=period_hours,
            total_downtime_seconds=total_downtime,
            total_downtime_hours=round(total_downtime / 3600, 2),
            uptime_percentage=uptime_pct,
            sla_target_pct=sla_target,
            sla_met=uptime_pct >= sla_target,
            outage_count=outage_count,
            total_outage_duration_seconds=total_downtime,
            mttr_seconds=mttr,
            mtbf_seconds=mtbf,
            maintenance_excluded_seconds=0,
        )

    async def get_overall_summary(
        self,
        session: AsyncSession,
    ) -> dict[str, Any]:
        """Get aggregated SLA summary across all NAS devices."""
        now = datetime.now(UTC)
        results: dict[str, Any] = {
            "total_nas": 0,
            "monitored_nas": 0,
            "within_sla_24h": 0,
            "within_sla_7d": 0,
            "within_sla_30d": 0,
            "breached_24h": 0,
            "breached_7d": 0,
            "breached_30d": 0,
            "overall_uptime_24h": 100.0,
            "overall_uptime_7d": 100.0,
            "overall_uptime_30d": 100.0,
            "sla_target_pct": self.DEFAULT_SLA_TARGET,
        }

        # ============================================================
        # CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
        # ============================================================
        # [DATE: 2026-09-21] [randyhartonosetiawan23@mhs.politala.ac.id]
        # CHANGE      : Scope aggregate SLA to active monitored NAS registry rows.
        # REASON      : Historical DeviceStatus rows inflated compliance totals after devices were disabled or deleted.
        # RISK        : Incorrect registry filtering could undercount enterprise SLA results.
        # MITIGATION  : Retain DeviceStatus as the projection while joining canonical NAS flags; covered by SQL regression.
        # TESTING     : Focused aggregate SLA regression and service suite.
        # APPROVAL    : Pending repository review; no deployment authorized.
        # REF         : NAS-SLA-ACTIVE-SCOPE-2026-09-21
        # ============================================================
        # DeviceStatus is a cache, not the inventory source of truth.
        dev_result = await session.execute(
            select(DeviceStatus)
            .join(Nas, DeviceStatus.nas_id == Nas.id)
            .where(
                Nas.is_deleted.is_(False),
                Nas.is_monitored.is_(True),
            )
            .distinct(DeviceStatus.nas_id),
        )
        monitored_nas = [d.nas_id for d in dev_result.scalars().all() if d.nas_id]
        results["total_nas"] = len(monitored_nas)
        results["monitored_nas"] = len(monitored_nas)

        if not monitored_nas:
            return results

        # Check SLA per NAS for each period
        sla_pass_24h = 0
        sla_pass_7d = 0
        sla_pass_30d = 0
        total_uptime_24h: list[float] = []
        total_uptime_7d: list[float] = []
        total_uptime_30d: list[float] = []

        for nas_id in monitored_nas:
            for label, hours, _pass_counter, uptime_list in [
                ("24h", 24, "24h", total_uptime_24h),
                ("7d", 168, "7d", total_uptime_7d),
                ("30d", 720, "30d", total_uptime_30d),
            ]:
                since = now - timedelta(hours=hours)
                summary = await self._compute_period(
                    nas_id,
                    since,
                    now,
                    label,
                    hours,
                    self.DEFAULT_SLA_TARGET,
                    session,
                )
                uptime_list.append(summary.uptime_percentage)
                if summary.sla_met:
                    if label == "24h":
                        sla_pass_24h += 1
                    elif label == "7d":
                        sla_pass_7d += 1
                    elif label == "30d":
                        sla_pass_30d += 1

        results["within_sla_24h"] = sla_pass_24h
        results["within_sla_7d"] = sla_pass_7d
        results["within_sla_30d"] = sla_pass_30d
        results["breached_24h"] = len(monitored_nas) - sla_pass_24h
        results["breached_7d"] = len(monitored_nas) - sla_pass_7d
        results["breached_30d"] = len(monitored_nas) - sla_pass_30d

        if total_uptime_24h:
            results["overall_uptime_24h"] = round(
                sum(total_uptime_24h) / len(total_uptime_24h),
                3,
            )
        if total_uptime_7d:
            results["overall_uptime_7d"] = round(
                sum(total_uptime_7d) / len(total_uptime_7d),
                3,
            )
        if total_uptime_30d:
            results["overall_uptime_30d"] = round(
                sum(total_uptime_30d) / len(total_uptime_30d),
                3,
            )

        return results


# ═══════════════════════════════════════════════════════════════════════════════
# SERVICE IMPACT MAPPER
# ═══════════════════════════════════════════════════════════════════════════════


class ServiceImpactMapper:
    """Maps NAS outages to business service impacts."""

    async def create_service_impacts(
        self,
        incident: NasOutageIncident,
        session: AsyncSession,
    ) -> list[NasOutageServiceImpact]:
        """Create service impact records for all services depending on the NAS."""
        result = await session.execute(
            select(ServiceNasDependency).where(
                ServiceNasDependency.nas_id == incident.nas_id,
            ),
        )
        deps = result.scalars().all()
        if not deps:
            return []

        impacts: list[NasOutageServiceImpact] = []
        for dep in deps:
            impact_level = (
                ImpactLevel.CRITICAL
                if dep.is_required and dep.dependency_type == "required"
                else ImpactLevel.HIGH
            )
            impact = NasOutageServiceImpact(
                outage_id=incident.id,
                service_id=dep.service_id,
                impact_level=impact_level,
                started_at=incident.opened_at,
            )
            session.add(impact)
            impacts.append(impact)

        if impacts:
            await session.commit()

        return impacts

    async def resolve_service_impacts(
        self,
        incident: NasOutageIncident,
        session: AsyncSession,
        commit: bool = True,
    ) -> None:
        """Mark all service impacts for a resolved outage as ended."""
        now = datetime.now(UTC)
        result = await session.execute(
            select(NasOutageServiceImpact).where(
                NasOutageServiceImpact.outage_id == incident.id,
                NasOutageServiceImpact.ended_at.is_(None),
            ),
        )
        impacts = result.scalars().all()
        for impact in impacts:
            impact.ended_at = now
            impact.duration_seconds = int((now - impact.started_at).total_seconds())
            session.add(impact)

        if impacts and commit:
            await session.commit()

    async def get_service_status(
        self,
        service_id: int,
        session: AsyncSession,
    ) -> dict[str, Any] | None:
        """Get current status of a service based on its NAS dependencies."""
        service = await session.get(ServiceCatalog, service_id)
        if not service:
            return None

        dep_result = await session.execute(
            select(ServiceNasDependency).where(
                ServiceNasDependency.service_id == service_id,
            ),
        )
        deps = dep_result.scalars().all()
        if not deps:
            return {
                "service_id": service_id,
                "service_name": service.name,
                "service_type": service.service_type,
                "criticality": service.criticality,
                "sla_target_pct": service.sla_target_pct,
                "overall_status": "healthy",
                "total_dependencies": 0,
                "healthy_dependencies": 0,
                "degraded_dependencies": 0,
                "down_dependencies": 0,
                "active_outages": 0,
            }

        nas_ids = [d.nas_id for d in deps]
        total = len(nas_ids)

        # Check active outages for these NAS devices
        outage_result = await session.execute(
            select(NasOutageIncident).where(
                NasOutageIncident.nas_id.in_(nas_ids),
                NasOutageIncident.status.in_(
                    [
                        OutageStatus.OPEN,
                        OutageStatus.ACKNOWLEDGED,
                    ],
                ),
            ),
        )
        active_outages = outage_result.scalars().all()
        outage_nas_ids = {o.nas_id for o in active_outages}

        down_count = len(outage_nas_ids)
        healthy_count = total - down_count

        # Determine overall status
        required_down = sum(
            1 for d in deps if d.nas_id in outage_nas_ids and d.is_required
        )
        if required_down > 0:
            overall = "down"
        elif down_count > 0:
            overall = "degraded"
        else:
            overall = "healthy"

        return {
            "service_id": service_id,
            "service_name": service.name,
            "service_type": service.service_type,
            "criticality": service.criticality,
            "sla_target_pct": service.sla_target_pct,
            "overall_status": overall,
            "total_dependencies": total,
            "healthy_dependencies": healthy_count,
            "degraded_dependencies": 0,
            "down_dependencies": down_count,
            "active_outages": len(active_outages),
        }


# ═══════════════════════════════════════════════════════════════════════════════
# MAIN SERVICE CLASS
# ═══════════════════════════════════════════════════════════════════════════════


class NasOutageService:
    """High-level facade for NAS Outage Audit operations."""

    def __init__(self) -> None:
        self.detector = TransitionDetector()
        self.incident_manager = IncidentManager()
        self.sla_calculator = SlaCalculator()
        self.impact_mapper = ServiceImpactMapper()

    # ============================================================
    # CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
    # ============================================================
    # [DATE: 2026-09-22] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE      : Close active NAS outage incidents and impacts during soft deletion.
    # REASON      : A deleted NAS is excluded from monitoring, so an open incident must end at deletion.
    # RISK        : Incorrect transaction handling could create an incomplete outage audit trail.
    # MITIGATION  : Keep closure and soft deletion in the caller's transaction; rollback the source change or image.
    # TESTING     : Regression test covers incident closure, SLA duration, and immutable annotation creation.
    # APPROVAL    : Pending repository review.
    # REF         : NAS-OUTAGE-CLOSE-ON-SOFT-DELETE-2026-09-22
    # ============================================================
    async def close_incidents_for_nas_deletion(
        self,
        nas_id: int,
        session: AsyncSession,
    ) -> int:
        """Close active outage records before the caller commits NAS deletion."""
        result = await session.execute(
            select(NasOutageIncident)
            .where(
                NasOutageIncident.nas_id == nas_id,
                NasOutageIncident.status.in_(
                    [OutageStatus.OPEN, OutageStatus.ACKNOWLEDGED],
                ),
            )
            .order_by(NasOutageIncident.opened_at.desc()),
        )
        incidents = result.scalars().all()
        closed_count = 0
        for incident in incidents:
            closed = await self.incident_manager.resolve_incident(
                outage_id=int(incident.id),
                annotation="NAS soft-deleted; outage incident automatically resolved",
                created_by="system",
                session=session,
                commit=False,
            )
            if closed:
                await self.impact_mapper.resolve_service_impacts(
                    closed,
                    session,
                    commit=False,
                )
                closed_count += 1
        return closed_count

    async def run_detection_cycle(
        self,
        nas_ids: list[int],
        session: AsyncSession,
    ) -> dict[str, Any]:
        """Run one full detection cycle for a list of NAS devices.

        Returns a summary of what happened.
        """
        summary: dict[str, Any] = {
            "nas_scanned": len(nas_ids),
            "transitions_detected": 0,
            "incidents_opened": 0,
            "incidents_updated": 0,
            "incidents_closed": 0,
            "errors": [],
        }

        for nas_id in nas_ids:
            try:
                result = await self._process_nas(nas_id, session)
                for key in result:
                    if key in summary:
                        summary[key] += result[key]
            except Exception as exc:
                logger.exception(
                    "nas_outage.detection_cycle_error",
                    nas_id=nas_id,
                    error=str(exc),
                )
                summary["errors"].append({"nas_id": nas_id, "error": str(exc)})

        return summary

    async def _process_nas(
        self,
        nas_id: int,
        session: AsyncSession,
    ) -> dict[str, Any]:
        """Process a single NAS: poll, detect, manage incidents."""
        result: dict[str, Any] = {
            "transitions_detected": 0,
            "incidents_opened": 0,
            "incidents_updated": 0,
            "incidents_closed": 0,
        }

        # Poll all signals
        transitions = await self.detector.poll_all_signals(nas_id, session)
        if not transitions:
            # No transitions detected — check if should close stale incident
            # [DATE: 2026-09-21] [randyhartonosetiawan23@mhs.politala.ac.id]
            # CHANGE  : Count a no-transition closure only when an incident was actually closed.
            # REASON  : Healthy NAS cycles reported false closures when close_incident returned None.
            # IMPACT  : Outage cycle summary and operational telemetry accuracy.
            # REF     : NAS-OUTAGE-CLOSURE-COUNTER-2026-09-21
            current_states = await self._get_current_states(nas_id, session)
            if self._all_healthy(current_states):
                incident = await self.incident_manager.close_incident(
                    nas_id,
                    [],
                    current_states,
                    session,
                    annotation="All signals healthy — no transition detected",
                )
                if incident:
                    result["incidents_closed"] = 1
            return result

        # Record transitions
        events = await self.detector.record_transitions(transitions, session)
        result["transitions_detected"] = len(events)

        # Get current states
        current_states = await self._get_current_states(nas_id, session)

        # Check if ALL CONNECTIVITY signals are unhealthy.
        # Require both ICMP AND SNMP to be unhealthy before opening an outage.
        # A single stale signal after a restart is a monitoring gap, not an outage.
        # RADIUS/FLOW/DNS are event-driven and don't factor into outage decisions.
        has_unhealthy = all(
            current_states.get(sig, TelemetryChannelState.UNKNOWN)
            in (
                TelemetryChannelState.INACTIVE,
                TelemetryChannelState.STALE,
                TelemetryChannelState.UNKNOWN,
            )
            for sig in CONNECTIVITY_SIGNALS
        )

        if has_unhealthy:
            # [DATE: 2026-09-22] [randyhartonosetiawan23@mhs.politala.ac.id]
            # CHANGE  : Capture incident existence before opening or updating it.
            # REASON  : A newly created open incident is otherwise indistinguishable
            #           from an existing incident after persistence.
            # IMPACT  : Detection-cycle opened/updated telemetry only.
            # REF     : NAS-OUTAGE-OPEN-COUNTER-2026-09-22
            existing_incident = await self.incident_manager._get_open_incident(
                nas_id,
                session,
            )
            incident = await self.incident_manager.open_or_update_incident(
                nas_id,
                transitions,
                current_states,
                session,
            )
            if incident:
                if incident.status in (OutageStatus.OPEN, OutageStatus.ACKNOWLEDGED):
                    result[
                        "incidents_updated"
                        if existing_incident is not None
                        else "incidents_opened"
                    ] = 1
                # Create service impacts if new incident
                if incident.duration_seconds is None or incident.duration_seconds < 60:
                    await self.impact_mapper.create_service_impacts(incident, session)
        else:
            # All healthy now — close any open incident
            incident = await self.incident_manager.close_incident(
                nas_id,
                transitions,
                current_states,
                session,
            )
            if incident:
                result["incidents_closed"] = 1
                await self.impact_mapper.resolve_service_impacts(incident, session)

        return result

    async def _get_current_states(
        self,
        nas_id: int,
        session: AsyncSession,
    ) -> dict[str, str]:
        """Get the current normalized state for each signal source."""
        states: dict[str, str] = {}
        for signal in SIGNAL_SOURCES:
            latest = await self.detector._get_latest_event(nas_id, signal, session)
            states[signal] = (
                latest.new_state if latest else TelemetryChannelState.UNKNOWN
            )
        return states

    def _all_healthy(self, states: dict[str, str]) -> bool:
        """Check if all connectivity signals are healthy.

        Only ICMP and SNMP determine device reachability. RADIUS/FLOW/DNS
        are event-driven and their absence should not prevent closure.
        """
        return all(
            states.get(sig, TelemetryChannelState.UNKNOWN)
            == TelemetryChannelState.HEALTHY
            for sig in CONNECTIVITY_SIGNALS
        )


# ─── Singleton ────────────────────────────────────────────────────────────────

nas_outage_service = NasOutageService()
