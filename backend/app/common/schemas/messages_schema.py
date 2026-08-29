"""Cross-Engine Message Schemas - CNIAP Polyglot Architecture.

* Purpose: Type-safe message definitions for inter-engine communication
* Format: Pydantic models with validation
* Engines: Python (FastAPI) ↔ Go ↔ Rust

[OWASP] Validation ensures message integrity across language boundaries.
"""

from __future__ import annotations

from datetime import UTC, datetime
from enum import StrEnum
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator

from app.core.validators import validate_ip


def utc_now() -> datetime:
    return datetime.now(UTC)


# ==============================================================================
# Go Engine Messages
# ==============================================================================


class CoAAction(StrEnum):
    """CoA (Change of Authorization) action types."""

    DISCONNECT = "disconnect"
    REAUTH = "reauth"
    COA = "coa"  # Generic CoA


class CoARequest(BaseModel):
    """CoA request message from FastAPI to Go Engine.

    Queue: go.coa.requests
    """

    task_id: str = Field(..., description="UUID for request tracking")
    action: CoAAction = Field(..., description="CoA action type")
    session_id: int = Field(..., description="Database session ID")
    nas_ip: str = Field(..., description="NAS IP address")
    username: str = Field(..., description="User login name")
    acct_session_id: str = Field(..., description="RADIUS accounting session ID")
    secret: str = Field(..., description="RADIUS Shared Secret")
    nas_port: int = Field(
        default=3799,
        description="NAS CoA/Disconnect port (RFC 5176)",
    )
    framed_ip: str | None = Field(
        default=None,
        description="User IP address (Framed-IP-Address)",
    )
    calling_station_id: str | None = Field(
        default=None,
        description="User MAC address (Calling-Station-Id)",
    )

    @field_validator("nas_ip")
    @classmethod
    def validate_ip(cls, v: str) -> str:
        """[SECURITY] Validate IP address format."""
        if not validate_ip(v):
            msg = f"Invalid IP address: {v}"
            raise ValueError(msg)
        return v


class PoDRequest(CoARequest):
    """Packet of Disconnect (PoD) request message.

    Queue: go.pod.requests
    """

    action: CoAAction = Field(
        default=CoAAction.DISCONNECT,
        description="PoD action type",
    )


class CoAGenericRequest(BaseModel):
    """Generic CoA Request (Bandwidth, VLAN, etc).
    Queue: go.coa.generic
    """

    task_id: str = Field(..., description="UUID")
    nas_ip: str = Field(..., description="NAS IP")
    secret: str = Field(..., description="RADIUS Secret")
    nas_port: int = Field(default=3799, description="NAS CoA port")
    attributes: dict[str, Any] | list[dict[str, Any]] = Field(
        ...,
        description="RADIUS Attributes",
    )

    @field_validator("nas_ip")
    @classmethod
    def validate_ip(cls, v: str) -> str:
        import ipaddress

        try:
            ipaddress.ip_address(v)
        except ValueError as exc:
            msg = f"Invalid IP address: {v}"
            raise ValueError(msg) from exc
        return v


class CoAResponse(BaseModel):
    """CoA response message from Go Engine to FastAPI.

    Queue: go.coa.results
    """

    task_id: str = Field(..., description="UUID matching request")
    success: bool = Field(..., description="CoA operation success")
    latency_ms: float = Field(..., description="Operation latency in milliseconds")
    error: str | None = Field(None, description="Error message if failed")
    timestamp: datetime = Field(default_factory=utc_now)


class SNMPRequest(BaseModel):
    """SNMP polling request from FastAPI to Go Engine.

    Queue: go.snmp.requests
    """

    task_id: str
    nas_id: int = Field(..., description="Database NAS ID")
    nas_ip: str
    community: str = Field(default="public", description="SNMP community string")
    oids: list[str] = Field(..., description="List of OIDs to query")


class SNMPResponse(BaseModel):
    """SNMP polling response from Go Engine to FastAPI.

    Queue: go.snmp.results
    """

    task_id: str
    success: bool
    nas_id: int
    data: dict[str, str | int | float] = Field(
        default_factory=dict,
        description="OID -> Value mapping",
    )
    error: str | None = None


class ZabbixSyncTrigger(BaseModel):
    """Trigger Zabbix host sync from FastAPI to Go Engine.

    Queue: go.zabbix.sync
    """

    task_id: str
    action: Literal["full_sync", "incremental", "single_host"] = "incremental"
    nas_id: int | None = Field(None, description="Specific NAS ID for single_host")


class ZabbixAlert(BaseModel):
    """Zabbix alert notification from Go Engine to FastAPI.

    Queue: go.zabbix.alerts
    """

    alert_id: str = Field(..., description="Zabbix event ID")
    host: str = Field(..., description="Hostname")
    trigger: str = Field(..., description="Trigger description")
    severity: Literal["info", "warning", "high", "critical"] = "info"
    timestamp: datetime
    nas_id: int | None = Field(None, description="Matched NAS database ID")


class ZabbixHostSpec(BaseModel):
    """Host specification for Zabbix Sync."""

    host: str = Field(..., description="Unique Host ID (e.g. nasname)")
    name: str = Field(..., description="Visible Name")
    ip: str
    port: int = 161
    community: str = "public"
    snmp_version: str = "v2c"
    snmp_security_name: str | None = None
    snmp_auth_protocol: int | None = None
    snmp_auth_password: str | None = None
    snmp_priv_protocol: int | None = None
    snmp_priv_password: str | None = None
    groups: list[str] = Field(default_factory=list)
    templates: list[str] = Field(default_factory=list)


class ZabbixSyncRequest(BaseModel):
    """Request to sync hosts/groups to Zabbix (FastAPI -> Go).

    Queue: go.zabbix.sync
    """

    request_id: str
    action: Literal["sync_hosts", "sync_groups", "get_hosts"]
    hosts: list[ZabbixHostSpec] = Field(default_factory=list)
    groups: list[str] = Field(default_factory=list)


# ==============================================================================
# XDP/eBPF Messages - [SECURITY] Kernel-level packet filtering
# ==============================================================================


class XDPBlockIPRequest(BaseModel):
    """Block IP at kernel level via XDP/eBPF.

    Queue: go.xdp.block_ip
    [OWASP A01:2021] Access Control - Kernel enforcement
    """

    ip: str = Field(..., description="IPv4 address to block")
    reason: str | None = Field(default=None, description="Block reason for audit")
    duration_seconds: int | None = Field(default=None, description="Auto-unblock TTL")

    @field_validator("ip")
    @classmethod
    def validate_ip(cls, v: str) -> str:
        """[ZERO TRUST] Validate IP address format."""
        import ipaddress

        try:
            ip_obj = ipaddress.ip_address(v)
            if ip_obj.version != 4:
                msg = "XDP only supports IPv4"
                raise ValueError(msg)
        except ValueError as exc:
            msg = f"Invalid IP address: {v}"
            raise ValueError(msg) from exc
        return v


class XDPUnblockIPRequest(BaseModel):
    """Unblock IP from XDP/eBPF blacklist.

    Queue: go.xdp.unblock_ip
    """

    ip: str = Field(..., description="IPv4 address to unblock")

    @field_validator("ip")
    @classmethod
    def validate_ip(cls, v: str) -> str:
        """[ZERO TRUST] Validate IP address format."""
        import ipaddress

        try:
            ip_obj = ipaddress.ip_address(v)
            if ip_obj.version != 4:
                msg = "XDP only supports IPv4"
                raise ValueError(msg)
        except ValueError as exc:
            msg = f"Invalid IP address: {v}"
            raise ValueError(msg) from exc
        return v


class XDPBlockResponse(BaseModel):
    """Response from Go Engine for XDP block operation.

    Queue: go.xdp.results
    """

    task_id: str
    success: bool
    ip: str
    action: Literal["block", "unblock"]
    error: str | None = None
    timestamp: datetime = Field(default_factory=utc_now)


# ==============================================================================
# Rust Engine Messages
# ==============================================================================


class FlowCommand(StrEnum):
    """Flow collector control commands."""

    START = "start"
    STOP = "stop"
    RESTART = "restart"
    STATUS = "status"


class FlowControlMessage(BaseModel):
    """Flow collector control message from FastAPI to Rust Engine.

    Queue: rust.flow.control
    """

    task_id: str
    command: FlowCommand
    collector: Literal["netflow", "sflow", "ipfix", "all"] = "all"


class FlowStatsMessage(BaseModel):
    """Flow collection statistics from Rust Engine to FastAPI.

    NATS subject: telemetry.flow.stats
    """

    timestamp: datetime
    # [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE  : Accept precise Rust rate values instead of truncating them to ints.
    # REASON  : Sparse or non-divisible aggregation windows legitimately produce
    #           fractional records/bytes per second.
    # IMPACT  : Additive numeric widening; legacy integer payloads remain valid.
    # REF     : CNIAP-FLOW-STATS-RATE-2026-08-29
    flows_per_second: float = Field(..., description="Current flow rate")
    bytes_per_second: float = Field(..., description="Current byte rate")
    active_exporters: int = Field(..., description="Number of active flow exporters")
    dropped_packets: int = Field(0, description="Dropped packets count")
    # [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE  : Preserve the actual Rust aggregation duration in flow stats.
    # REASON  : Configured windows can differ from the historical five-minute
    #           default, so consumers need an explicit rate denominator.
    # IMPACT  : Additive telemetry metadata; legacy messages default to zero.
    # REF     : CNIAP-FLOW-TOPTALKER-INTEGRATION-2026-08-29
    window_seconds: int = Field(0, description="Source aggregation window")


class TopTalker(BaseModel):
    """Individual top talker entry."""

    # ============================================================
    # CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
    # ============================================================
    # [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE      : Accept the Rust aggregate packet counter in the active
    #               top-talker payload.
    # REASON      : Rust publishes `bytes`, `packets`, `flows`, and `rank`; the
    #               backend previously discarded `packets` as an extra field.
    # RISK        : Existing cached messages may omit the additive field.
    # MITIGATION  : Default missing packets to zero for backward compatibility.
    # TESTING     : Backend top-talker cache regression and focused pytest.
    # APPROVAL    : Pending repository review.
    # REF         : CNIAP-FLOW-TOPTALKER-INTEGRATION-2026-08-29
    # ============================================================
    ip: str
    bytes: int = Field(..., description="Total bytes transferred")
    packets: int = Field(0, description="Total packets transferred")
    flows: int = Field(..., description="Total flow count")
    rank: int = Field(..., description="Rank (1-100)")


class TopTalkersMessage(BaseModel):
    """Top talkers report from Rust Engine to FastAPI.

    NATS subject: telemetry.flow.toptalkers
    """

    timestamp: datetime
    window_seconds: int = Field(300, description="Time window in seconds")
    talkers: list[TopTalker] = Field(..., description="Top N talkers (max 100)")
    # ============================================================
    # CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
    # ============================================================
    # [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE      : Preserve collector identity and total unique-IP metadata.
    # REASON      : NetFlow, IPFIX, and sFlow publish independent snapshots;
    #               FastAPI must merge them without last-writer-wins behavior.
    # RISK        : Older Rust messages omit both additive fields.
    # MITIGATION  : Use stable defaults for backward-compatible deserialization.
    # TESTING     : Backend schema/cache merge tests and focused pytest.
    # APPROVAL    : Pending repository review.
    # REF         : CNIAP-FLOW-TOPTALKER-INTEGRATION-2026-08-29
    # ============================================================
    total_unique_ips: int = Field(0, description="Unique IPs represented")
    collector: Literal["netflow", "ipfix", "sflow", "unknown"] = Field(
        "unknown",
        description="Flow collector producing the snapshot",
    )


class PolicyRuleSpec(BaseModel):
    """Specification for a single policy rule sent to Rust Engine."""

    id: int
    name: str
    priority: int
    action: str
    mode: str
    conditions: list[dict[str, Any]]


class PolicyUpdateMessage(BaseModel):
    """Policy update notification from FastAPI to Rust Engine.

    Queue: rust.policy.update
    """

    policy_version: int
    rules: list[PolicyRuleSpec]


# ==============================================================================
# Shared Message Envelope
# ==============================================================================


class MessageEnvelope(BaseModel):
    """[SECURITY] Standard message envelope for all cross-engine messages.

    * Provides metadata for routing and auditing
    * All messages should be wrapped in this envelope
    """

    message_id: str = Field(..., description="UUID for message tracking")
    source: Literal["fastapi", "go_engine", "rust_engine", "taskiq"]
    destination: Literal["fastapi", "go_engine", "rust_engine"]
    message_type: str = Field(..., description="Message class name")
    timestamp: datetime = Field(default_factory=utc_now)
    payload: dict = Field(..., description="Actual message content")
    correlation_id: str | None = Field(None, description="For request-response pairing")


# ==============================================================================
# Message Type Registry
# ==============================================================================

# [AUDIT] Registry for message type validation
MESSAGE_TYPES = {
    # Go Engine
    "CoARequest": CoARequest,
    "PoDRequest": PoDRequest,
    "CoAGenericRequest": CoAGenericRequest,
    "CoAResponse": CoAResponse,
    "SNMPRequest": SNMPRequest,
    "SNMPResponse": SNMPResponse,
    "ZabbixSyncTrigger": ZabbixSyncTrigger,
    "ZabbixSyncRequest": ZabbixSyncRequest,
    "ZabbixAlert": ZabbixAlert,
    # Go Engine - XDP/eBPF
    "XDPBlockIPRequest": XDPBlockIPRequest,
    "XDPUnblockIPRequest": XDPUnblockIPRequest,
    "XDPBlockResponse": XDPBlockResponse,
    # Rust Engine
    "FlowControlMessage": FlowControlMessage,
    "FlowStatsMessage": FlowStatsMessage,
    "TopTalkersMessage": TopTalkersMessage,
    "PolicyUpdateMessage": PolicyUpdateMessage,
}
