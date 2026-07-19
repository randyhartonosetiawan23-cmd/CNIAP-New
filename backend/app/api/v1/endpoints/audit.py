# [DATE: 2026-07-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Resolve FastAPI route annotation types at runtime.
# REASON  : Pydantic 2.13 requires endpoint types while generating OpenAPI.
# IMPACT  : OpenAPI metadata only; HTTP request and response contracts unchanged.
# REF     : none

from datetime import datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.api.deps import CurrentUserDep, PermissionChecker, SessionDep
from app.domains.identity.models.auth_types_model import Permission
from app.domains.identity.models.user_model import AdminRole
from app.domains.observability.schemas.audit_schema import (
    AuditLogListResponse,
    AuditLogRead,
)
from app.domains.observability.services.audit_service import audit_service

"""
Audit Endpoints - CNIAP Enterprise v0.9
Purpose: Security logging, IP access control, audit trail viewing

Permissions:
- Audit logs: SUPER_ADMIN only
- IP rules: SUPER_ADMIN only
"""

router = APIRouter()


def require_super_admin(user: CurrentUserDep) -> None:
    """Check if user is SUPER_ADMIN."""
    if user.admin_role != AdminRole.SUPER_ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Super admin access required",
        )


# =============================================================================
# AUDIT LOGS
# =============================================================================


@router.get(
    "/logs",
    summary="Get Audit Logs",
    dependencies=[Depends(PermissionChecker(Permission.AUDIT_READ))],
    response_model=AuditLogListResponse,
)
async def get_audit_logs(
    session: SessionDep,
    current_user: CurrentUserDep,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
    offset: Annotated[int, Query(ge=0)] = 0,
    user_id: int | None = None,
    action: str | None = None,
    action_types: Annotated[
        str | None,
        Query(description="Comma-separated list of actions"),
    ] = None,
    entity_type: str | None = None,
    severity: str | None = None,
    start_date: datetime | None = None,
    end_date: datetime | None = None,
) -> AuditLogListResponse:
    """Get audit logs with filtering.

    Requires AUDIT_READ permission (Operators/Admin acceptable).
    Returns a typed ``AuditLogListResponse`` with ``items``, ``total``,
    ``page``, and ``page_size`` fields.
    """
    logs_raw = await audit_service.get_recent_logs(
        session,
        limit=limit,
        offset=offset,
        user_id=user_id,
        action=[a.strip() for a in action_types.split(",")] if action_types else action,
        entity_type=entity_type,
        severity=severity,
        start_date=start_date,
        end_date=end_date,
    )

    total = await audit_service.get_logs_count(
        session,
        start_date=start_date,
        end_date=end_date,
    )

    page = offset // limit + 1 if limit > 0 else 1

    return AuditLogListResponse(
        items=[AuditLogRead.model_validate(log) for log in logs_raw],
        total=total,
        page=page,
        page_size=limit,
    )


@router.get("/logs/count", summary="Get Audit Logs Count")
async def get_logs_count(
    session: SessionDep,
    current_user: CurrentUserDep,
    start_date: datetime | None = None,
    end_date: datetime | None = None,
) -> dict[str, Any]:
    """Get total count of audit logs."""
    require_super_admin(current_user)

    count = await audit_service.get_logs_count(
        session,
        start_date=start_date,
        end_date=end_date,
    )

    return {"status": "success", "count": count}


# =============================================================================
# IP ACCESS CONTROL
# =============================================================================


@router.get("/ip-rules", summary="Get IP Access Rules")
async def get_ip_rules(
    session: SessionDep,
    current_user: CurrentUserDep,
    rule_type: str | None = None,
    is_active: bool | None = None,
) -> dict[str, Any]:
    """Get all IP access control rules."""
    require_super_admin(current_user)

    rules = await audit_service.get_ip_rules(
        session,
        rule_type=rule_type,
        is_active=is_active,
    )

    return {"status": "success", "data": rules}


@router.post(
    "/ip-rules",
    summary="Create IP Access Rule",
    status_code=status.HTTP_201_CREATED,
)
async def create_ip_rule(
    session: SessionDep,
    current_user: CurrentUserDep,
    ip_address: str,
    rule_type: str,
    description: str | None = None,
    applies_to_role: str | None = None,
) -> dict[str, Any]:
    """Create a new IP access control rule.

    Args:
        ip_address: Single IP or CIDR range
        rule_type: 'whitelist' or 'blacklist'

    """
    require_super_admin(current_user)

    try:
        rule = await audit_service.add_ip_rule(
            session,
            ip_address=ip_address,
            rule_type=rule_type,
            description=description,
            applies_to_role=applies_to_role,
            created_by=current_user.username,
        )
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e),
        ) from e
    else:
        return {"status": "success", "data": rule}


@router.delete("/ip-rules/{rule_id}", summary="Delete IP Access Rule")
async def delete_ip_rule(
    session: SessionDep,
    current_user: CurrentUserDep,
    rule_id: int,
) -> dict[str, Any]:
    """Delete an IP access control rule."""
    require_super_admin(current_user)

    success = await audit_service.remove_ip_rule(session, rule_id)

    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Rule not found",
        )

    return {"status": "success", "message": "Rule deleted"}


# =============================================================================
# RATE LIMITING CHECK
# =============================================================================


@router.get("/rate-limit/check", summary="Check Rate Limit Status")
async def check_rate_limit(
    session: SessionDep,
    current_user: CurrentUserDep,
    username: str | None = None,
    ip_address: str | None = None,
) -> dict[str, Any]:
    """Check if a user or IP is rate limited."""
    require_super_admin(current_user)

    is_limited, reason = await audit_service.is_rate_limited(
        session,
        username=username,
        ip_address=ip_address,
    )

    return {
        "status": "success",
        "is_rate_limited": is_limited,
        "reason": reason,
    }
