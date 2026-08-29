"""Canonical Redis key builders for Rust-owned NAS telemetry channels.

# ============================================================
# CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-08-27] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Centralize the literal NAS telemetry channel key format.
# REASON      : Rust writes plain NAS IDs and backend readers must not drift to
#               Redis Cluster hash-tag variants that silently miss live data.
# RISK        : An incorrect key affects every NAS telemetry read path.
# MITIGATION  : Revert this helper and its reader integrations; no Redis data is removed.
# TESTING     : Backend contract tests and live DB0 key/read verification.
# APPROVAL    : Pending repository review.
# REF         : NAS-INTERFACE-REDIS-KEY-CANONICAL-2026-08-27
# ============================================================
"""

from typing import Final

_CANONICAL_CHANNELS: Final[frozenset[str]] = frozenset(
    {"snmp", "icmp", "flow", "radius", "interfaces"},
)


def canonical_nas_channel_key(
    nas_id: int | str,
    channel: str,
) -> str:
    """Return the exact DB0 key written by the Rust telemetry engine."""
    if channel not in _CANONICAL_CHANNELS:
        raise ValueError(f"Unsupported NAS telemetry channel: {channel}")
    return f"cniap:nas:{nas_id}:{channel}"
