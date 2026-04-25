from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import or_, select

from app.api import deps
from app.domains.automation.schemas.automation import (
    AutomationResponse,
    BackupBatchRequest,
)
from app.domains.automation.services.nornir_service import NornirService
from app.domains.automation.services.security import (
    SecureBackupRequest,
    SecureCommandRequest,
    SecurePushRequest,
    audit_log,
    sanitize_output,
)
from app.domains.identity.models.auth_types_model import Permission
from app.domains.radius.models.radius_models import Nas

router = APIRouter()


# ==============================================================================
# DEVICE OPERATIONS (Nornir + Backup Service)
# ==============================================================================


@router.post(
    "/backup",
    dependencies=[Depends(deps.PermissionChecker(Permission.DEVICE_CONFIG))],
)
async def backup_device(
    request: SecureBackupRequest,
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
) -> AutomationResponse:
    """Backup running config from a single device via SSH/NAPALM (Snapshotted)."""
    # 1. Resolve Device ID (Nas)
    # Search by nasname (primary) or shortname
    stmt = select(Nas).where(
        or_(Nas.nasname == request.device_name, Nas.shortname == request.device_name),
    )
    nas = (await session.execute(stmt)).scalar_one_or_none()

    if not nas:
        # [SECURITY] Don't reveal too much, but for ops, device missing is 404
        raise HTTPException(
            status_code=404,
            detail=f"Device '{request.device_name}' not found in inventory",
        )

    # 2. Call Backup Service (Encapsulates Nornir + Snapshotting)
    from app.domains.automation.services.backup_service import (
        BackupRequest,
        backup_service,
    )

    backup_req = BackupRequest(
        device_id=nas.id,
        device_name=nas.nasname,
        backup_type="running",
        triggered_by=current_user.username,
    )

    result = await backup_service.create_manual_backup(session, backup_req)

    # 3. Audit Logging (OWASP A09)
    audit_log(
        event_type="automation",
        action="backup",
        status="success" if result.success else "failure",
        user=current_user,
        device_name=request.device_name,
        details={
            "snapshot_id": str(result.snapshot_id) if result.snapshot_id else None,
        },
    )

    if not result.success:
        raise HTTPException(status_code=400, detail=result.error)

    return AutomationResponse(
        success=True,
        message=f"Backup completed for {request.device_name}",
        data={
            "device": request.device_name,
            "snapshot_id": result.snapshot_id,
            "size_bytes": result.size_bytes,
        },
    )


@router.post(
    "/backup/batch",
    dependencies=[Depends(deps.PermissionChecker(Permission.DEVICE_CONFIG))],
)
async def backup_batch(
    request: BackupBatchRequest,
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
) -> AutomationResponse:
    """Backup running config from multiple devices (Snapshotted)."""
    # 1. Select Candidates from Inventory
    query = select(Nas).where(Nas.is_deleted.is_(False))

    if request.vendor:
        query = query.where(Nas.type_ == request.vendor.lower())

    # NOTE: Group filtering via tags is an approximation for now
    if request.group:
        query = query.where(Nas.tags.contains([request.group]))

    devices_db = (await session.execute(query)).scalars().all()

    if not devices_db:
        return AutomationResponse(
            success=True,
            message="No devices matching criteria found.",
            data={"total": 0, "succeeded": 0, "failed": 0},
        )

    # 2. Prepare Device List for Service
    device_list = [{"id": d.id, "name": d.nasname} for d in devices_db]

    # 3. Execute Batch (Sequential for Safety + Snapshotting)
    from app.domains.automation.services.backup_service import backup_service

    result = await backup_service.backup_batch(
        session,
        devices=device_list,
        triggered_by=current_user.username,
    )

    return AutomationResponse(
        success=True,
        message=f"Batch backup completed: {result.success}/{result.total}",
        data={
            "total": result.total,
            "succeeded": result.success,
            "failed": result.failed,
            "details": [
                {
                    "device": r.device_name,
                    "success": r.success,
                    "snapshot_id": str(r.snapshot_id) if r.snapshot_id else None,
                    "error": r.error,
                }
                for r in result.results
            ],
        },
    )


@router.post(
    "/command",
    dependencies=[Depends(deps.PermissionChecker(Permission.DEVICE_CONFIG))],
)
async def run_command(
    request: SecureCommandRequest,
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
) -> AutomationResponse:
    """Execute ad-hoc command on a network device (injection-protected)."""
    service = NornirService(session)
    await service.initialize()

    result = await service.run_command(request.device_name, request.command)

    # Audit log (OWASP A09)
    audit_log(
        event_type="automation",
        action="command",
        status="success" if result["success"] else "failure",
        user=current_user,
        device_name=request.device_name,
        details={"command": request.command[:50]},  # Truncate for log
    )

    if not result["success"]:
        raise HTTPException(status_code=400, detail=result.get("error"))

    # Sanitize output to mask credentials
    output = sanitize_output(result.get("output", ""))

    return AutomationResponse(
        success=True,
        message="Command executed",
        data={"device": request.device_name, "output": output},
    )


@router.post(
    "/push",
    dependencies=[Depends(deps.PermissionChecker(Permission.DEVICE_CONFIG))],
)
async def push_config(
    request: SecurePushRequest,
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
) -> AutomationResponse:
    """Push configuration to a device (validated, use dry_run=true first)."""
    service = NornirService(session)
    await service.initialize()

    result = await service.push_config(
        request.device_name,
        request.config,
        request.dry_run,
    )

    # Audit log (OWASP A09)
    audit_log(
        event_type="automation",
        action="push",
        status="success" if result["success"] else "failure",
        user=current_user,
        device_name=request.device_name,
        details={"dry_run": request.dry_run, "config_length": len(request.config)},
    )

    if not result["success"]:
        raise HTTPException(status_code=400, detail=result.get("error"))

    return AutomationResponse(
        success=True,
        message="Config pushed" if not request.dry_run else "Dry run completed",
        data={"device": request.device_name, "diff": result.get("diff", "")},
    )


@router.get("/vendors")
async def list_vendors() -> dict[str, Any]:
    """Get list of supported network device vendors."""
    from app.domains.automation.services.inventory_plugin import VENDOR_PLATFORM_MAP

    vendors = [
        {
            "vendor": v,
            "napalm": c.get("napalm"),
            "netmiko": c.get("netmiko"),
            "preferred": c.get("preferred"),
        }
        for v, c in VENDOR_PLATFORM_MAP.items()
    ]
    return {"vendors": vendors, "total": len(vendors)}


@router.get(
    "/recent",
    dependencies=[Depends(deps.PermissionChecker(Permission.DEVICE_CONFIG))],
    summary="Get Recent Automation Tasks",
)
async def get_recent_tasks(
    session: deps.SessionDep,
    limit: int = 10,
) -> dict[str, Any]:
    """
    Return recently executed automation tasks for the SystemAutomationWidget.
    Queries audit logs for automation-related actions.
    Shape: { tasks: [{ id, name, type, status, target, timestamp, duration }] }
    """
    try:
        from sqlalchemy import text as sa_text

        result = await session.execute(
            sa_text("""
                SELECT
                    id::text,
                    action,
                    created_at,
                    username,
                    details
                FROM audit_logs
                WHERE action LIKE 'automation.%'
                   OR action LIKE 'radius.coa.%'
                   OR action LIKE 'device.%'
                ORDER BY created_at DESC
                LIMIT :limit
            """),
            {"limit": limit},
        )
        rows = result.fetchall()
        tasks = [
            {
                "id": row[0],
                "name": row[1].replace(".", " ").title(),
                "type": "command"
                if "command" in row[1]
                else "backup"
                if "backup" in row[1]
                else "config_push",
                "status": "success",
                "target": row[3] or "system",
                "timestamp": row[2].isoformat() if row[2] else None,
                "duration": None,
            }
            for row in rows
        ]
        return {"tasks": tasks}
    except Exception:
        return {"tasks": []}
