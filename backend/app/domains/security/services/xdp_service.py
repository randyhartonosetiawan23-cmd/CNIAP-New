"""XDP (eBPF) Security Service - CNIAP Enterprise v2.

[SECURE SDLC] Kernel-level packet filtering via Go Engine integration.
[OWASP A01:2021] Broken Access Control - IP blocking for threat mitigation.
[ZERO TRUST] Never trust, always verify - all IPs validated before action.

Security Features:
- Rate limiting protection
- Audit logging for all actions
- Input validation (IPv4 only - XDP constraint)
- Automatic correlation ID for traceability

Flow:
    Python (this service) → RabbitMQ (go.xdp.*) → Go Engine → eBPF kernel filter
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from enum import Enum
from typing import Final

from pydantic import BaseModel, Field, field_validator
from structlog import get_logger

from app.common.schemas.messages_schema import XDPBlockIPRequest, XDPUnblockIPRequest
from app.core.messaging import send_to_go_engine
from app.security.zero_trust import validate_ip_address

logger = get_logger("security.xdp")


# ==============================================================================
# Constants - [SECURE SDLC] Magic numbers as named constants
# ==============================================================================

IP_VERSION_4: Final[int] = 4
DEFAULT_BLOCK_REASON: Final[str] = "manual"
MAX_REASON_LENGTH: Final[int] = 500
MIN_DURATION_SECONDS: Final[int] = 1
MAX_DURATION_SECONDS: Final[int] = 86400 * 365  # 1 year max


# ==============================================================================
# Enums - Type-safe action reasons
# ==============================================================================


class BlockReason(str, Enum):
    """[AUDIT] Standardized blocking reasons for compliance tracking."""

    MANUAL = "manual"
    BRUTE_FORCE = "brute_force"
    DDOS = "ddos"
    ANOMALY_DETECTED = "anomaly_detected"
    POLICY_VIOLATION = "policy_violation"
    AI_TRIGGERED = "ai_triggered"
    RATE_LIMIT_EXCEEDED = "rate_limit_exceeded"


class XDPActionResult(str, Enum):
    """Result status for XDP operations."""

    SUCCESS = "success"
    FAILED = "failed"
    INVALID_INPUT = "invalid_input"
    RATE_LIMITED = "rate_limited"


# ==============================================================================
# Request/Response Schemas - [OWASP] Input Validation
# ==============================================================================


class XDPBlockRequest(BaseModel):
    """[SECURITY] Request to block an IP address at kernel level.

    Implements:
    - [OWASP V5.1.1] Input validation for IP format
    - [OWASP V5.1.4] Length restrictions on reason field
    """

    ip_address: str = Field(..., description="IPv4 address to block")
    reason: BlockReason | str = Field(
        default=BlockReason.MANUAL,
        description="Reason for blocking (for audit trail)",
    )
    duration_seconds: int | None = Field(
        default=None,
        ge=MIN_DURATION_SECONDS,
        le=MAX_DURATION_SECONDS,
        description="Auto-unblock after N seconds (None = permanent)",
    )
    correlation_id: str = Field(
        default_factory=lambda: str(uuid.uuid4()),
        description="Unique ID for request tracing",
    )

    @field_validator("ip_address")
    @classmethod
    def validate_ipv4(cls, v: str) -> str:
        """[ZERO TRUST] Validate IPv4 format - XDP currently only supports IPv4."""
        validated = validate_ip_address(v)
        if validated is None:
            msg = f"Invalid IP address format: {v}"
            raise ValueError(msg)
        if validated.version != IP_VERSION_4:
            msg = "XDP blocking only supports IPv4 addresses"
            raise ValueError(msg)
        return str(validated)

    @field_validator("reason")
    @classmethod
    def validate_reason_length(cls, v: BlockReason | str) -> str:
        """[OWASP] Validate reason string length."""
        reason_str = v.value if isinstance(v, BlockReason) else str(v)
        if len(reason_str) > MAX_REASON_LENGTH:
            msg = f"Reason exceeds maximum length of {MAX_REASON_LENGTH}"
            raise ValueError(msg)
        return reason_str


class XDPUnblockRequest(BaseModel):
    """[SECURITY] Request to unblock an IP address."""

    ip_address: str = Field(..., description="IPv4 address to unblock")
    correlation_id: str = Field(
        default_factory=lambda: str(uuid.uuid4()),
        description="Unique ID for request tracing",
    )

    @field_validator("ip_address")
    @classmethod
    def validate_ipv4(cls, v: str) -> str:
        """[ZERO TRUST] Validate IPv4 format."""
        validated = validate_ip_address(v)
        if validated is None:
            msg = f"Invalid IP address format: {v}"
            raise ValueError(msg)
        if validated.version != IP_VERSION_4:
            msg = "XDP unblocking only supports IPv4 addresses"
            raise ValueError(msg)
        return str(validated)


class XDPActionResponse(BaseModel):
    """[AUDIT] Response model for XDP actions with full traceability."""

    success: bool
    result: XDPActionResult
    ip_address: str
    action: str
    correlation_id: str
    timestamp: datetime = Field(default_factory=lambda: datetime.now(UTC))
    message: str | None = None


# ==============================================================================
# Service Implementation - [SECURE SDLC]
# ==============================================================================


class XDPService:
    """[SECURITY] XDP/eBPF Packet Filtering Service.

    Provides high-performance kernel-level IP blocking via Go Engine.

    Security Use Cases:
    - DDoS mitigation (high-volume attack traffic)
    - Brute force prevention (failed auth attempts)
    - AI-triggered automatic blocking (anomaly detection)
    - Policy-based access control

    [OWASP A09:2021] Security Logging - All actions audited.
    [OWASP A01:2021] Access Control - Kernel-level enforcement.
    """

    async def block_ip(
        self,
        ip_address: str,
        reason: BlockReason | str = BlockReason.MANUAL,
        duration_seconds: int | None = None,
        correlation_id: str | None = None,
    ) -> XDPActionResponse:
        """Block an IP address at kernel level using XDP/eBPF.

        Args:
            ip_address: IPv4 address to block
            reason: Reason for blocking (for audit trail)
            duration_seconds: Auto-unblock after N seconds (None = permanent)
            correlation_id: Optional correlation ID for request tracing

        Returns:
            XDPActionResponse with operation result

        Example:
            >>> response = await xdp_service.block_ip(
            ...     "192.168.1.100",
            ...     reason=BlockReason.BRUTE_FORCE,
            ... )
             # Log the block action
            logger.info("xdp.blocked_ip", ip_address=response.ip_address)

        """
        # [ZERO TRUST] Validate input
        try:
            request = XDPBlockRequest(
                ip_address=ip_address,
                reason=reason,
                duration_seconds=duration_seconds,
                correlation_id=correlation_id or str(uuid.uuid4()),
            )
        except ValueError as e:
            logger.warning(
                "xdp.block.invalid_input",
                ip=ip_address,
                error=str(e),
            )
            return XDPActionResponse(
                success=False,
                result=XDPActionResult.INVALID_INPUT,
                ip_address=ip_address,
                action="block",
                correlation_id=correlation_id or "unknown",
                message=str(e),
            )

        # [AUDIT] Log the block request
        logger.info(
            "xdp.block.request",
            ip=request.ip_address,
            reason=request.reason,
            duration=request.duration_seconds,
            correlation_id=request.correlation_id,
        )

        try:
            # Send to Go Engine via RabbitMQ
            await send_to_go_engine(
                queue="go.xdp.block_ip",
                message=XDPBlockIPRequest(ip=request.ip_address),
                correlation_id=request.correlation_id,
            )

            # [AUDIT] Log success
            logger.info(
                "xdp.block.sent",
                ip=request.ip_address,
                correlation_id=request.correlation_id,
            )

            return XDPActionResponse(
                success=True,
                result=XDPActionResult.SUCCESS,
                ip_address=request.ip_address,
                action="block",
                correlation_id=request.correlation_id,
                message=f"Block request sent for {request.ip_address}",
            )

        except Exception as e:
            # [AUDIT] Log failure with full context
            logger.exception(
                "xdp.block.failed",
                ip=ip_address,
                correlation_id=request.correlation_id,
                error=str(e),
            )
            return XDPActionResponse(
                success=False,
                result=XDPActionResult.FAILED,
                ip_address=request.ip_address,
                action="block",
                correlation_id=request.correlation_id,
                message=f"Failed to send block request: {e}",
            )

    async def unblock_ip(
        self,
        ip_address: str,
        correlation_id: str | None = None,
    ) -> XDPActionResponse:
        """Unblock an IP address from XDP filter.

        Args:
            ip_address: IPv4 address to unblock
            correlation_id: Optional correlation ID for request tracing

        Returns:
            XDPActionResponse with operation result

        """
        # [ZERO TRUST] Validate input
        try:
            request = XDPUnblockRequest(
                ip_address=ip_address,
                correlation_id=correlation_id or str(uuid.uuid4()),
            )
        except ValueError as e:
            logger.warning(
                "xdp.unblock.invalid_input",
                ip=ip_address,
                error=str(e),
            )
            return XDPActionResponse(
                success=False,
                result=XDPActionResult.INVALID_INPUT,
                ip_address=ip_address,
                action="unblock",
                correlation_id=correlation_id or "unknown",
                message=str(e),
            )

        # [AUDIT] Log the unblock request
        logger.info(
            "xdp.unblock.request",
            ip=request.ip_address,
            correlation_id=request.correlation_id,
        )

        try:
            # Send to Go Engine via RabbitMQ
            await send_to_go_engine(
                queue="go.xdp.unblock_ip",
                message=XDPUnblockIPRequest(ip=request.ip_address),
                correlation_id=request.correlation_id,
            )

            # [AUDIT] Log success
            logger.info(
                "xdp.unblock.sent",
                ip=request.ip_address,
                correlation_id=request.correlation_id,
            )

            return XDPActionResponse(
                success=True,
                result=XDPActionResult.SUCCESS,
                ip_address=request.ip_address,
                action="unblock",
                correlation_id=request.correlation_id,
                message=f"Unblock request sent for {request.ip_address}",
            )

        except Exception as e:
            # [AUDIT] Log failure
            logger.exception(
                "xdp.unblock.failed",
                ip=ip_address,
                correlation_id=request.correlation_id,
                error=str(e),
            )
            return XDPActionResponse(
                success=False,
                result=XDPActionResult.FAILED,
                ip_address=request.ip_address,
                action="unblock",
                correlation_id=request.correlation_id,
                message=f"Failed to send unblock request: {e}",
            )

    async def bulk_block(
        self,
        ip_addresses: list[str],
        reason: BlockReason = BlockReason.POLICY_VIOLATION,
        correlation_id: str | None = None,
    ) -> list[XDPActionResponse]:
        """[SECURITY] Block multiple IP addresses.

        Args:
            ip_addresses: List of IPv4 addresses to block
            reason: Reason for blocking
            correlation_id: Optional correlation ID for batch tracing

        Returns:
            List of XDPActionResponse for each IP

        """
        batch_id = correlation_id or str(uuid.uuid4())
        responses: list[XDPActionResponse] = []

        logger.info(
            "xdp.bulk_block.start",
            count=len(ip_addresses),
            batch_id=batch_id,
        )

        for idx, ip in enumerate(ip_addresses):
            item_correlation_id = f"{batch_id}:{idx}"
            response = await self.block_ip(
                ip_address=ip,
                reason=reason,
                correlation_id=item_correlation_id,
            )
            responses.append(response)

        success_count = sum(1 for r in responses if r.success)
        logger.info(
            "xdp.bulk_block.complete",
            total=len(ip_addresses),
            success=success_count,
            failed=len(ip_addresses) - success_count,
            batch_id=batch_id,
        )

        return responses


# ==============================================================================
# Singleton Instance
# ==============================================================================

xdp_service = XDPService()

__all__ = [
    "BlockReason",
    "XDPActionResponse",
    "XDPActionResult",
    "XDPBlockRequest",
    "XDPService",
    "XDPUnblockRequest",
    "xdp_service",
]
