"""
RADIUS Endpoints - CNIAP v2.3.0
Purpose: NAS management, user CRUD, session control, CoA

Security Standards:
- OWASP ASVS V4 (Access Control)
- Zero Trust: Verify every request
- RFC 3576/5176: CoA support
"""

import json
from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING, Annotated, Any

import structlog
from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, status
from pydantic import BaseModel, SecretStr
from sqlalchemy import func
from sqlmodel import distinct, select

from app.api import deps
from app.domains.identity.models.auth_types_model import Permission
from app.domains.observability.services.audit_service import audit_service
from app.domains.radius.models import RadAcct, RadCheck, RadiusProfile, RadUserGroup
from app.domains.radius.schemas.nas import NasCreate, NasRead, NasUpdate
from app.domains.radius.services.nas_service import nas_service
from app.domains.radius.services.radius_coa_service import radius_coa_service
from app.domains.radius.services.radius_service import radius_service

if TYPE_CHECKING:
    from app.domains.radius.schemas.radius_user import (
        RadiusUserCreate,
        RadiusUserRead,
        RadiusUserUpdate,
    )
    from app.domains.radius.services.import_service import ImportResult
    from app.domains.radius.services.nas_import_service import NasImportResult

logger = structlog.get_logger(__name__)

router = APIRouter()


# =============================================================================
# SCHEMAS
# =============================================================================


class SessionDisconnectRequest(BaseModel):
    """Request to disconnect a session."""

    nas_ip: str
    nas_secret: SecretStr | None = None
    username: str | None = None
    session_id: str | None = None


class ChangeBandwidthRequest(BaseModel):
    """Request to change active session bandwidth (CoA)."""

    username: str
    nas_ip: str
    max_down_kbps: int
    max_up_kbps: int
    nas_secret: SecretStr | None = None
    vendor: str = "mikrotik"


class ActiveSession(BaseModel):
    """Active RADIUS session info."""

    username: str
    nas_ip_address: str | None
    framed_ip_address: str | None
    acct_session_id: str | None
    acct_start_time: datetime | None
    acct_input_octets: int
    acct_output_octets: int
    duration_seconds: int | None


class UsageSummary(BaseModel):
    """User usage summary."""

    username: str
    total_bytes_in: int
    total_bytes_out: int
    total_sessions: int
    total_duration_seconds: int


# =============================================================================
# NAS ENDPOINTS
# =============================================================================


@router.get(
    "/nas/health",
    summary="Check All NAS Health",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def check_all_nas_health(
    session: deps.SessionDep,
) -> dict:
    """
    Check health status of all NAS devices.

    Uses ICMP ping to verify device reachability.
    """
    from app.domains.radius.services.nas_health_service import nas_health_service

    summary = await nas_health_service.check_all_nas(session)
    return {
        "status": "success",
        "data": summary.model_dump(),
    }


@router.get(
    "/nas",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def read_nas_list(
    session: deps.SessionDep,
    skip: int = 0,
    limit: int = 100,
) -> list[NasRead]:
    """Retrieve NAS devices."""
    devices = await nas_service.get_multi(session, skip=skip, limit=limit)
    return [NasRead.model_validate(d) for d in devices]


@router.post(
    "/nas",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
    status_code=status.HTTP_201_CREATED,
)
async def create_nas(
    *,
    session: deps.SessionDep,
    nas_in: NasCreate,
    current_user: deps.CurrentUserDep,
    request_context: deps.RequestContextDep,
) -> NasRead:
    """
    Register new NAS.

    Security: Logs to audit trail.
    """
    nas = await nas_service.create(
        session,
        obj_in=nas_in,
        created_by=current_user.username,
    )

    # Audit logging
    await audit_service.log_action(
        session,
        action="nas.create",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="Nas",
        entity_id=str(nas.id),
        ip_address=request_context.get("client_ip"),
        details={"shortname": nas.shortname, "nasname": nas.nasname},
    )

    return NasRead.model_validate(nas)


@router.get(
    "/nas/{nas_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def read_nas_by_id(
    nas_id: int,
    session: deps.SessionDep,
) -> NasRead:
    """Get NAS by ID."""
    nas = await nas_service.get(session, id=nas_id)
    if not nas:
        raise HTTPException(status_code=404, detail="NAS not found")
    return NasRead.model_validate(nas)


@router.patch(
    "/nas/{nas_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def update_nas(
    *,
    session: deps.SessionDep,
    nas_id: int,
    nas_in: NasUpdate,
    current_user: deps.CurrentUserDep,
    request_context: deps.RequestContextDep,
) -> NasRead:
    """Update NAS with audit logging."""
    nas = await nas_service.get(session, id=nas_id)
    if not nas:
        raise HTTPException(status_code=404, detail="NAS not found")

    nas = await nas_service.update(
        session,
        db_obj=nas,
        obj_in=nas_in,
        updated_by=current_user.username,
    )

    # Audit logging
    await audit_service.log_action(
        session,
        action="nas.update",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="Nas",
        entity_id=str(nas_id),
        ip_address=request_context.get("client_ip"),
    )

    return NasRead.model_validate(nas)


@router.delete(
    "/nas/{nas_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def delete_nas(
    *,
    session: deps.SessionDep,
    nas_id: int,
    current_user: deps.CurrentUserDep,
    request_context: deps.RequestContextDep,
) -> NasRead:
    """Delete NAS with audit logging."""
    nas = await nas_service.get(session, id=nas_id)
    if not nas:
        raise HTTPException(status_code=404, detail="NAS not found")

    # Audit logging BEFORE delete
    await audit_service.log_action(
        session,
        action="nas.delete",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="Nas",
        entity_id=str(nas_id),
        ip_address=request_context.get("client_ip"),
        details={"shortname": nas.shortname},
        severity="warning",
    )

    deleted = await nas_service.remove(session, id=nas_id)
    return NasRead.model_validate(deleted)


# =============================================================================


@router.get(
    "/nas/{nas_id}/health",
    summary="Check Single NAS Health",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def check_nas_health(
    session: deps.SessionDep,
    nas_id: int,
) -> dict:
    """Check health of a specific NAS device."""
    from app.domains.radius.services.nas_health_service import nas_health_service

    nas = await nas_service.get(session, id=nas_id)
    if not nas:
        raise HTTPException(status_code=404, detail="NAS not found")

    result = await nas_health_service.check_nas(nas)
    return {
        "status": "success",
        "data": result.model_dump(),
    }


# =============================================================================
# NAS BULK IMPORT
# =============================================================================


@router.post(
    "/nas/import",
    summary="Bulk Import NAS Devices (CSV)",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def import_nas_csv(
    *,
    session: deps.SessionDep,
    file: UploadFile,
    current_user: deps.CurrentUserDep,
    request_context: deps.RequestContextDep,
    skip_duplicates: Annotated[
        bool,
        Query(description="Skip existing NAS instead of error"),
    ] = True,
) -> NasImportResult:
    """
    Bulk import NAS devices from CSV file.

    CSV Format:
    ```
    nasname,shortname,type,description,secret
    203.0.113.1,CORE-GW,mikrotik,Core Gateway,
    203.0.113.2,AP-LAB-01,ubiquiti,AP Lab TIK,MySecret123
    ```

    - **nasname**: Required, IP or hostname
    - **shortname**: Optional, short alias
    - **type**: mikrotik, cisco, ubiquiti, other (default: mikrotik)
    - **description**: Optional
    - **secret**: Optional, auto-generated if empty
    """
    from app.domains.radius.services.nas_import_service import (
        nas_import_service,
    )

    # Validate file type
    if not file.filename or not file.filename.endswith(".csv"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File must be a CSV file (.csv extension)",
        )

    # Read file content
    try:
        content = await file.read()
        csv_content = content.decode("utf-8")
    except UnicodeDecodeError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File must be UTF-8 encoded",
        ) from e

    # Audit logging
    await audit_service.log_action(
        session,
        action="nas.bulk_import",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="Nas",
        entity_id="bulk",
        ip_address=request_context.get("client_ip"),
        details={"filename": file.filename, "skip_duplicates": skip_duplicates},
    )

    # Perform import
    return await nas_import_service.import_nas_from_csv(
        session,
        csv_content=csv_content,
        skip_duplicates=skip_duplicates,
        created_by=current_user.username,
    )


@router.get(
    "/nas/import/template",
    summary="Download NAS Import Template",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_nas_import_template() -> Any:
    """
    Get sample CSV template for bulk NAS import.
    """
    from fastapi.responses import Response

    from app.domains.radius.services.nas_import_service import nas_import_service

    csv_content = nas_import_service.generate_sample_csv()

    return Response(
        content=csv_content,
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=nas_import_template.csv"},
    )


# =============================================================================
# RADIUS GROUPS (READ-ONLY - Groups are managed via Profiles)
# =============================================================================


class RadiusGroupRead(BaseModel):
    """RADIUS Group response."""

    id: int
    name: str
    description: str | None = None
    reply_attributes: dict[str, str] = {}
    check_attributes: dict[str, str] = {}


@router.get(
    "/groups",
    summary="List RADIUS Groups",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def list_radius_groups(
    session: deps.SessionDep,
) -> list[RadiusGroupRead]:
    """
    List all RADIUS groups (derived from RadiusProfile).

    Groups are created when profiles are synced to FreeRADIUS.
    To manage groups, use the /billing/profiles or /profiles endpoints.
    """
    # Get all profiles which become groups
    stmt = select(RadiusProfile)
    result = await session.execute(stmt)
    profiles = result.scalars().all()

    groups = []
    for idx, profile in enumerate(profiles, start=1):
        # Build reply attributes from profile's bandwidth_profile
        reply_attrs: dict[str, str] = {}
        check_attrs: dict[str, str] = {}

        # Get bandwidth limits from related bandwidth_profile
        bp = profile.bandwidth_profile
        if bp:
            # Convert bps to kbps for Mikrotik format
            dl_kbps = bp.download_limit // 1000 if bp.download_limit else None
            ul_kbps = bp.upload_limit // 1000 if bp.upload_limit else None
            if dl_kbps and ul_kbps:
                reply_attrs["Mikrotik-Rate-Limit"] = f"{ul_kbps}k/{dl_kbps}k"

        # Get timeout attributes from profile attributes
        for attr in profile.attributes:
            if attr.attribute_name == "Session-Timeout":
                check_attrs["Session-Timeout"] = attr.value
            elif attr.attribute_name == "Idle-Timeout":
                check_attrs["Idle-Timeout"] = attr.value

        groups.append(
            RadiusGroupRead(
                id=idx,
                name=profile.name,
                description=profile.description,
                reply_attributes=reply_attrs,
                check_attributes=check_attrs,
            ),
        )

    return groups


@router.get(
    "/groups/{group_id}",
    summary="Get RADIUS Group Details",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_radius_group(
    group_id: int,
    session: deps.SessionDep,
) -> RadiusGroupRead:
    """
    Get details of a specific RADIUS group by ID.
    """
    stmt = select(RadiusProfile)
    result = await session.execute(stmt)
    profiles = result.scalars().all()

    if group_id < 1 or group_id > len(profiles):
        raise HTTPException(status_code=404, detail="Group not found")

    profile = profiles[group_id - 1]

    reply_attrs: dict[str, str] = {}
    check_attrs: dict[str, str] = {}

    # Get bandwidth limits from related bandwidth_profile
    bp = profile.bandwidth_profile
    if bp:
        # Convert bps to kbps for Mikrotik format
        dl_kbps = bp.download_limit // 1000 if bp.download_limit else None
        ul_kbps = bp.upload_limit // 1000 if bp.upload_limit else None
        if dl_kbps and ul_kbps:
            reply_attrs["Mikrotik-Rate-Limit"] = f"{ul_kbps}k/{dl_kbps}k"

    # Get timeout attributes from profile attributes
    for attr in profile.attributes:
        if attr.attribute_name == "Session-Timeout":
            check_attrs["Session-Timeout"] = attr.value
        elif attr.attribute_name == "Idle-Timeout":
            check_attrs["Idle-Timeout"] = attr.value

    return RadiusGroupRead(
        id=group_id,
        name=profile.name,
        description=profile.description,
        reply_attributes=reply_attrs,
        check_attributes=check_attrs,
    )


# =============================================================================
# RADIUS USER MANAGEMENT
# =============================================================================


@router.get(
    "/users/stats/distribution",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_user_distribution(
    session: deps.SessionDep,
) -> list[dict[str, Any]]:
    """
    Get user distribution by group.
    Returns: List of {name: groupname, users: count}
    """
    stmt = (
        select(RadUserGroup.groupname, func.count().label("count"))
        .group_by(RadUserGroup.groupname)
        .order_by(func.count().desc())
    )
    result = await session.execute(stmt)
    rows = result.all()

    # If no groups, we might want to return Empty or Untagged?
    # For now, just return what we have.
    return [{"name": r[0] or "Unassigned", "users": r[1]} for r in rows]


@router.get(
    "/users",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def read_radius_users(
    session: deps.SessionDep,
    skip: int = 0,
    limit: int = 100,
    q: str | None = None,
) -> list[RadiusUserRead]:
    """
    List Radius Users.
    Note: Since Radius users are distributed across tables, we list distinct usernames from RadCheck.
    """
    stmt = select(distinct(RadCheck.username)).offset(skip).limit(limit)
    if q:
        stmt = (
            select(distinct(RadCheck.username))
            .where(RadCheck.username.contains(q))
            .offset(skip)
            .limit(limit)
        )

    result = await session.execute(stmt)
    usernames = result.scalars().all()

    # Optimized Bulk Fetch to prevent N+1 Queries
    return await radius_service.get_users_details_bulk(session, usernames=usernames)  # type: ignore


@router.get(
    "/users/{username}",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def read_radius_user(
    username: str,
    session: deps.SessionDep,
) -> RadiusUserRead:
    """Get Radius User Details."""
    user = await radius_service.get_user_details(session, username=username)
    if not user:
        raise HTTPException(status_code=404, detail="Radius User not found")
    return user


@router.post(
    "/users",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
    status_code=status.HTTP_201_CREATED,
)
async def create_radius_user(
    *,
    session: deps.SessionDep,
    user_in: RadiusUserCreate,
    current_user: deps.CurrentUserDep,
    request_context: deps.RequestContextDep,
) -> dict[str, str]:
    """Create Radius User with audit logging."""
    try:
        await radius_service.create_user(
            session,
            user_in=user_in,
            created_by=current_user.username,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e

    # Audit logging (don't log password!)
    await audit_service.log_action(
        session,
        action="radius_user.create",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="RadiusUser",
        entity_id=user_in.username,
        ip_address=request_context.get("client_ip"),
        details={"groups": user_in.groups},
    )

    return {"status": "success", "username": user_in.username}


@router.patch(
    "/users/{username}",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def update_radius_user(
    *,
    session: deps.SessionDep,
    username: str,
    user_in: RadiusUserUpdate,
    current_user: deps.CurrentUserDep,
    request_context: deps.RequestContextDep,
) -> dict[str, str]:
    """Update Radius User with audit logging."""
    result = await radius_service.update_user(
        session,
        username=username,
        user_in=user_in,
        updated_by=current_user.username,
    )
    if not result:
        raise HTTPException(status_code=404, detail="Radius User not found")

    # Audit logging
    await audit_service.log_action(
        session,
        action="radius_user.update",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="RadiusUser",
        entity_id=username,
        ip_address=request_context.get("client_ip"),
    )

    return {"status": "success", "username": username}


@router.delete(
    "/users/{username}",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def delete_radius_user(
    *,
    session: deps.SessionDep,
    username: str,
    current_user: deps.CurrentUserDep,
    request_context: deps.RequestContextDep,
) -> dict[str, str]:
    """Delete Radius User with audit logging."""
    # Audit BEFORE delete
    await audit_service.log_action(
        session,
        action="radius_user.delete",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="RadiusUser",
        entity_id=username,
        ip_address=request_context.get("client_ip"),
        severity="warning",
    )

    await radius_service.delete_user(session, username=username)
    return {"status": "success", "message": f"User {username} deleted"}


# =============================================================================
# BULK USER IMPORT
# =============================================================================


@router.post(
    "/users/import",
    summary="Bulk Import Users (CSV)",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def import_users_csv(
    *,
    session: deps.SessionDep,
    file: UploadFile,
    current_user: deps.CurrentUserDep,
    request_context: deps.RequestContextDep,
    skip_duplicates: Annotated[
        bool,
        Query(description="Skip existing users instead of error"),
    ] = True,
) -> ImportResult:
    """
    Bulk import RADIUS users from CSV file.

    CSV Format:
    ```
    username,password,groups,comment
    john.doe,Pass1234,mahasiswa,Angkatan 2024
    jane.doe,Pass5678,"mahasiswa,premium",Beasiswa
    ```

    - **username**: Required, 3-64 chars, alphanumeric + . _ - @
    - **password**: Required, min 8 chars, must have letter + digit
    - **groups**: Optional, comma-separated (quote if multiple)
    - **comment**: Optional, max 200 chars
    """
    from app.domains.radius.services.import_service import import_service

    # Validate file type
    if not file.filename or not file.filename.endswith(".csv"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File must be a CSV file (.csv extension)",
        )

    # Read file content
    try:
        content = await file.read()
        csv_content = content.decode("utf-8")
    except UnicodeDecodeError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File must be UTF-8 encoded",
        ) from e

    # Audit logging BEFORE import
    await audit_service.log_action(
        session,
        action="radius_user.bulk_import",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="RadiusUser",
        entity_id="bulk",
        ip_address=request_context.get("client_ip"),
        details={"filename": file.filename, "skip_duplicates": skip_duplicates},
    )

    # Perform import
    return await import_service.import_users_from_csv(
        session,
        csv_content=csv_content,
        skip_duplicates=skip_duplicates,
        created_by=current_user.username,
    )


@router.get(
    "/users/import/template",
    summary="Download Import Template",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_import_template() -> Any:
    """
    Get sample CSV template for bulk user import.

    Returns a CSV file with headers and example rows.
    """
    from fastapi.responses import Response

    from app.domains.radius.services.import_service import import_service

    csv_content = import_service.generate_sample_csv()

    return Response(
        content=csv_content,
        media_type="text/csv",
        headers={
            "Content-Disposition": "attachment; filename=user_import_template.csv",
        },
    )


# =============================================================================
# SESSION MANAGEMENT (Zero Trust: Monitor Active Sessions)
# =============================================================================


@router.get(
    "/sessions/active",
    summary="Get Active Sessions",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_active_sessions(
    session: deps.SessionDep,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
    nas_ip: str | None = None,
    username: str | None = None,
) -> list[ActiveSession]:
    """
    Get currently active RADIUS sessions (sessions without acctstoptime).

    Zero Trust: Visibility into all active network sessions.
    """
    stmt = (
        select(  # type: ignore[arg-type]
            RadAcct.username,
            RadAcct.nasipaddress,
            RadAcct.framedipaddress,
            RadAcct.acctsessionid,
            RadAcct.acctstarttime,
            RadAcct.acctinputoctets,
            RadAcct.acctoutputoctets,
        )
        .where(RadAcct.acctstoptime.is_(None))  # type: ignore[union-attr]
        .order_by(RadAcct.acctstarttime.desc())  # type: ignore[union-attr]
        .limit(limit)
    )

    if nas_ip:
        stmt = stmt.where(RadAcct.nasipaddress == nas_ip)
    if username:
        stmt = stmt.where(RadAcct.username == username)

    result = await session.execute(stmt)
    rows = result.all()

    active_sessions: list[ActiveSession] = []
    now = datetime.now(UTC)
    for row in rows:
        duration = None
        if row.acctstarttime:
            start_utc = (
                row.acctstarttime.replace(tzinfo=UTC)
                if row.acctstarttime.tzinfo is None
                else row.acctstarttime
            )
            duration = int((now - start_utc).total_seconds())

        active_sessions.append(
            ActiveSession(
                username=row.username,
                nas_ip_address=row.nasipaddress,
                framed_ip_address=row.framedipaddress,
                acct_session_id=row.acctsessionid,
                acct_start_time=row.acctstarttime,
                acct_input_octets=row.acctinputoctets or 0,
                acct_output_octets=row.acctoutputoctets or 0,
                duration_seconds=duration,
            ),
        )

    return active_sessions


@router.get(
    "/sessions/count",
    summary="Get Session Counts",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_session_counts(
    session: deps.SessionDep,
) -> dict[str, int]:
    """Get session count statistics (Cached)."""
    from app.domains.radius.services.radius_stats_service import radius_stats_service

    return await radius_stats_service.get_session_stats(session)


# =============================================================================
# CHANGE OF AUTHORIZATION (RFC 5176)
# =============================================================================


@router.post(
    "/sessions/disconnect",
    summary="Disconnect Session (CoA)",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def disconnect_session(
    *,
    session: deps.SessionDep,
    request: SessionDisconnectRequest,
    current_user: deps.CurrentUserDep,
    request_context: deps.RequestContextDep,
) -> dict[str, str]:
    """
    Send Disconnect-Request (RFC 5176) to NAS.

    Zero Trust: Force immediate session termination.

    Note: NAS must support CoA and have correct shared secret.
    """
    # Validation
    if not request.username and not request.session_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Must provide username or session_id",
        )

    # Audit logging BEFORE action
    await audit_service.log_action(
        session,
        action="radius.coa.disconnect",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="RadiusSession",
        entity_id=request.session_id or request.username,
        ip_address=request_context.get("client_ip"),
        details={"nas_ip": request.nas_ip, "target_user": request.username},
        severity="warning",
    )

    # If nas_secret is not provided, look it up
    nas_secret = request.nas_secret
    if not nas_secret:
        # Look up NAS
        nas = await nas_service.get_by_ip(session, ip=request.nas_ip)
        if not nas or not nas.secret:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="NAS not found or no secret configured",
            )
        nas_secret = SecretStr(nas.secret)

    # Send CoA
    success = radius_coa_service.send_disconnect_request(
        nas_ip=request.nas_ip,
        secret=nas_secret,
        username=request.username,
        session_id=request.session_id,
    )

    if success:
        return {"status": "success", "message": "Disconnect request sent"}

    raise HTTPException(
        status_code=status.HTTP_502_BAD_GATEWAY,
        detail="Failed to send disconnect request to NAS",
    )


@router.post(
    "/sessions/disconnect-user/{username}",
    summary="Disconnect All Sessions for User (CoA)",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def disconnect_user_sessions(
    *,
    username: str,
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    request_context: deps.RequestContextDep,
) -> dict[str, Any]:
    """
    Disconnect **all** active RADIUS sessions for a given username via CoA (RFC 5176).

    Convenience alias — finds all active sessions for the user and sends
    Disconnect-Request to each NAS.

    [SECURITY] Requires RADIUS_WRITE permission.
    [AUDIT] Action logged before execution.
    """
    from sqlalchemy import text as sa_text

    # Audit BEFORE action
    await audit_service.log_action(
        session,
        action="radius.coa.disconnect_user",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="RadiusUser",
        entity_id=username,
        ip_address=request_context.get("client_ip"),
        details={"target_user": username},
        severity="warning",
    )

    # Find active sessions
    result = await session.execute(
        sa_text("""
            SELECT acctsessionid, nasipaddress
            FROM radacct
            WHERE username = :username AND acctstoptime IS NULL
            LIMIT 20
        """),
        {"username": username},
    )
    active_sessions = result.fetchall()

    if not active_sessions:
        return {
            "status": "success",
            "message": "No active sessions found",
            "disconnected": 0,
        }

    disconnected = 0
    for acct_session_id, nas_ip in active_sessions:
        nas = await nas_service.get_by_ip(session, ip=nas_ip)
        if not nas or not nas.secret:
            continue
        ok = radius_coa_service.send_disconnect_request(
            nas_ip=nas_ip,
            secret=SecretStr(nas.secret),
            username=username,
            session_id=acct_session_id,
        )
        if ok:
            disconnected += 1

    return {
        "status": "success",
        "message": f"Disconnected {disconnected}/{len(active_sessions)} sessions",
        "disconnected": disconnected,
        "total_sessions": len(active_sessions),
    }


@router.post(
    "/sessions/bandwidth",
    summary="Change Session Bandwidth (CoA)",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def change_session_bandwidth(
    *,
    session: deps.SessionDep,
    request: ChangeBandwidthRequest,
    current_user: deps.CurrentUserDep,
    request_context: deps.RequestContextDep,
) -> dict[str, str]:
    """
    Send CoA-Request to update bandwidth limits dynamically.

    Supports: MikroTik, Ubiquiti, Chillispot
    """
    # Audit logging
    await audit_service.log_action(
        session,
        action="radius.coa.bandwidth",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="RadiusSession",
        entity_id=request.username,
        ip_address=request_context.get("client_ip"),
        details={
            "nas_ip": request.nas_ip,
            "down": request.max_down_kbps,
            "up": request.max_up_kbps,
        },
    )

    # Resolve Secret
    nas_secret = request.nas_secret
    if not nas_secret:
        nas = await nas_service.get_by_ip(session, ip=request.nas_ip)
        if not nas or not nas.secret:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="NAS not found or no secret configured",
            )
        nas_secret = SecretStr(nas.secret)

    success = await radius_coa_service.change_bandwidth(
        nas_ip=request.nas_ip,
        secret=nas_secret,
        username=request.username,
        max_down_kbps=request.max_down_kbps,
        max_up_kbps=request.max_up_kbps,
        vendor=request.vendor,
    )

    if success:
        return {"status": "success", "message": "Bandwidth update requested"}

    raise HTTPException(
        status_code=status.HTTP_502_BAD_GATEWAY,
        detail="Failed to send CoA request",
    )


# =============================================================================
# QUOTA MANAGEMENT
# =============================================================================


@router.post(
    "/quotas/enforce",
    summary="Trigger Quota Enforcement",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def enforce_quotas(
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    request_context: deps.RequestContextDep,
) -> dict:
    """
    Manually trigger quota enforcement.
    Checks active users against 'Usage-Time-Daily' and 'Usage-Data-Monthly' policies.
    """
    from app.domains.radius.services.quota_service import quota_service

    stats = await quota_service.enforce_quotas(session)

    # Audit
    await audit_service.log_action(
        session,
        action="radius.quota.enforce_manual",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="Quota",
        entity_id="enforce",
        ip_address=request_context.get("client_ip"),
        details=stats,
    )

    return {"status": "success", "stats": stats}


@router.get(
    "/quotas/{username}",
    summary="Get User Quota Usage",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_user_quota_usage(
    username: str,
    session: deps.SessionDep,
) -> dict[str, int]:
    """
    Get current usage metrics for a user (Time/Data for Day/Month).
    """
    from app.domains.radius.services.quota_service import quota_service

    return await quota_service.get_usage_metrics(session, username)


# =============================================================================


@router.get(
    "/users/{username}/usage",
    summary="Get User Usage Summary",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_user_usage(
    username: str,
    session: deps.SessionDep,
    days: Annotated[int, Query(ge=1, le=365)] = 30,
) -> UsageSummary:
    """
    Get user bandwidth usage summary for specified period.

    [OPTIMIZATION]: Uses Materialized Views via radius_service.
    """
    start_date = datetime.now(UTC) - timedelta(days=days)
    end_date = datetime.now(UTC)

    # Use the optimized service method which uses Materialized Views
    usage_data = await radius_service.get_user_usage_total(
        session,
        username=username,
        start=start_date,
        end=end_date,
    )

    return UsageSummary(
        username=username,
        total_bytes_in=usage_data["bytes_in"],
        total_bytes_out=usage_data["bytes_out"],
        total_sessions=usage_data["total_sessions"],
        total_duration_seconds=usage_data["total_duration_seconds"],
    )


# =============================================================================
# STATS ENDPOINT (WITH REDIS CACHE)
# =============================================================================


@router.get(
    "/stats",
    summary="Get RADIUS Statistics",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_radius_stats(
    session: deps.SessionDep,
) -> dict[str, int]:
    """
    Get aggregated RADIUS statistics for dashboard.

    Returns:
    - total_users: Number of RADIUS users (Cleartext-Password entries)
    - active_sessions: Current active sessions (no acctstoptime)
    - total_bandwidth_today: Sum of upload+download for today (bytes)

    [OPTIMIZATION]: Redis cached with 60s TTL to reduce DB load.
    """
    from app.core.cache import cache

    # Try cache first (TTL: 60s)
    cache_key = "radius:stats:dashboard"
    if cache.redis:
        try:
            cached = await cache.redis.get(cache_key)
            if cached:
                return dict(json.loads(cached))
        except Exception as e:
            logger.debug("Redis cache read failed", error=str(e))  # Non-critical

    # Fetch from DB
    stats = await radius_service.get_radius_stats(session)

    # Cache result
    if cache.redis:
        try:
            await cache.redis.setex(cache_key, 60, json.dumps(stats))  # 60s TTL
        except Exception as e:
            logger.debug("Redis cache write failed", error=str(e))  # Non-critical

    return stats
