"""
Device Access Control Router - IP/MAC Blacklist Management.

[SECURITY] OWASP ASVS V2.8 - Zero Trust Access Control
[AUTH] Requires ADMIN permission
"""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.api import deps
from app.domains.identity.models.auth_types_model import Permission
from app.domains.topology.services.device_access_service import (
    BlacklistStats,
    IPRuleCreate,
    IPRuleRead,
    MACRuleCreate,
    MACRuleRead,
    device_access_service,
)
from app.utils.mac_vendor import get_device_type_hint, get_mac_vendor

router = APIRouter()


# ==============================================================================
# STATISTICS
# ==============================================================================


@router.get(
    "/stats",
    summary="Get Blacklist Statistics",
    dependencies=[Depends(deps.PermissionChecker(Permission.AUDIT_READ))],
)
async def get_blacklist_stats(
    session: deps.SessionDep,
) -> BlacklistStats:
    """Get IP and MAC blacklist/whitelist statistics."""
    return await device_access_service.get_stats(session)


# ==============================================================================
# IP RULES
# ==============================================================================


@router.get(
    "/ip",
    summary="List IP Rules",
    dependencies=[Depends(deps.PermissionChecker(Permission.AUDIT_READ))],
)
async def list_ip_rules(
    session: deps.SessionDep,
    rule_type: Annotated[
        str | None,
        Query(description="Filter: whitelist or blacklist"),
    ] = None,
    is_active: Annotated[
        bool | None,
        Query(description="Filter by active status"),
    ] = None,
    limit: int = 100,
) -> list[IPRuleRead]:
    """List all IP access rules."""
    rules = await device_access_service.list_ip_rules(
        session,
        rule_type=rule_type,
        is_active=is_active,
        limit=limit,
    )
    return [
        IPRuleRead(
            id=r.id,
            ip_address=r.ip_address,
            rule_type=r.rule_type,
            description=r.description,
            applies_to_role=r.applies_to_role,
            is_active=r.is_active,
            created_at=r.created_at,
            created_by=r.created_by,
        )
        for r in rules
    ]


@router.post(
    "/ip",
    summary="Create IP Rule",
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(deps.PermissionChecker(Permission.POLICY_WRITE))],
)
async def create_ip_rule(
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    rule_in: IPRuleCreate,
) -> IPRuleRead:
    """
    Create IP access rule.

    - **blacklist**: Block access from this IP
    - **whitelist**: Allow access only from whitelisted IPs
    """
    rule = await device_access_service.create_ip_rule(
        session,
        rule_in=rule_in,
        created_by=current_user.username,
    )
    return IPRuleRead(
        id=rule.id,
        ip_address=rule.ip_address,
        rule_type=rule.rule_type,
        description=rule.description,
        applies_to_role=rule.applies_to_role,
        is_active=rule.is_active,
        created_at=rule.created_at,
        created_by=rule.created_by,
    )


@router.delete(
    "/ip/{rule_id}",
    summary="Delete IP Rule",
    dependencies=[Depends(deps.PermissionChecker(Permission.POLICY_WRITE))],
)
async def delete_ip_rule(
    session: deps.SessionDep,
    rule_id: int,
) -> dict:
    """Delete IP access rule."""
    deleted = await device_access_service.delete_ip_rule(session, rule_id=rule_id)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="IP rule not found",
        )
    return {"message": "IP rule deleted", "id": rule_id}


@router.patch(
    "/ip/{rule_id}/toggle",
    summary="Toggle IP Rule",
    dependencies=[Depends(deps.PermissionChecker(Permission.POLICY_WRITE))],
)
async def toggle_ip_rule(
    session: deps.SessionDep,
    rule_id: int,
    is_active: bool,
) -> IPRuleRead:
    """Enable or disable IP rule."""
    rule = await device_access_service.toggle_ip_rule(
        session,
        rule_id=rule_id,
        is_active=is_active,
    )
    if not rule:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="IP rule not found",
        )
    return IPRuleRead(
        id=rule.id,
        ip_address=rule.ip_address,
        rule_type=rule.rule_type,
        description=rule.description,
        applies_to_role=rule.applies_to_role,
        is_active=rule.is_active,
        created_at=rule.created_at,
        created_by=rule.created_by,
    )


# ==============================================================================
# MAC RULES
# ==============================================================================


@router.get(
    "/mac",
    summary="List MAC Rules",
    dependencies=[Depends(deps.PermissionChecker(Permission.AUDIT_READ))],
)
async def list_mac_rules(
    session: deps.SessionDep,
    rule_type: Annotated[
        str | None,
        Query(description="Filter: whitelist or blacklist"),
    ] = None,
    is_active: Annotated[
        bool | None,
        Query(description="Filter by active status"),
    ] = None,
    limit: int = 100,
) -> list[MACRuleRead]:
    """List all MAC access rules."""
    rules = await device_access_service.list_mac_rules(
        session,
        rule_type=rule_type,
        is_active=is_active,
        limit=limit,
    )
    # [ENRICHMENT] Add vendor info to MAC rules
    results = []
    for r in rules:
        vendor = get_mac_vendor(r.mac_address)
        device_type = get_device_type_hint(vendor)
        results.append(
            MACRuleRead(
                id=r.id,
                mac_address=r.mac_address,
                vendor=vendor,
                device_type=device_type,
                rule_type=r.rule_type,
                reason=r.reason,
                username=r.username,
                description=r.description,
                is_active=r.is_active,
                expires_at=r.expires_at,
                created_at=r.created_at,
                created_by=r.created_by,
            ),
        )
    return results


@router.post(
    "/mac",
    summary="Create MAC Rule",
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(deps.PermissionChecker(Permission.POLICY_WRITE))],
)
async def create_mac_rule(
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    rule_in: MACRuleCreate,
) -> MACRuleRead:
    """
    Create MAC access rule.

    - **blacklist**: Block device with this MAC
    - **whitelist**: Allow only whitelisted devices

    MAC format: Auto-normalized to AA:BB:CC:DD:EE:FF
    """
    rule = await device_access_service.create_mac_rule(
        session,
        rule_in=rule_in,
        created_by=current_user.username,
    )
    # [ENRICHMENT] Add vendor info
    vendor = get_mac_vendor(rule.mac_address)
    device_type = get_device_type_hint(vendor)
    return MACRuleRead(
        id=rule.id,
        mac_address=rule.mac_address,
        vendor=vendor,
        device_type=device_type,
        rule_type=rule.rule_type,
        reason=rule.reason,
        username=rule.username,
        description=rule.description,
        is_active=rule.is_active,
        expires_at=rule.expires_at,
        created_at=rule.created_at,
        created_by=rule.created_by,
    )


@router.delete(
    "/mac/{rule_id}",
    summary="Delete MAC Rule",
    dependencies=[Depends(deps.PermissionChecker(Permission.POLICY_WRITE))],
)
async def delete_mac_rule(
    session: deps.SessionDep,
    rule_id: int,
) -> dict:
    """Delete MAC access rule."""
    deleted = await device_access_service.delete_mac_rule(session, rule_id=rule_id)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="MAC rule not found",
        )
    return {"message": "MAC rule deleted", "id": rule_id}


@router.get(
    "/mac/check/{mac_address}",
    summary="Check MAC Access",
    dependencies=[Depends(deps.PermissionChecker(Permission.AUDIT_READ))],
)
async def check_mac_access(
    session: deps.SessionDep,
    mac_address: str,
) -> dict:
    """
    Check if a MAC address is allowed.

    Returns:
    - allowed: True if device can access
    - reason: Reason if blocked
    """
    allowed, reason = await device_access_service.check_mac_allowed(
        session,
        mac_address,
    )
    # [ENRICHMENT] Add vendor info to response
    vendor = get_mac_vendor(mac_address)
    device_type = get_device_type_hint(vendor)
    return {
        "mac_address": mac_address,
        "vendor": vendor,
        "device_type": device_type,
        "allowed": allowed,
        "reason": reason,
        "status": "allowed" if allowed else "blocked",
    }
