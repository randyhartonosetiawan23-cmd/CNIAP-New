# ==============================================================================
# Tests: NAS Outage Audit & SLA Service — Phase 1
# ==============================================================================
# Purpose: Unit tests for pure functions + cause estimator logic.
#          DB-dependent tests use mocked AsyncSession.
# Coverage: _compute_fingerprint, _derive_channel_state, CauseEstimator,
#           SlaCalculator._compute_period, NasOutageService._all_healthy
# Security: Audit trail integrity, fingerprint deduplication
# ==============================================================================

from __future__ import annotations

import hashlib
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest import mock

import pytest
from app.domains.observability.models.nas_outage_model import (
    OutageSeverity,
    OutageStatus,
    TelemetryChannelState,
)
from app.domains.observability.services.nas_outage_service import (
    DEFAULT_SLA_TARGET_PCT,
    REDIS_CHANNEL_PATTERN,
    SIGNAL_SOURCES,
    STALE_THRESHOLDS,
    CauseEstimator,
    DetectedTransition,
    NasOutageService,
    SlaCalculator,
    _clip_incident_interval,
    _compute_fingerprint,
    _derive_channel_state,
)
from app.domains.radius.services.nas_freshness_policy import get_freshness_policy

# ==============================================================================
# Constants Tests
# ==============================================================================


class TestConstants:
    """Verify constants are well-formed and match expected values."""

    def test_redis_channel_pattern_contains_placeholders(self):
        assert "{nas_id}" in REDIS_CHANNEL_PATTERN
        assert "{signal}" in REDIS_CHANNEL_PATTERN
        resolved = REDIS_CHANNEL_PATTERN.format(nas_id=42, signal="icmp")
        assert resolved == "cniap:nas:42:icmp"

    def test_signal_sources_order(self):
        assert SIGNAL_SOURCES == ["icmp", "snmp", "radius", "flow", "dns"]

    def test_stale_thresholds_cover_all_signals(self):
        for sig in SIGNAL_SOURCES:
            assert sig in STALE_THRESHOLDS
            assert STALE_THRESHOLDS[sig] > 0

    def test_default_sla_target(self):
        assert DEFAULT_SLA_TARGET_PCT == 99.9


# ==============================================================================
# _compute_fingerprint
# ==============================================================================


class TestComputeFingerprint:
    """Fingerprint must be deterministic and SHA-256."""

    def test_deterministic(self):
        ts = datetime(2026, 7, 3, 12, 0, 0, tzinfo=UTC)
        fp1 = _compute_fingerprint(1, "icmp", "healthy", "inactive", ts)
        fp2 = _compute_fingerprint(1, "icmp", "healthy", "inactive", ts)
        assert fp1 == fp2

    def test_different_inputs_produce_different_fingerprints(self):
        ts = datetime(2026, 7, 3, 12, 0, 0, tzinfo=UTC)
        fp1 = _compute_fingerprint(1, "icmp", "healthy", "inactive", ts)
        fp2 = _compute_fingerprint(2, "icmp", "healthy", "inactive", ts)
        assert fp1 != fp2

    def test_sha256_format(self):
        ts = datetime(2026, 7, 3, 12, 0, 0, tzinfo=UTC)
        fp = _compute_fingerprint(1, "snmp", "unknown", "stale", ts)
        assert len(fp) == 64  # SHA-256 hex digest length
        # Must be valid hex
        int(fp, 16)

    def test_different_signal_produces_different_fingerprint(self):
        ts = datetime(2026, 7, 3, 12, 0, 0, tzinfo=UTC)
        fp_icmp = _compute_fingerprint(1, "icmp", "healthy", "inactive", ts)
        fp_snmp = _compute_fingerprint(1, "snmp", "healthy", "inactive", ts)
        assert fp_icmp != fp_snmp

    def test_matches_manual_sha256(self):
        ts = datetime(2026, 7, 3, 12, 0, 0, tzinfo=UTC)
        raw = f"1|icmp|healthy|inactive|{ts.isoformat()}"
        expected = hashlib.sha256(raw.encode()).hexdigest()
        actual = _compute_fingerprint(1, "icmp", "healthy", "inactive", ts)
        assert actual == expected


# ==============================================================================
# _derive_channel_state
# ==============================================================================


class TestDeriveChannelState:
    """State derivation from raw Redis data."""

    def test_none_data_returns_inactive(self):
        state, reason, confidence = _derive_channel_state(None, "icmp")
        assert state == TelemetryChannelState.INACTIVE
        assert reason == "no_data"
        assert confidence == 0.7

    def test_empty_dict_returns_unknown(self):
        """Empty dict has no is_online, no last_seen -> unknown."""
        state, reason, _confidence = _derive_channel_state({}, "icmp")
        # No is_online, no last_seen -> UNKNOWN
        assert state == TelemetryChannelState.UNKNOWN
        assert reason == "never_seen"

    def test_explicit_state_preferred(self):
        """If Redis already has a computed state, prefer it."""
        raw = {"state": "degraded", "is_online": True}
        state, _reason, confidence = _derive_channel_state(raw, "icmp")
        assert state == TelemetryChannelState.DEGRADED
        assert confidence == 0.9

    def test_explicit_healthy_state(self):
        raw = {"state": "healthy", "is_online": True}
        state, _, confidence = _derive_channel_state(raw, "snmp")
        assert state == TelemetryChannelState.HEALTHY
        assert confidence == 0.9

    def test_is_online_false_returns_inactive(self):
        raw = {"is_online": False, "reason": "admin_down"}
        state, reason, confidence = _derive_channel_state(raw, "icmp")
        assert state == TelemetryChannelState.INACTIVE
        assert reason == "admin_down"
        assert confidence == 0.8

    def test_is_online_false_no_reason(self):
        raw = {"is_online": False}
        state, reason, _ = _derive_channel_state(raw, "icmp")
        assert state == TelemetryChannelState.INACTIVE
        assert reason == "offline"

    def test_healthy_when_recently_seen(self):
        """last_seen within 50% of stale threshold = HEALTHY."""
        now = datetime.now(UTC)
        raw = {
            "is_online": True,
            "last_seen": (now - timedelta(seconds=30)).isoformat(),
        }
        state, _, confidence = _derive_channel_state(raw, "icmp")
        assert state == TelemetryChannelState.HEALTHY
        assert confidence >= 0.9

    def test_healthy_when_sample_is_within_freshness_window(self):
        """Aging alone must not create an outage transition before freshness expires."""
        now = datetime.now(UTC)
        raw = {
            "is_online": True,
            "last_seen": (now - timedelta(seconds=80)).isoformat(),
        }
        state, _, confidence = _derive_channel_state(raw, "icmp")
        assert state == TelemetryChannelState.HEALTHY
        assert confidence >= 0.9

    # [DATE: 2026-09-04] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE  : Regress the outage policy against the shared ICMP freshness window.
    # REASON  : A local 120-second threshold marked normal 120-second pinger samples degraded before the canonical 360-second policy expired.
    # IMPACT  : NAS outage-event cardinality and device availability accuracy.
    # REF     : NAS-OUTAGE-FRESHNESS-CONTRACT-2026-09-04
    def test_icmp_sample_stays_healthy_until_shared_freshness_window_expires(self):
        now = datetime.now(UTC)
        policy = get_freshness_policy()
        raw = {
            "is_online": True,
            "last_seen": (
                now
                - timedelta(
                    seconds=policy.get_threshold("icmp").stale_after_seconds - 1,
                )
            ).isoformat(),
        }

        state, reason, confidence = _derive_channel_state(raw, "icmp")

        assert state == TelemetryChannelState.HEALTHY
        assert reason is None
        assert confidence >= 0.9

    def test_snmp_failure_uses_rust_channel_contract(self):
        raw = {
            "is_snmp_active": False,
            "telemetry_state": "inactive",
            "reason": "snmp_timeout",
            "last_seen": None,
        }

        state, reason, confidence = _derive_channel_state(raw, "snmp")

        assert state == TelemetryChannelState.INACTIVE
        assert reason == "snmp_timeout"
        assert confidence == 0.9

    def test_stale_when_beyond_threshold(self):
        """last_seen between 100% and 300% of stale threshold = STALE."""
        now = datetime.now(UTC)
        # SNMP threshold=300, 100-300% = 300-900s ago
        raw = {
            "is_online": True,
            "last_seen": (now - timedelta(seconds=500)).isoformat(),
        }
        state, _, confidence = _derive_channel_state(raw, "snmp")
        assert state == TelemetryChannelState.STALE
        assert confidence == 0.7

    def test_inactive_when_very_old(self):
        """last_seen beyond 300% of stale threshold = INACTIVE."""
        now = datetime.now(UTC)
        # DNS threshold=1800, >300% = >5400s ago
        raw = {
            "is_online": True,
            "last_seen": (now - timedelta(seconds=7200)).isoformat(),
        }
        state, _, confidence = _derive_channel_state(raw, "dns")
        assert state == TelemetryChannelState.INACTIVE
        assert confidence == 0.9

    def test_never_seen_returns_unknown(self):
        """is_online=True but no last_seen = UNKNOWN."""
        raw = {"is_online": True}
        state, reason, confidence = _derive_channel_state(raw, "radius")
        assert state == TelemetryChannelState.UNKNOWN
        assert reason == "never_seen"
        assert confidence == 0.5

    def test_z_signal_uses_default_threshold(self):
        """Unknown signal uses default 300s threshold."""
        now = datetime.now(UTC)
        raw = {
            "is_online": True,
            "last_seen": (now - timedelta(seconds=100)).isoformat(),
        }
        state, _, _ = _derive_channel_state(raw, "zabbix")
        assert state == TelemetryChannelState.HEALTHY

    def test_invalid_last_seen_treated_as_none(self):
        """Invalid last_seen format is handled gracefully."""
        raw = {"is_online": True, "last_seen": "not-a-date"}
        state, reason, _ = _derive_channel_state(raw, "icmp")
        assert state == TelemetryChannelState.UNKNOWN
        assert reason == "never_seen"

    def test_last_attempt_at_fallback(self):
        """Falls back to last_attempt_at if last_seen missing."""
        now = datetime.now(UTC)
        raw = {
            "is_online": True,
            "last_attempt_at": (now - timedelta(seconds=30)).isoformat(),
        }
        state, _, _ = _derive_channel_state(raw, "icmp")
        assert state == TelemetryChannelState.HEALTHY


# ==============================================================================
# CauseEstimator
# ==============================================================================


class TestCauseEstimator:
    """Rule-based cause estimation tests."""

    def setup_method(self):
        self.estimator = CauseEstimator()

    def _make_transitions(self, signal: str = "icmp") -> list[DetectedTransition]:
        return [
            DetectedTransition(
                nas_id=1,
                signal_source=signal,
                previous_state=TelemetryChannelState.HEALTHY,
                new_state=TelemetryChannelState.INACTIVE,
                observed_at=datetime.now(UTC),
                reason_code="offline",
                confidence=0.8,
                evidence={},
            ),
        ]

    def test_all_signals_down_device_unreachable(self):
        """Rule 1: All signals down including ICMP -> device unreachable."""
        states = {
            "icmp": TelemetryChannelState.INACTIVE,
            "snmp": TelemetryChannelState.INACTIVE,
            "radius": TelemetryChannelState.INACTIVE,
            "flow": TelemetryChannelState.INACTIVE,
            "dns": TelemetryChannelState.INACTIVE,
        }
        result = self.estimator.estimate(self._make_transitions(), states)
        assert "Device unreachable" in result.estimated_cause
        assert result.confidence == 0.85
        assert "icmp" in result.evidence_sources

    def test_snmp_down_icmp_ok_snmp_issue(self):
        """Rule 2: ICMP healthy, SNMP down -> SNMP polling failure."""
        states = {
            "icmp": TelemetryChannelState.HEALTHY,
            "snmp": TelemetryChannelState.INACTIVE,
            "radius": TelemetryChannelState.HEALTHY,
            "flow": TelemetryChannelState.HEALTHY,
            "dns": TelemetryChannelState.HEALTHY,
        }
        result = self.estimator.estimate(self._make_transitions("snmp"), states)
        assert "SNMP polling failure" in result.estimated_cause
        assert result.confidence == 0.75

    def test_snmp_and_radius_down_reduced_confidence(self):
        """Rule 2 variant: ICMP healthy, SNMP + RADIUS down -> lower confidence."""
        states = {
            "icmp": TelemetryChannelState.HEALTHY,
            "snmp": TelemetryChannelState.INACTIVE,
            "radius": TelemetryChannelState.INACTIVE,
            "flow": TelemetryChannelState.HEALTHY,
            "dns": TelemetryChannelState.HEALTHY,
        }
        result = self.estimator.estimate(self._make_transitions("snmp"), states)
        assert "SNMP polling failure" in result.estimated_cause
        assert result.confidence == 0.7

    def test_radius_down_only(self):
        """Rule 3: ICMP + SNMP healthy, RADIUS down."""
        states = {
            "icmp": TelemetryChannelState.HEALTHY,
            "snmp": TelemetryChannelState.HEALTHY,
            "radius": TelemetryChannelState.INACTIVE,
            "flow": TelemetryChannelState.HEALTHY,
            "dns": TelemetryChannelState.HEALTHY,
        }
        result = self.estimator.estimate(self._make_transitions("radius"), states)
        assert "RADIUS communication issue" in result.estimated_cause
        assert result.confidence == 0.7

    def test_flow_dns_stale_only(self):
        """Rule 4: Core healthy, flow/dns stale -> telemetry ingestion issue."""
        states = {
            "icmp": TelemetryChannelState.HEALTHY,
            "snmp": TelemetryChannelState.HEALTHY,
            "radius": TelemetryChannelState.HEALTHY,
            "flow": TelemetryChannelState.STALE,
            "dns": TelemetryChannelState.STALE,
        }
        result = self.estimator.estimate(self._make_transitions("flow"), states)
        assert "Flow/DNS telemetry ingestion" in result.estimated_cause
        assert result.confidence == 0.65

    def test_flow_only_stale(self):
        """Rule 4 variant: only flow stale."""
        states = {
            "icmp": TelemetryChannelState.HEALTHY,
            "snmp": TelemetryChannelState.HEALTHY,
            "radius": TelemetryChannelState.HEALTHY,
            "flow": TelemetryChannelState.STALE,
            "dns": TelemetryChannelState.HEALTHY,
        }
        result = self.estimator.estimate(self._make_transitions("flow"), states)
        assert "Flow/DNS telemetry ingestion" in result.estimated_cause
        assert "flow" in result.evidence_sources

    def test_partial_degradation_fallback(self):
        """Rule 5: UNKNOWN signals (unhealthy but not 'down' per rule logic) -> partial."""
        # UNKNOWN is in the "unhealthy" set but NOT in the "down" set used by Rules 1-4.
        # This means no earlier rule matches, and the fallback Rule 5 is reached.
        states = {
            "icmp": TelemetryChannelState.UNKNOWN,
            "snmp": TelemetryChannelState.HEALTHY,
            "radius": TelemetryChannelState.HEALTHY,
            "flow": TelemetryChannelState.HEALTHY,
            "dns": TelemetryChannelState.HEALTHY,
        }
        result = self.estimator.estimate(self._make_transitions(), states)
        assert "Partial signal degradation" in result.estimated_cause
        assert result.confidence == 0.5

    def test_all_healthy_no_cause(self):
        """All signals healthy -> no cause estimated."""
        states = {
            "icmp": TelemetryChannelState.HEALTHY,
            "snmp": TelemetryChannelState.HEALTHY,
            "radius": TelemetryChannelState.HEALTHY,
            "flow": TelemetryChannelState.HEALTHY,
            "dns": TelemetryChannelState.HEALTHY,
        }
        result = self.estimator.estimate(self._make_transitions(), states)
        assert result.confidence == 0.0
        assert len(result.evidence_sources) == 0

    def test_stale_counts_as_unhealthy(self):
        """STALE state should be treated as unhealthy for cause estimation."""
        states = {
            "icmp": TelemetryChannelState.STALE,
            "snmp": TelemetryChannelState.HEALTHY,
            "radius": TelemetryChannelState.HEALTHY,
            "flow": TelemetryChannelState.HEALTHY,
            "dns": TelemetryChannelState.HEALTHY,
        }
        result = self.estimator.estimate(self._make_transitions(), states)
        # ICMP stale should still trigger a cause
        assert result.confidence > 0

    def test_unknown_counts_as_unhealthy(self):
        """UNKNOWN state should be treated as unhealthy."""
        states = {
            "icmp": TelemetryChannelState.UNKNOWN,
            "snmp": TelemetryChannelState.HEALTHY,
            "radius": TelemetryChannelState.HEALTHY,
            "flow": TelemetryChannelState.HEALTHY,
            "dns": TelemetryChannelState.HEALTHY,
        }
        result = self.estimator.estimate(self._make_transitions(), states)
        assert result.confidence > 0


# ==============================================================================
# NasOutageService._all_healthy
# ==============================================================================


class TestAllHealthy:
    """Test the health check helper."""

    def test_all_healthy_returns_true(self):
        svc = NasOutageService()
        states = {
            "icmp": TelemetryChannelState.HEALTHY,
            "snmp": TelemetryChannelState.HEALTHY,
            "radius": TelemetryChannelState.HEALTHY,
            "flow": TelemetryChannelState.HEALTHY,
            "dns": TelemetryChannelState.HEALTHY,
        }
        assert svc._all_healthy(states) is True

    def test_one_unhealthy_returns_false(self):
        svc = NasOutageService()
        states = {
            "icmp": TelemetryChannelState.HEALTHY,
            "snmp": TelemetryChannelState.INACTIVE,
            "radius": TelemetryChannelState.HEALTHY,
            "flow": TelemetryChannelState.HEALTHY,
            "dns": TelemetryChannelState.HEALTHY,
        }
        assert svc._all_healthy(states) is False

    # [DATE: 2026-07-19] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE  : Align empty-state regression expectation with connectivity-only closure policy.
    # REASON  : Missing ICMP/SNMP evidence must not close an active outage.
    # IMPACT  : NAS outage test coverage only; production behavior already enforces this policy.
    # REF     : Phase 5 — Outage/SLA validation
    def test_empty_states_are_not_healthy(self):
        svc = NasOutageService()
        assert svc._all_healthy({}) is False

    def test_degraded_is_not_healthy(self):
        svc = NasOutageService()
        states = {
            "icmp": TelemetryChannelState.DEGRADED,
        }
        assert svc._all_healthy(states) is False

    def test_stale_is_not_healthy(self):
        svc = NasOutageService()
        states = {
            "icmp": TelemetryChannelState.STALE,
        }
        assert svc._all_healthy(states) is False


# [DATE: 2026-09-21] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Add regression coverage for truthful no-transition closure counters.
# REASON  : Runtime logs reported every healthy NAS as a closed incident even when no open incident existed.
# IMPACT  : NAS outage detection-cycle summary accuracy and operational telemetry.
# REF     : NAS-OUTAGE-CLOSURE-COUNTER-2026-09-21
class TestDetectionCycleCounters:
    """Verify detection summaries count only persisted lifecycle changes."""

    @pytest.mark.asyncio
    async def test_no_transition_without_open_incident_does_not_count_closure(
        self,
    ) -> None:
        service = NasOutageService()
        service.detector.poll_all_signals = mock.AsyncMock(return_value=[])
        service._get_current_states = mock.AsyncMock(
            return_value={
                "icmp": TelemetryChannelState.HEALTHY,
                "snmp": TelemetryChannelState.HEALTHY,
            },
        )
        service.incident_manager.close_incident = mock.AsyncMock(return_value=None)
        session = mock.AsyncMock()

        result = await service._process_nas(42, session)

        assert result["incidents_closed"] == 0
        service.incident_manager.close_incident.assert_awaited_once_with(
            42,
            [],
            {
                "icmp": TelemetryChannelState.HEALTHY,
                "snmp": TelemetryChannelState.HEALTHY,
            },
            session,
            annotation="All signals healthy — no transition detected",
        )

    # [DATE: 2026-09-22] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE  : Distinguish newly opened incidents from existing incident updates.
    # REASON  : A live detection cycle reported five new incidents as updates.
    # IMPACT  : NAS outage lifecycle telemetry and operator-facing summaries.
    # REF     : NAS-OUTAGE-OPEN-COUNTER-2026-09-22
    @pytest.mark.asyncio
    async def test_new_incident_counts_as_opened(self) -> None:
        service = NasOutageService()
        transition = SimpleNamespace(signal_source="icmp")
        service.detector.poll_all_signals = mock.AsyncMock(return_value=[transition])
        service.detector.record_transitions = mock.AsyncMock(return_value=[object()])
        service._get_current_states = mock.AsyncMock(
            return_value={
                "icmp": TelemetryChannelState.INACTIVE,
                "snmp": TelemetryChannelState.INACTIVE,
            },
        )
        service.incident_manager._get_open_incident = mock.AsyncMock(return_value=None)
        incident = SimpleNamespace(
            status=OutageStatus.OPEN,
            closed_at=None,
            duration_seconds=None,
        )
        service.incident_manager.open_or_update_incident = mock.AsyncMock(
            return_value=incident,
        )
        service.impact_mapper.create_service_impacts = mock.AsyncMock()
        session = mock.AsyncMock()

        result = await service._process_nas(42, session)

        assert result["incidents_opened"] == 1
        assert result["incidents_updated"] == 0

    @pytest.mark.asyncio
    async def test_existing_incident_counts_as_updated(self) -> None:
        service = NasOutageService()
        transition = SimpleNamespace(signal_source="icmp")
        service.detector.poll_all_signals = mock.AsyncMock(return_value=[transition])
        service.detector.record_transitions = mock.AsyncMock(return_value=[object()])
        service._get_current_states = mock.AsyncMock(
            return_value={
                "icmp": TelemetryChannelState.INACTIVE,
                "snmp": TelemetryChannelState.INACTIVE,
            },
        )
        existing = SimpleNamespace(status=OutageStatus.OPEN, closed_at=None)
        service.incident_manager._get_open_incident = mock.AsyncMock(
            return_value=existing,
        )
        incident = SimpleNamespace(
            status=OutageStatus.OPEN,
            closed_at=None,
            duration_seconds=120,
        )
        service.incident_manager.open_or_update_incident = mock.AsyncMock(
            return_value=incident,
        )
        service.impact_mapper.create_service_impacts = mock.AsyncMock()
        session = mock.AsyncMock()

        result = await service._process_nas(42, session)

        assert result["incidents_opened"] == 0
        assert result["incidents_updated"] == 1


# ==============================================================================
# SlaCalculator - unit-level tests
# ==============================================================================


class TestSlaCalculatorUnit:
    """Unit tests for SLA calculations that don't require real DB."""

    def test_initialization(self):
        calc = SlaCalculator()
        assert calc.DEFAULT_SLA_TARGET == 99.9

    def test_module_constants_accessible(self):
        from app.domains.observability.services.nas_outage_service import (
            nas_outage_service,
        )

        assert nas_outage_service is not None
        assert hasattr(nas_outage_service, "detector")
        assert hasattr(nas_outage_service, "incident_manager")
        assert hasattr(nas_outage_service, "sla_calculator")
        assert hasattr(nas_outage_service, "impact_mapper")

    # [DATE: 2026-07-19] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE  : Add regression coverage for SLA interval clipping and active incidents.
    # REASON  : SLA periods must count only outage seconds inside the requested window,
    #           including an outage that is still open at query time.
    # IMPACT  : SLA calculation contract tests; no schema change.
    # REF     : Phase 5 — Outage/SLA validation
    def test_clip_incident_interval_to_period(self):
        since = datetime(2026, 7, 19, 10, 0, tzinfo=UTC)
        now = datetime(2026, 7, 19, 12, 0, tzinfo=UTC)

        incident = SimpleNamespace(
            opened_at=datetime(2026, 7, 19, 9, 30, tzinfo=UTC),
            closed_at=datetime(2026, 7, 19, 10, 30, tzinfo=UTC),
        )
        assert _clip_incident_interval(incident, since, now) == 1800

    def test_clip_open_incident_until_period_end(self):
        since = datetime(2026, 7, 19, 10, 0, tzinfo=UTC)
        now = datetime(2026, 7, 19, 12, 0, tzinfo=UTC)

        incident = SimpleNamespace(
            opened_at=datetime(2026, 7, 19, 11, 30, tzinfo=UTC),
            closed_at=None,
        )
        assert _clip_incident_interval(incident, since, now) == 1800

    def test_clip_incident_outside_period_to_zero(self):
        since = datetime(2026, 7, 19, 10, 0, tzinfo=UTC)
        now = datetime(2026, 7, 19, 12, 0, tzinfo=UTC)

        incident = SimpleNamespace(
            opened_at=datetime(2026, 7, 19, 8, 0, tzinfo=UTC),
            closed_at=datetime(2026, 7, 19, 9, 0, tzinfo=UTC),
        )
        assert _clip_incident_interval(incident, since, now) == 0

    @pytest.mark.asyncio
    async def test_compute_period_counts_open_critical_incident(self):
        since = datetime(2026, 7, 19, 10, 0, tzinfo=UTC)
        now = datetime(2026, 7, 19, 12, 0, tzinfo=UTC)
        incident = SimpleNamespace(
            opened_at=datetime(2026, 7, 19, 11, 30, tzinfo=UTC),
            closed_at=None,
            status=OutageStatus.OPEN,
            severity=OutageSeverity.CRITICAL,
            sla_impact_seconds=None,
            duration_seconds=None,
        )
        result = SimpleNamespace(
            scalars=lambda: SimpleNamespace(all=lambda: [incident]),
        )
        session = mock.AsyncMock()
        session.execute.return_value = result

        summary = await SlaCalculator()._compute_period(
            1,
            since,
            now,
            "2h",
            2,
            99.9,
            session,
        )

        assert summary.total_downtime_seconds == 1800
        assert summary.outage_count == 1
        assert summary.uptime_percentage == 75.0


# ==============================================================================
# DetectedTransition Schema
# ==============================================================================


class TestDetectedTransition:
    """Test the DetectedTransition pydantic model."""

    def test_creation(self):
        t = DetectedTransition(
            nas_id=1,
            signal_source="icmp",
            previous_state=TelemetryChannelState.HEALTHY,
            new_state=TelemetryChannelState.INACTIVE,
            observed_at=datetime.now(UTC),
            reason_code="offline",
            confidence=0.8,
            evidence={"key": "val"},
        )
        assert t.nas_id == 1
        assert t.signal_source == "icmp"
        assert t.previous_state == TelemetryChannelState.HEALTHY
        assert t.new_state == TelemetryChannelState.INACTIVE
        assert t.confidence == 0.8
        assert t.evidence == {"key": "val"}

    def test_model_dump(self):
        t = DetectedTransition(
            nas_id=42,
            signal_source="snmp",
            previous_state=TelemetryChannelState.UNKNOWN,
            new_state=TelemetryChannelState.STALE,
            observed_at=datetime.now(UTC),
            reason_code="aging",
            confidence=0.7,
            evidence={},
        )
        d = t.model_dump()
        assert d["nas_id"] == 42
        assert d["signal_source"] == "snmp"
        assert d["new_state"] == "stale"
