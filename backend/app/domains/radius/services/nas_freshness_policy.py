#!/usr/bin/env python3
"""Phase 1b: Centralized NAS telemetry freshness policy.

Replaces scattered timedelta thresholds with a single source of truth.
All freshness decisions for NAS telemetry channels go through this service.

TELEMETRY CHANNELS AND THEIR THRESHOLDS:
- SNMP hardware heartbeat: 7.5 minutes (300s Rust poll interval + 150s scheduling grace)
- ICMP reachability: 6 minutes (configurable via NAS_ICMP_STALE_AFTER_SECONDS)
- Flow/sFlow data: 5 minutes (configurable via NAS_FLOW_STALE_AFTER_SECONDS)
- RADIUS accounting: 10 minutes (configurable via NAS_RADIUS_STALE_AFTER_SECONDS)
- TimescaleDB fallback: 15 minutes (derived from persisted data age)
- Overall NAS state: min of all channel thresholds

DESIGN PRINCIPLES:
1. Single source of truth for all freshness thresholds
2. All thresholds configurable via settings (except SNMP which is hardcoded 300s)
3. State derivation is deterministic and pure (no side effects)
4. Backward-compatible: existing callers can migrate incrementally
"""

from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from typing import Literal

# Channel-specific default thresholds (seconds)
# [2026-08-25] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : SNMP window widened from 300s to 450s (poll interval + scheduling grace).
# REASON  : The Rust hardware heartbeat emits every 300s, but observed inter-sample
#           gaps reached 321s due to cycle jitter and HOST-RESOURCES discovery time.
#           A threshold equal to the producer interval has zero grace, so healthy
#           devices flapped snmp=stale in the tail of every poll cycle.
# IMPACT  : telemetry_channels.snmp stability on NAS table/detail, overall freshness,
#           and nas_interface_api sample metadata.
# REF     : NAS-SNMP-FRESHNESS-GRACE-2026-08-25
_SNMP_STALE_AFTER_SECONDS = 450  # 300s Rust poll interval + 150s scheduling grace
_ICMP_STALE_AFTER_SECONDS = 360  # 6 minutes - from settings
_FLOW_STALE_AFTER_SECONDS = 300  # 5 minutes - from settings
_RADIUS_STALE_AFTER_SECONDS = 600  # 10 minutes - from settings
_TIMESCALEDB_FALLBACK_STALE_AFTER_SECONDS = 900  # 15 minutes - persisted data age


@dataclass(frozen=True)
class FreshnessThreshold:
    """A single freshness threshold for a telemetry channel."""

    channel: str
    stale_after_seconds: int
    description: str

    @property
    def stale_after(self) -> timedelta:
        return timedelta(seconds=self.stale_after_seconds)


@dataclass(frozen=True)
class FreshnessPolicy:
    """Centralized freshness policy for all NAS telemetry channels.

    Immutable once created. Use `from_settings()` to construct from config.
    """

    thresholds: dict[str, FreshnessThreshold] = field(default_factory=dict)

    def is_fresh(
        self,
        observed_at: datetime,
        channel: str,
        now: datetime | None = None,
    ) -> bool:
        """Check if a telemetry sample is fresh for the given channel."""
        if now is None:
            now = datetime.now(UTC)
        if observed_at.tzinfo is None:
            observed_at = observed_at.replace(tzinfo=UTC)
        threshold = self.thresholds.get(channel)
        if threshold is None:
            return False
        return (now - observed_at) <= threshold.stale_after

    def derive_state(
        self,
        observed_at: datetime | None,
        channel: str,
        now: datetime | None = None,
    ) -> tuple[Literal["fresh", "stale", "no_sample"], str | None]:
        """Derive the freshness state for a single sample.

        Returns (state, reason) tuple.
        """
        if observed_at is None:
            return "no_sample", "no_telemetry_sample_available"
        if now is None:
            now = datetime.now(UTC)
        if observed_at.tzinfo is None:
            observed_at = observed_at.replace(tzinfo=UTC)
        threshold = self.thresholds.get(channel)
        if threshold is None:
            return "no_sample", f"unknown_channel_{channel}"
        if (now - observed_at) <= threshold.stale_after:
            return "fresh", None
        return "stale", f"telemetry_sample_exceeds_{channel}_freshness_window"

    def derive_overall_state(
        self,
        states: list[Literal["fresh", "stale", "no_sample"]],
    ) -> Literal["fresh", "stale", "no_sample"]:
        """Derive the overall NAS freshness state from all channel states.

        Rules:
        - fresh if ALL states are fresh
        - stale if ANY state is fresh (partial freshness = stale, not no_sample)
        - stale if ALL states are stale
        - no_sample if ALL states are no_sample
        """
        if not states:
            return "no_sample"
        if all(s == "fresh" for s in states):
            return "fresh"
        if any(s == "fresh" for s in states):
            return "stale"
        if all(s == "no_sample" for s in states):
            return "no_sample"
        return "stale"

    def get_threshold(self, channel: str) -> FreshnessThreshold | None:
        """Get the freshness threshold for a specific channel."""
        return self.thresholds.get(channel)

    def get_all_channels(self) -> list[str]:
        """Return all registered channel names."""
        return list(self.thresholds.keys())


def create_default_policy(
    icmp_stale_seconds: int | None = None,
    flow_stale_seconds: int | None = None,
    radius_stale_seconds: int | None = None,
) -> FreshnessPolicy:
    """Create the default freshness policy with standard thresholds.

    Args:
        icmp_stale_seconds: Override for ICMP channel threshold.
        flow_stale_seconds: Override for Flow channel threshold.
        radius_stale_seconds: Override for RADIUS channel threshold.
    """
    return FreshnessPolicy(
        thresholds={
            "snmp": FreshnessThreshold(
                channel="snmp",
                stale_after_seconds=_SNMP_STALE_AFTER_SECONDS,
                description="SNMP hardware heartbeat (300s poll + 150s grace)",
            ),
            "icmp": FreshnessThreshold(
                channel="icmp",
                stale_after_seconds=icmp_stale_seconds or _ICMP_STALE_AFTER_SECONDS,
                description="ICMP reachability/ping (6 min)",
            ),
            "flow": FreshnessThreshold(
                channel="flow",
                stale_after_seconds=flow_stale_seconds or _FLOW_STALE_AFTER_SECONDS,
                description="sFlow/NetFlow data (5 min)",
            ),
            "radius": FreshnessThreshold(
                channel="radius",
                stale_after_seconds=radius_stale_seconds or _RADIUS_STALE_AFTER_SECONDS,
                description="RADIUS accounting (10 min)",
            ),
            "timescaledb_fallback": FreshnessThreshold(
                channel="timescaledb_fallback",
                stale_after_seconds=_TIMESCALEDB_FALLBACK_STALE_AFTER_SECONDS,
                description="TimescaleDB persisted data fallback (15 min)",
            ),
        },
    )


# Module-level singleton (lazy initialization)
_policy: FreshnessPolicy | None = None


def get_freshness_policy(
    icmp_stale_seconds: int | None = None,
    flow_stale_seconds: int | None = None,
    radius_stale_seconds: int | None = None,
) -> FreshnessPolicy:
    """Get or create the singleton freshness policy.

    First call creates the policy; subsequent calls return the cached instance.
    Pass overrides only on first call; subsequent calls ignore overrides.
    """
    global _policy  # noqa: PLW0603 - singleton pattern
    if _policy is None:
        _policy = create_default_policy(
            icmp_stale_seconds=icmp_stale_seconds,
            flow_stale_seconds=flow_stale_seconds,
            radius_stale_seconds=radius_stale_seconds,
        )
    return _policy
