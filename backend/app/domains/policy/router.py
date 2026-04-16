from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import func
from sqlmodel import select

from app.api import deps
from app.domains.identity.models.auth_types_model import Permission
from app.domains.policy.models.policy import PolicyObject, PolicyRule, PolicyScope
from app.domains.policy.schemas.policy import (
    PolicyObjectCreate,
    PolicyObjectRead,
    PolicyObjectUpdate,
    PolicyRuleCreate,
    PolicyRulePublic,
    PolicyRuleUpdate,
)
from app.domains.policy.services.deployment_service import deployment_service
from app.domains.policy.services.policy_service import policy_service
from app.services.base import CRUDBase

router = APIRouter()

policy_object_service = CRUDBase(PolicyObject)

# ... (Existing code)


@router.post(
    "/evaluate-all",
    summary="Evaluate All Scopes",
    description="Evaluate all policy scopes for a context",
    dependencies=[Depends(deps.PermissionChecker(Permission.POLICY_READ))],
)
async def evaluate_all_scopes(
    *,
    session: deps.SessionDep,
    context: dict[str, Any],
) -> dict[str, str | list]:
    """
    Evaluate all policy scopes (authorization, accounting, post_auth, coa)
    for a given context.

    Returns results for each scope.
    """
    results = await policy_service.evaluate_all_scopes(session, context)
    return {"status": "success", "data": results}


@router.get(
    "/stats",
    dependencies=[Depends(deps.PermissionChecker(Permission.POLICY_READ))],
)
async def get_policy_stats(session: deps.SessionDep) -> dict[str, Any]:
    """Get policy engine statistics."""
    # Total Rules
    total_query = select(func.count(PolicyRule.id))
    total_exec = await session.execute(total_query)
    total_rules = total_exec.scalar() or 0

    # Active Rules
    active_query = select(func.count(PolicyRule.id)).where(PolicyRule.is_active)
    active_exec = await session.execute(active_query)
    active_rules = active_exec.scalar() or 0

    # A/B Tests Running
    ab_query = select(func.count(PolicyRule.id)).where(
        PolicyRule.is_active,
        PolicyRule.ab_test_enabled,
    )
    ab_exec = await session.execute(ab_query)
    ab_tests = ab_exec.scalar() or 0

    # Total Hits
    hits_query = select(func.sum(PolicyRule.hit_count))
    hits_exec = await session.execute(hits_query)
    total_hits = hits_exec.scalar() or 0

    # Scopes Count
    scopes_query = select(PolicyRule.scope, func.count(PolicyRule.id)).group_by(
        PolicyRule.scope,
    )
    scopes_exec = await session.execute(scopes_query)
    scopes_data = scopes_exec.all()

    return {
        "total_rules": total_rules,
        "active_rules": active_rules,
        "total_hits": total_hits,
        "ab_tests_running": ab_tests,
        "scopes_distribution": dict(scopes_data),
    }


# ==============================================================================
# POLICY OBJECTS (Domain Lists / IP Lists)
# ==============================================================================


@router.get(
    "/objects",
    dependencies=[Depends(deps.PermissionChecker(Permission.POLICY_READ))],
)
async def read_policy_objects(
    session: deps.SessionDep,
    skip: int = 0,
    limit: int = 100,
) -> list[PolicyObjectRead]:
    """List reusable policy objects (domain lists, ip lists)."""
    return await policy_object_service.get_multi(session, skip=skip, limit=limit)


@router.post(
    "/objects",
    dependencies=[Depends(deps.PermissionChecker(Permission.POLICY_WRITE))],
    status_code=status.HTTP_201_CREATED,
)
async def create_policy_object(
    *,
    session: deps.SessionDep,
    obj_in: PolicyObjectCreate,
) -> PolicyObjectRead:
    """Create a new policy object."""
    return await policy_object_service.create(session, obj_in=obj_in)


@router.patch(
    "/objects/{obj_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.POLICY_WRITE))],
)
async def update_policy_object(
    *,
    session: deps.SessionDep,
    obj_id: int,
    obj_in: PolicyObjectUpdate,
) -> PolicyObjectRead:
    """Update a policy object."""
    obj = await policy_object_service.get(session, id=obj_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Policy Object not found")
    return await policy_object_service.update(session, db_obj=obj, obj_in=obj_in)


@router.delete(
    "/objects/{obj_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.POLICY_WRITE))],
)
async def delete_policy_object(
    *,
    session: deps.SessionDep,
    obj_id: int,
) -> PolicyObjectRead:
    """Delete a policy object."""
    obj = await policy_object_service.get(session, id=obj_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Policy Object not found")
    return await policy_object_service.remove(session, id=obj_id)


# ==============================================================================
# SCHEMAS
# ==============================================================================


class PolicyEvaluateRequest(BaseModel):
    """Request schema for policy evaluation."""

    scope: PolicyScope
    context: dict[str, Any]


class PolicyEvaluateResponse(BaseModel):
    """Response schema for policy evaluation."""

    decision: str
    matched_rule: dict[str, Any] | None
    actions: list[dict[str, Any]]
    reason: str


# ==============================================================================
# POLICY RULES
# ==============================================================================
@router.get(
    "/rules",
    dependencies=[Depends(deps.PermissionChecker(Permission.POLICY_READ))],
)
async def read_policy_rules(
    session: deps.SessionDep,
    skip: int = 0,
    limit: int = 100,
) -> list[PolicyRulePublic]:
    rules = await policy_service.get_multi(session, skip=skip, limit=limit)
    return [PolicyRulePublic.model_validate(r) for r in rules]


@router.post(
    "/rules",
    dependencies=[Depends(deps.PermissionChecker(Permission.POLICY_WRITE))],
    status_code=status.HTTP_201_CREATED,
)
async def create_policy_rule(
    *,
    session: deps.SessionDep,
    rule_in: PolicyRuleCreate,
    current_user: deps.CurrentUserDep,
) -> PolicyRulePublic:
    rule = await policy_service.create(
        session,
        obj_in=rule_in,
        created_by=current_user.username,
    )
    return PolicyRulePublic.model_validate(rule)


@router.get(
    "/rules/{rule_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.POLICY_READ))],
)
async def read_policy_rule(
    rule_id: int,
    session: deps.SessionDep,
) -> PolicyRulePublic:
    rule = await policy_service.get(session, id=rule_id)
    if not rule:
        raise HTTPException(status_code=404, detail="Policy Rule not found")
    return PolicyRulePublic.model_validate(rule)


@router.patch(
    "/rules/{rule_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.POLICY_WRITE))],
)
async def update_policy_rule(
    *,
    session: deps.SessionDep,
    rule_id: int,
    rule_in: PolicyRuleUpdate,
    current_user: deps.CurrentUserDep,
) -> PolicyRulePublic:
    rule = await policy_service.get(session, id=rule_id)
    if not rule:
        raise HTTPException(status_code=404, detail="Policy Rule not found")
    updated = await policy_service.update(
        session,
        db_obj=rule,
        obj_in=rule_in,
        updated_by=current_user.username,
    )
    return PolicyRulePublic.model_validate(updated)


@router.delete(
    "/rules/{rule_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.POLICY_WRITE))],
)
async def delete_policy_rule(
    *,
    session: deps.SessionDep,
    rule_id: int,
) -> PolicyRulePublic:
    rule = await policy_service.get(session, id=rule_id)
    if not rule:
        raise HTTPException(status_code=404, detail="Policy Rule not found")
    deleted = await policy_service.remove(session, id=rule_id)
    return PolicyRulePublic.model_validate(deleted)


# ==============================================================================
# POLICY EVALUATION (Zero Trust Engine)
# ==============================================================================


@router.post(
    "/evaluate",
    summary="Evaluate Policy",
    description="Evaluate active policies against a given context (Zero Trust Engine)",
    dependencies=[Depends(deps.PermissionChecker(Permission.POLICY_READ))],
)
async def evaluate_policy(
    *,
    session: deps.SessionDep,
    request: PolicyEvaluateRequest,
) -> PolicyEvaluateResponse:
    """
    Evaluate active policies against a given context.

    Example context for RADIUS authorization:
    ```json
    {
        "scope": "authorization",
        "context": {
            "User-Name": "john.doe@example.com",
            "NAS-IP-Address": "203.0.113.1",
            "Called-Station-Id": "AA-BB-CC-DD-EE-FF",
            "Framed-IP-Address": "192.0.2.100"
        }
    }
    ```

    Returns:
    - decision: "permit" or "deny"
    - matched_rule: Details of the matched rule (if any)
    - actions: List of actions to execute
    - reason: Human-readable explanation
    """
    result = await policy_service.evaluate_context(
        session,
        scope=request.scope,
        context=request.context,
    )

    return PolicyEvaluateResponse(**result)


@router.post(
    "/deploy",
    summary="Deploy Policies to Network",
    description="Push all active policies to enforcement engines (Rust/Go)",
    dependencies=[Depends(deps.PermissionChecker(Permission.POLICY_WRITE))],
)
async def deploy_policies(
    session: deps.SessionDep,
) -> dict[str, Any]:
    """
    Trigger immediate deployment of policies.
    """
    return await deployment_service.deploy_all(session)


# ==============================================================================
# AUTOMATION INTEGRATION ENDPOINTS
# ==============================================================================


class DeviceDeployRequest(BaseModel):
    """Request to deploy policy to specific devices."""

    policy_id: int
    device_ids: list[int] | None = None
    vendor_filter: str | None = None
    dry_run: bool = True


class FullSyncRequest(BaseModel):
    """Request for full policy sync to all devices."""

    dry_run: bool = True


@router.post(
    "/deploy-to-devices",
    summary="Deploy Policy to Network Devices",
    description="Deploy a specific policy to network devices via Nornir",
    dependencies=[Depends(deps.PermissionChecker(Permission.POLICY_WRITE))],
)
async def deploy_policy_to_devices(
    session: deps.SessionDep,
    request: DeviceDeployRequest,
) -> dict[str, Any]:
    """
    Deploy a policy to specific network devices.

    Uses vendor templates to generate device-specific ACL commands
    and pushes via Nornir/SSH.

    Args:
        policy_id: ID of the policy to deploy
        device_ids: Optional list of specific device IDs (default: all)
        vendor_filter: Optional filter by vendor (cisco, mikrotik, etc.)
        dry_run: If True, only validate without applying (default: True)
    """
    from app.domains.policy.services.automation_bridge import policy_automation_bridge

    # Fetch policy
    policy = await session.get(PolicyRule, request.policy_id)
    if not policy:
        raise HTTPException(status_code=404, detail="Policy not found")

    if not policy.is_active:
        raise HTTPException(status_code=400, detail="Policy is not active")

    return await policy_automation_bridge.deploy_policy_bulk(
        session=session,
        policy=policy,
        device_ids=request.device_ids,
        vendor_filter=request.vendor_filter,
        dry_run=request.dry_run,
    )


@router.post(
    "/sync-all",
    summary="Full Policy Sync to All Devices",
    description="Sync all active policies to all network devices",
    dependencies=[Depends(deps.PermissionChecker(Permission.POLICY_WRITE))],
)
async def sync_all_policies(
    session: deps.SessionDep,
    request: FullSyncRequest,
) -> dict[str, Any]:
    """
    Full synchronization: Deploy all active, enforced policies to all devices.

    Use cases:
    - Initial setup
    - Recovery after device reboot
    - Scheduled reconciliation
    """
    from app.domains.policy.services.automation_bridge import policy_automation_bridge

    return await policy_automation_bridge.sync_all_policies(
        session=session,
        dry_run=request.dry_run,
    )


@router.delete(
    "/{policy_id}/remove-from-devices",
    summary="Remove Policy from Devices",
    description="Remove deployed ACLs for a policy from network devices",
    dependencies=[Depends(deps.PermissionChecker(Permission.POLICY_DELETE))],
)
async def remove_policy_from_devices(
    session: deps.SessionDep,
    policy_id: int,
    device_ids: list[int] | None = None,
) -> dict[str, Any]:
    """
    Remove a policy's ACL from network devices.

    Args:
        policy_id: ID of the policy to remove
        device_ids: Optional list of device IDs (default: all)
    """
    from app.domains.policy.services.automation_bridge import policy_automation_bridge

    policy = await session.get(PolicyRule, policy_id)
    if not policy:
        raise HTTPException(status_code=404, detail="Policy not found")

    return await policy_automation_bridge.remove_policy_from_devices(
        session=session,
        policy=policy,
        device_ids=device_ids,
    )


@router.get(
    "/supported-vendors",
    summary="Get Supported Vendors",
    description="List all vendors with ACL template support",
)
async def get_supported_vendors() -> dict[str, Any]:
    """
    Get list of vendors supported by the policy enforcement system.
    """
    from app.domains.policy.services.vendor_templates.base import VendorType

    vendors = [
        {
            "id": v.value,
            "name": v.name.replace("_", " ").title(),
            "features": _get_vendor_features(v),
        }
        for v in VendorType
        if v != VendorType.GENERIC
    ]

    return {
        "count": len(vendors),
        "vendors": vendors,
    }


def _get_vendor_features(vendor: object) -> list[str]:
    """Get feature list for a vendor."""
    from app.domains.policy.services.vendor_templates.base import VendorType as VT

    features_map = {
        VT.CISCO_IOS: ["Extended ACL", "Wildcard Masks", "Interface Apply"],
        VT.CISCO_IOSXE: ["Extended ACL", "Wildcard Masks", "Interface Apply"],
        VT.MIKROTIK: ["Firewall Filter", "Address Lists", "REST API"],
        VT.UBIQUITI: ["iptables", "EdgeOS CLI", "Zone Firewall"],
        VT.UNIFI: ["iptables", "Zone Firewall"],
        VT.RUIJIE: ["Extended ACL", "Cisco-Compatible"],
        VT.ARUBA: ["Role-Based ACL", "Session ACL", "ArubaOS-CX"],
        VT.JUNIPER: ["JUNOS Filter", "SRX Security Policy", "Interface Apply"],
    }
    return features_map.get(vendor, ["Basic ACL"])


# ==============================================================================
# HISTORY & ROLLBACK ENDPOINTS
# ==============================================================================


@router.get(
    "/history",
    summary="Get Deployment History",
    description="Get recent policy deployment history",
    dependencies=[Depends(deps.PermissionChecker(Permission.POLICY_READ))],
)
async def get_deployment_history(
    limit: int = 10,
) -> dict[str, Any]:
    """Get recent policy deployments."""
    from app.domains.policy.services.history_service import get_history_storage

    storage = get_history_storage()
    history = storage.get_all(limit=limit)

    return {
        "count": len(history),
        "deployments": [h.model_dump() for h in history],
    }


class RollbackRequest(BaseModel):
    """Request to rollback to a previous version."""

    target_version: int
    confirm: bool = False


@router.post(
    "/rollback/preview",
    summary="Preview Rollback",
    description="Preview what would change if rolling back to a version",
    dependencies=[Depends(deps.PermissionChecker(Permission.POLICY_WRITE))],
)
async def preview_rollback(
    session: deps.SessionDep,
    target_version: int,
) -> dict[str, Any]:
    """Preview rollback changes without applying."""
    from app.domains.policy.services.history_service import policy_rollback_service

    return await policy_rollback_service.preview_rollback(session, target_version)


@router.post(
    "/rollback/execute",
    summary="Execute Rollback",
    description="Rollback policies to a previous version",
    dependencies=[Depends(deps.PermissionChecker(Permission.POLICY_DELETE))],
)
async def execute_rollback(
    session: deps.SessionDep,
    request: RollbackRequest,
    current_user: deps.CurrentUserDep,
) -> dict[str, Any]:
    """Execute rollback to a previous version."""
    from app.domains.policy.services.history_service import policy_rollback_service

    if not request.confirm:
        raise HTTPException(
            status_code=400,
            detail="Must confirm rollback with confirm=true",
        )

    return await policy_rollback_service.execute_rollback(
        session=session,
        target_version=request.target_version,
        executed_by=current_user.username,
    )


# ==============================================================================
# DEAD LETTER QUEUE ENDPOINTS
# ==============================================================================


@router.get(
    "/dlq/stats",
    summary="Get DLQ Statistics",
    description="Get dead letter queue statistics",
    dependencies=[Depends(deps.PermissionChecker(Permission.POLICY_READ))],
)
async def get_dlq_stats() -> dict[str, Any]:
    """Get dead letter queue statistics."""
    from app.domains.policy.services.dlq_service import dlq_service

    return dlq_service.get_stats()


@router.get(
    "/dlq/messages",
    summary="Get DLQ Messages",
    description="Get dead letter queue messages",
    dependencies=[Depends(deps.PermissionChecker(Permission.POLICY_READ))],
)
async def get_dlq_messages(
    queue_filter: str | None = None,
    limit: int = 50,
) -> dict[str, Any]:
    """Get dead letter messages."""
    from app.domains.policy.services.dlq_service import dlq_service

    messages = dlq_service.storage.get_all(
        queue_filter=queue_filter,
        limit=limit,
    )

    return {
        "count": len(messages),
        "messages": [m.model_dump() for m in messages],
    }


@router.post(
    "/dlq/{message_id}/retry",
    summary="Retry DLQ Message",
    description="Retry a dead letter message",
    dependencies=[Depends(deps.PermissionChecker(Permission.POLICY_WRITE))],
)
async def retry_dlq_message(
    message_id: str,
) -> dict[str, Any]:
    """Retry a failed message."""
    from app.domains.policy.services.dlq_service import dlq_service

    return await dlq_service.retry_message(message_id)


@router.delete(
    "/dlq/{message_id}",
    summary="Acknowledge DLQ Message",
    description="Remove a message from DLQ without retrying",
    dependencies=[Depends(deps.PermissionChecker(Permission.POLICY_DELETE))],
)
async def acknowledge_dlq_message(
    message_id: str,
) -> dict[str, Any]:
    """Acknowledge and remove a dead letter message."""
    from app.domains.policy.services.dlq_service import dlq_service

    success = dlq_service.acknowledge(message_id)
    if success:
        return {"success": True, "message": "Message acknowledged"}
    raise HTTPException(status_code=404, detail="Message not found")
