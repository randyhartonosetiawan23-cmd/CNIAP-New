"""Security API Router - CNIAP Enterprise v2.

[SECURE SDLC] Security operations endpoints.
[OWASP A01:2021] Broken Access Control - Requires admin permissions.
[ZERO TRUST] All operations audited and validated.
"""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from structlog import get_logger

from app.api.deps import PermissionChecker, get_current_user
from app.domains.identity.models.auth_types_model import Permission
from app.domains.identity.models.user_model import AdminUser as User
from app.domains.security.services import xdp_service
from app.domains.security.services.spoofing_service import (
    SpoofingAlert,
    spoofing_service,
)
from app.domains.security.services.xdp_service import (
    BlockReason,
    XDPActionResponse,
)

logger = get_logger("router.security")

router = APIRouter(prefix="/security", tags=["Security"])


# ==============================================================================
# Schemas
# ==============================================================================


class XDPBlockIPRequest(BaseModel):
    """Request to block an IP address."""

    ip_address: str = Field(..., description="IPv4 address to block")
    reason: str = Field(default="manual", description="Reason for blocking")
    duration_seconds: int | None = Field(
        default=None,
        ge=1,
        le=31536000,  # 1 year max
        description="Auto-unblock after N seconds (None = permanent)",
    )


class XDPUnblockIPRequest(BaseModel):
    """Request to unblock an IP address."""

    ip_address: str = Field(..., description="IPv4 address to unblock")


class SpoofingCheckRequest(BaseModel):
    """Request to check for MAC spoofing."""

    lookback_minutes: int = Field(
        default=60,
        ge=1,
        le=1440,  # 24 hours max
        description="Time window to analyze",
    )


# ==============================================================================
# XDP Endpoints
# ==============================================================================


@router.post(
    "/xdp/block",
    response_model=XDPActionResponse,
    dependencies=[Depends(PermissionChecker(Permission.SECURITY_WRITE))],
    summary="Block IP at Kernel Level",
)
async def block_ip(
    request: XDPBlockIPRequest,
    current_user: Annotated[User, Depends(get_current_user)],
) -> XDPActionResponse:
    """
    Block an IP address using XDP/eBPF at kernel level.

    This provides high-performance packet filtering for:
    - DDoS mitigation
    - Brute force prevention
    - Policy violations

    Requires SECURITY_WRITE permission.
    """
    logger.info(
        "security.xdp.block_request",
        ip=request.ip_address,
        reason=request.reason,
        user=current_user.username,
    )

    try:
        reason = (
            BlockReason(request.reason)
            if request.reason in BlockReason.__members__.values()
            else request.reason
        )
    except ValueError:
        reason = request.reason

    response = await xdp_service.block_ip(
        ip_address=request.ip_address,
        reason=reason,
        duration_seconds=request.duration_seconds,
    )

    if not response.success:
        logger.warning(
            "security.xdp.block_failed",
            ip=request.ip_address,
            error=response.message,
            user=current_user.username,
        )

    return response


@router.post(
    "/xdp/unblock",
    response_model=XDPActionResponse,
    dependencies=[Depends(PermissionChecker(Permission.SECURITY_WRITE))],
    summary="Unblock IP from Kernel Filter",
)
async def unblock_ip(
    request: XDPUnblockIPRequest,
    current_user: Annotated[User, Depends(get_current_user)],
) -> XDPActionResponse:
    """
    Remove an IP address from XDP/eBPF blocklist.

    Requires SECURITY_WRITE permission.
    """
    logger.info(
        "security.xdp.unblock_request",
        ip=request.ip_address,
        user=current_user.username,
    )

    response = await xdp_service.unblock_ip(ip_address=request.ip_address)

    return response


@router.post(
    "/xdp/bulk-block",
    response_model=list[XDPActionResponse],
    dependencies=[Depends(PermissionChecker(Permission.SECURITY_WRITE))],
    summary="Bulk Block IPs",
)
async def bulk_block_ips(
    ip_addresses: list[str],
    reason: str = "policy_violation",
    current_user: Annotated[User, Depends(get_current_user)] = None,  # type: ignore[assignment]
) -> list[XDPActionResponse]:
    """
    Block multiple IP addresses at once.

    Maximum 100 IPs per request.
    """
    if len(ip_addresses) > 100:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Maximum 100 IPs per bulk request",
        )

    logger.info(
        "security.xdp.bulk_block_request",
        count=len(ip_addresses),
        reason=reason,
        user=current_user.username,
    )

    try:
        block_reason = BlockReason(reason)
    except ValueError:
        block_reason = BlockReason.POLICY_VIOLATION

    responses = await xdp_service.bulk_block(
        ip_addresses=ip_addresses,
        reason=block_reason,
    )

    return responses


# ==============================================================================
# Spoofing Detection Endpoints
# ==============================================================================


@router.post(
    "/spoofing/check",
    response_model=list[SpoofingAlert],
    dependencies=[Depends(PermissionChecker(Permission.SECURITY_READ))],
    summary="Check for MAC Spoofing",
)
async def check_spoofing(
    request: SpoofingCheckRequest,
    current_user: Annotated[User, Depends(get_current_user)],
) -> list[SpoofingAlert]:
    """
    Scan for potential MAC spoofing attempts.

    Detects:
    - User hopping (multiple users on same MAC)
    - Impossible travel (same MAC on different NAS)
    - Rapid IP changes
    """
    from app.db.session import async_session_factory

    logger.info(
        "security.spoofing.check_request",
        lookback_minutes=request.lookback_minutes,
        user=current_user.username,
    )

    async with async_session_factory() as session:
        alerts = await spoofing_service.check_mac_spoofing(
            session=session,
            lookback_minutes=request.lookback_minutes,
        )

    return alerts
