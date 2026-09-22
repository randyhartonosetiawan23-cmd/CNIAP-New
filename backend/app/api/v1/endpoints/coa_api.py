import asyncio
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Annotated, Any

import structlog
from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlmodel import select

from app.api import deps
from app.common.schemas.messages_schema import CoAAction, CoAGenericRequest, CoARequest
from app.core.db import get_async_session
from app.core.messaging import send_to_go_engine, wait_for_result
from app.domains.identity.models.auth_types_model import Permission
from app.domains.radius.models.coa_audit import CoAAudit, CoAStatus
from app.domains.radius.models.radius_models import RadAcct
from app.domains.radius.services.nas_service import nas_service
from app.domains.radius.services.radius_coa_service import (
    build_dispatch_idempotency_key,
    mark_audit_dispatched,
    mark_audit_failed,
)

router = APIRouter()

# --- SCHEMAS ---


# [DATE: 2026-09-02] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Align CoA request bounds with durable audit column limits.
# REASON  : Values rejected by PostgreSQL must fail validation before dispatch
#           instead of being misclassified as idempotency races.
# IMPACT  : CoA API validation responses only; valid request contracts remain
#           backward-compatible.
# REF     : COA-API-IDEMPOTENCY-PUBLISH-FAILURE
class CoABaseRequest(BaseModel):
    username: str = Field(
        ...,
        max_length=64,
        description="Target Radius Username",
    )
    nas_ip: str | None = Field(
        default=None,
        max_length=45,
        description="Target NAS IP. If None, auto-detected from active session.",
    )


class CoABandwidthRequest(CoABaseRequest):
    max_down_kbps: int = Field(..., gt=0, description="Max Download in Kbps")
    max_up_kbps: int = Field(..., gt=0, description="Max Upload in Kbps")


class CoAVlanRequest(CoABaseRequest):
    vlan_id: int = Field(..., gt=0, le=4094, description="New VLAN ID")


class DisconnectRequest(CoABaseRequest):
    pass


@dataclass(frozen=True, slots=True)
class _DispatchReference:
    """Identify a newly published or previously audited dispatch."""

    task_id: str
    replayed: bool = False
    status: CoAStatus | None = None
    latency_ms: float | None = None
    error_message: str | None = None
    nas_ip: str | None = None


# --- LOGIC HELPER ---


# [DATE: 2026-09-02] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Load the active session before creating generated auto-target keys.
# REASON  : A key based only on username and a placeholder NAS can collapse a
#           later operation for a different session onto an old audit row.
# IMPACT  : CoA/VLAN generated idempotency keys; client-key replay is unchanged.
# REF     : COA-API-IDEMPOTENCY-PUBLISH-FAILURE
async def _load_active_session(
    session: Any,
    username: str,
) -> RadAcct | None:
    """Load the latest active session for generated auto-target identities."""
    stmt = (
        select(RadAcct)
        .where(RadAcct.username == username)
        .where(RadAcct.acctstoptime.is_(None))  # type: ignore[union-attr]
        .order_by(RadAcct.acctstarttime.desc())  # type: ignore[union-attr]
    )
    result = await session.execute(stmt)
    return result.scalars().first()


async def _resolve_nas_context(
    session: deps.SessionDep,
    username: str,
    nas_ip_input: str | None,
) -> tuple[str, str]:
    """Resolve NAS IP and Secret.
    Returns: (nas_ip_str, secret_str)
    Raises: HTTPException
    """
    nas_ip = nas_ip_input

    # 1. Auto-detect NAS IP from active session if missing
    if not nas_ip:
        stmt = (
            select(RadAcct)
            .where(RadAcct.username == username)
            .where(RadAcct.acctstoptime.is_(None))  # type: ignore[union-attr]
            .order_by(RadAcct.acctstarttime.desc())  # type: ignore[union-attr]  # Latest
        )
        result = await session.execute(stmt)
        active_session = result.scalars().first()

        if not active_session:
            detail = (
                f"No active session found for user '{username}'. Please specify NAS IP."
            )
            raise HTTPException(status_code=404, detail=detail)

        nas_ip = active_session.nasipaddress

    # 2. Lookup NAS Secret
    nas = await nas_service.get_by_nasname(session, nasname=nas_ip)
    if not nas:
        raise HTTPException(
            status_code=404,
            detail=f"NAS '{nas_ip}' not found in registry.",
        )

    return nas_ip, nas.secret


# [DATE: 2026-09-02] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Build a stable disconnect-session fingerprint for idempotency.
# REASON  : A duplicate PoD key must not be reused for a different active
#           session after accounting state changes.
# IMPACT  : CoA API replay validation only; no external payload shape changes.
# REF     : COA-API-IDEMPOTENCY-PUBLISH-FAILURE
def _disconnect_fingerprint_from_session(
    *,
    username: str,
    session_id: str | None,
    framed_ip: str | None,
    calling_station_id: str | None,
) -> dict[str, Any]:
    """Return the canonical session identity used by disconnect replays."""
    return {
        "User-Name": username,
        "Acct-Session-Id": session_id,
        "Framed-IP-Address": framed_ip,
        "Calling-Station-Id": calling_station_id,
    }


def _build_dispatch_idempotency_key(
    *,
    client_key: str | None,
    action: str,
    nas_ip: str,
    username: str,
    session_id: str | None = None,
    framed_ip: str | None = None,
    calling_station_id: str | None = None,
) -> str:
    """Prefer the standard header, then derive a deterministic retry key."""
    if isinstance(client_key, str):
        normalized_key = client_key.strip()
        if normalized_key:
            if len(normalized_key) > 128:
                raise HTTPException(
                    status_code=422,
                    detail="Idempotency-Key must be at most 128 characters.",
                )
            return normalized_key

    generated_key = build_dispatch_idempotency_key(
        action=action,
        nas_ip=nas_ip,
        session_id=session_id,
        framed_ip=framed_ip,
        calling_station_id=calling_station_id,
        username=username,
    )
    if generated_key is None:
        raise HTTPException(
            status_code=422,
            detail="A target identity is required for CoA dispatch.",
        )
    return generated_key


def _dispatch_reference_from_audit(
    audit: CoAAudit,
    *,
    replayed: bool,
) -> _DispatchReference:
    """Convert a durable audit row into an API dispatch reference."""
    status = audit.status
    if isinstance(status, str):
        status = CoAStatus(status)
    return _DispatchReference(
        task_id=audit.request_id,
        replayed=replayed,
        status=status,
        latency_ms=audit.latency_ms,
        error_message=audit.error_message,
        nas_ip=audit.nas_ip,
    )


def _audit_matches_dispatch(
    audit: CoAAudit,
    *,
    username: str,
    nas_ip: str,
    request_type: str,
    attributes: Any,
    target_is_derived: bool = False,
    compare_attributes: bool = True,
    fingerprint: dict[str, Any] | None = None,
) -> bool:
    """Ensure a reused key represents the same protected operation."""
    expected_attributes = attributes if isinstance(attributes, dict) else {}
    if audit.username != username or audit.request_type != request_type:
        return False
    if not target_is_derived and audit.nas_ip != nas_ip:
        return False

    stored_fingerprint = None
    if isinstance(audit.attributes, dict):
        candidate = audit.attributes.get("_idempotency")
        if isinstance(candidate, dict):
            stored_fingerprint = candidate
    if request_type == "disconnect" and not isinstance(stored_fingerprint, dict):
        return False
    if fingerprint is not None:
        return stored_fingerprint == fingerprint
    if request_type == "disconnect":
        required_fingerprint_fields = {
            "User-Name",
            "Acct-Session-Id",
            "Framed-IP-Address",
            "Calling-Station-Id",
        }
        return (
            isinstance(stored_fingerprint, dict)
            and required_fingerprint_fields <= stored_fingerprint.keys()
        )
    return not compare_attributes or (audit.attributes or {}) == expected_attributes


def _result_from_dispatch_reference(
    dispatch: _DispatchReference,
) -> dict[str, Any] | None:
    """Build a result from durable state when the Redis result is unavailable."""
    if dispatch.status == CoAStatus.SUCCESS:
        return {"success": True, "latency_ms": dispatch.latency_ms}
    if dispatch.status == CoAStatus.TIMEOUT:
        return {
            "success": False,
            "error": "Timeout",
            "latency_ms": dispatch.latency_ms,
        }
    if dispatch.status == CoAStatus.FAILED:
        return {
            "success": False,
            "error": dispatch.error_message or "CoA dispatch failed",
            "latency_ms": dispatch.latency_ms,
        }
    return None


async def _find_audit_by_idempotency_key(
    session: Any,
    idempotency_key: str,
) -> CoAAudit | None:
    """Find an existing audit using the durable idempotency index."""
    result = await session.execute(
        select(CoAAudit).where(CoAAudit.idempotency_key == idempotency_key),
    )
    return result.scalars().first()


async def _load_audit_by_idempotency_key(
    idempotency_key: str,
) -> CoAAudit | None:
    """Reload the winning audit after a concurrent unique-key race."""
    async with get_async_session() as session:
        return await _find_audit_by_idempotency_key(session, idempotency_key)


async def _preflight_replay(
    *,
    idempotency_key: str,
    username: str,
    nas_ip_input: str | None,
    request_type: str,
    attributes: Any,
    fingerprint: dict[str, Any] | None = None,
) -> _DispatchReference | None:
    """Find replays before resolving mutable NAS/session state."""
    try:
        existing_audit = await _load_audit_by_idempotency_key(idempotency_key)
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail="Idempotency state unavailable; dispatch aborted.",
        ) from exc

    if existing_audit is None:
        return None

    if not _audit_matches_dispatch(
        existing_audit,
        username=username,
        nas_ip=nas_ip_input or "",
        request_type=request_type,
        attributes=attributes,
        target_is_derived=nas_ip_input is None,
        compare_attributes=request_type != "disconnect",
        fingerprint=fingerprint,
    ):
        raise HTTPException(
            status_code=409,
            detail="Idempotency-Key was already used for a different CoA request.",
        )
    return _dispatch_reference_from_audit(existing_audit, replayed=True)


# ============================================================
# 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-09-02] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Recover a generated disconnect replay from its durable session
#               fingerprint after the live accounting row is cleaned up.
# REASON      : A no-header retry cannot reconstruct a session-scoped key once
#               RadAcct no longer contains the original active session.
# RISK        : A stale retry could otherwise target a replacement session for
#               the same username.
# MITIGATION  : Inspect only disconnect audits from the five-minute retry grace
#               window with a complete fingerprint whose persisted key matches;
#               ambiguous candidates fail closed, and a replacement active
#               session receives a 409 instead of a fresh disconnect.
# TESTING     : test_coa_status_race.py covers cleanup replay and legacy-row
#               rejection.
# APPROVAL    : Pending repository review.
# REF         : COA-API-IDEMPOTENCY-PUBLISH-FAILURE
# ============================================================
async def _preflight_disconnect_replay_without_active_session(
    *,
    username: str,
    nas_ip_input: str | None,
) -> _DispatchReference | None:
    """Recover a generated PoD replay when its live session is gone."""
    replay_cutoff = datetime.now(UTC) - timedelta(minutes=5)
    statement = (
        select(CoAAudit)
        .where(CoAAudit.username == username)
        .where(CoAAudit.request_type == "disconnect")
        .where(CoAAudit.created_at >= replay_cutoff)  # type: ignore[operator]
        .order_by(CoAAudit.created_at.desc())  # type: ignore[union-attr]
        .limit(20)
    )
    if nas_ip_input is not None:
        statement = statement.where(CoAAudit.nas_ip == nas_ip_input)

    try:
        async with get_async_session() as session:
            result = await session.execute(statement)
            audits = result.scalars().all()
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail="Idempotency state unavailable; dispatch aborted.",
        ) from exc

    required_fingerprint_fields = {
        "User-Name",
        "Acct-Session-Id",
        "Framed-IP-Address",
        "Calling-Station-Id",
    }
    unsafe_replay_detail = (
        "A recent disconnect audit cannot be safely matched; "
        "retry with the original Idempotency-Key."
    )
    candidate: _DispatchReference | None = None
    for audit in audits:
        created_at = audit.created_at
        if not isinstance(created_at, datetime):
            continue
        if created_at.tzinfo is None:
            created_at = created_at.replace(tzinfo=UTC)
        if created_at < replay_cutoff:
            continue
        attributes = audit.attributes if isinstance(audit.attributes, dict) else {}
        fingerprint = attributes.get("_idempotency")
        if (
            not isinstance(fingerprint, dict)
            or not required_fingerprint_fields <= fingerprint.keys()
            or fingerprint.get("User-Name") != username
            or not all(
                value is None or isinstance(value, str)
                for key in (
                    "Acct-Session-Id",
                    "Framed-IP-Address",
                    "Calling-Station-Id",
                )
                for value in [fingerprint[key]]
            )
        ):
            raise HTTPException(
                status_code=409,
                detail=unsafe_replay_detail,
            )
        generated_key = build_dispatch_idempotency_key(
            action="disconnect",
            nas_ip=audit.nas_ip,
            session_id=fingerprint["Acct-Session-Id"],
            framed_ip=fingerprint["Framed-IP-Address"],
            calling_station_id=fingerprint["Calling-Station-Id"],
            username=fingerprint["User-Name"],
        )
        if audit.idempotency_key != generated_key:
            raise HTTPException(
                status_code=409,
                detail=unsafe_replay_detail,
            )
        if candidate is not None:
            # Multiple recent sessions cannot be disambiguated without a
            # caller-supplied Idempotency-Key; fail closed rather than replaying
            # an arbitrary disconnect.
            raise HTTPException(
                status_code=409,
                detail=(
                    "Multiple recent disconnects cannot be safely matched; "
                    "retry with the original Idempotency-Key."
                ),
            )
        candidate = _dispatch_reference_from_audit(audit, replayed=True)
    return candidate


async def _load_audit_by_request_id(request_id: str) -> CoAAudit | None:
    """Reload an audit row after a replay wait to avoid stale status data."""
    async with get_async_session() as session:
        result = await session.execute(
            select(CoAAudit).where(CoAAudit.request_id == request_id),
        )
        return result.scalars().first()


async def _wait_for_dispatch_result(
    dispatch: _DispatchReference,
    result_queue: str,
) -> tuple[dict[str, Any] | None, _DispatchReference]:
    """Wait for new/in-flight work, then fall back to durable terminal state."""
    cached_result = _result_from_dispatch_reference(dispatch)
    if cached_result is not None:
        return cached_result, dispatch

    result = await wait_for_result(
        task_id=dispatch.task_id,
        result_queue=result_queue,
    )
    if result is not None:
        return result, dispatch

    # [DATE: 2026-09-02] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE  : Give the consumer a bounded grace period to commit durable
    #           terminal state after a Redis result miss.
    # REASON  : Result publication and audit persistence are independent; one
    #           immediate DB read can race a successful consumer commit.
    # IMPACT  : CoA response latency only on result-cache misses.
    # REF     : COA-API-IDEMPOTENCY-PUBLISH-FAILURE
    current_dispatch = dispatch
    for attempt in range(3):
        audit = await _load_audit_by_request_id(dispatch.task_id)
        if audit is not None:
            current_dispatch = _dispatch_reference_from_audit(
                audit,
                replayed=dispatch.replayed,
            )
            durable_result = _result_from_dispatch_reference(current_dispatch)
            if durable_result is not None:
                return durable_result, current_dispatch
        if attempt < 2:
            await asyncio.sleep(0.1 * (2**attempt))
    return _result_from_dispatch_reference(current_dispatch), current_dispatch


def _is_replayed_publish_failure(dispatch: _DispatchReference) -> bool:
    """Preserve the original 503 contract for replayed publish failures."""
    return (
        dispatch.replayed
        and dispatch.status == CoAStatus.FAILED
        and (dispatch.error_message or "").startswith("Go Engine publish failed (")
    )


# ============================================================
# CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : _audit_dispatch() wraps send_to_go_engine with durable
#               audit-before-dispatch using idempotency keys.
# REASON      : Three live endpoints dispatched CoA/PoD without any audit
#               trail; duplicates caused double NAS actions.
# RISK        : Dispatch fails closed when audit insert fails; payload-mismatched
#               duplicate keys return 409 Conflict.
# MITIGATION  : Columns nullable; revert restores fire-and-forget.
# TESTING     : Integration tests pending staging soak.
# APPROVAL    : Randy Hartono Setiawan
# REF         : docs/adr/0004-radius-session-identity-accounting-v2.md
# ============================================================
# ============================================================
# 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-09-02] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Replay exact idempotent dispatches and record broker publish
#               failures without regressing terminal audit outcomes.
# REASON      : Direct endpoints previously used a fresh task UUID as the
#               idempotency key, returned conflicts for exact retries, and left
#               PENDING rows on publish exceptions.
# RISK        : Retries could dispatch duplicate NAS actions; a broker outage
#               could leave misleading audit state; a reused key could conceal
#               a changed request payload.
# MITIGATION  : Optional Idempotency-Key header remains backward-compatible;
#               exact payload matches reuse the original audit/result, payload
#               mismatches remain 409, and publish failure uses a PENDING-only
#               FAILED transition with a fixed 503 response.
# TESTING     : test_coa_status_race.py covers replay, mismatch, result expiry,
#               terminal races, and publish failures.
# APPROVAL    : Pending repository review.
# REF         : COA-API-IDEMPOTENCY-PUBLISH-FAILURE
# ============================================================
async def _audit_dispatch(
    *,
    username: str,
    nas_ip: str,
    request_type: str,
    task_id: str,
    queue: str,
    message: Any,
    attributes: Any = None,
    idempotency_key: str | None = None,
    target_is_derived: bool = False,
    fingerprint: dict[str, Any] | None = None,
) -> _DispatchReference:
    """Audit-first dispatch: PENDING row committed before publish."""
    audit_attributes = dict(attributes) if isinstance(attributes, dict) else {}
    if fingerprint is not None:
        audit_attributes["_idempotency"] = fingerprint
    audit_idempotency_key = idempotency_key or build_dispatch_idempotency_key(
        action=request_type,
        nas_ip=nas_ip,
        username=username,
    )
    try:
        async with get_async_session() as audit_session:
            if audit_idempotency_key:
                existing_audit = await _find_audit_by_idempotency_key(
                    audit_session,
                    audit_idempotency_key,
                )
                if existing_audit is not None:
                    if not _audit_matches_dispatch(
                        existing_audit,
                        username=username,
                        nas_ip=nas_ip,
                        request_type=request_type,
                        attributes=audit_attributes,
                        target_is_derived=target_is_derived,
                        compare_attributes=request_type != "disconnect",
                        fingerprint=fingerprint,
                    ):
                        raise HTTPException(
                            status_code=409,
                            detail=(
                                "Idempotency-Key was already used for a "
                                "different CoA request."
                            ),
                        )
                    return _dispatch_reference_from_audit(
                        existing_audit,
                        replayed=True,
                    )

            audit_entry = CoAAudit(
                username=username,
                nas_ip=nas_ip,
                request_type=request_type,
                attributes=audit_attributes,
                status=CoAStatus.PENDING,
                request_id=task_id,
                idempotency_key=audit_idempotency_key,
            )
            audit_session.add(audit_entry)
            await audit_session.commit()
    except IntegrityError as _dup_exc:
        if audit_idempotency_key:
            try:
                existing_audit = await _load_audit_by_idempotency_key(
                    audit_idempotency_key,
                )
            except Exception as _lookup_exc:
                raise HTTPException(
                    status_code=503,
                    detail="Idempotency state unavailable; dispatch aborted.",
                ) from _lookup_exc
            if existing_audit is not None:
                if not _audit_matches_dispatch(
                    existing_audit,
                    username=username,
                    nas_ip=nas_ip,
                    request_type=request_type,
                    attributes=audit_attributes,
                    target_is_derived=target_is_derived,
                    compare_attributes=request_type != "disconnect",
                    fingerprint=fingerprint,
                ):
                    raise HTTPException(
                        status_code=409,
                        detail=(
                            "Idempotency-Key was already used for a different "
                            "CoA request."
                        ),
                    ) from _dup_exc
                return _dispatch_reference_from_audit(
                    existing_audit,
                    replayed=True,
                )
        raise HTTPException(
            status_code=503,
            detail=(
                "Audit persistence constraint rejected dispatch; request was "
                "not published."
            ),
        ) from _dup_exc
    except HTTPException:
        raise
    except Exception as _audit_exc:
        # Fail-closed.
        raise HTTPException(
            status_code=503,
            detail="Audit persistence unavailable; dispatch aborted.",
        ) from _audit_exc

    try:
        await send_to_go_engine(queue=queue, message=message)
    except Exception as _publish_exc:
        publish_error = f"Go Engine publish failed ({type(_publish_exc).__name__})"
        try:
            async with get_async_session() as audit_session:
                marked_failed = await mark_audit_failed(
                    session=audit_session,
                    request_id=task_id,
                    error_message=publish_error,
                )
                await audit_session.commit()
                if not marked_failed:
                    structlog.get_logger("coa.api").info(
                        "coa.api.publish_failure_marker_skipped_terminal",
                        task_id=task_id,
                    )
        except Exception as _failure_audit_exc:
            structlog.get_logger("coa.api").exception(
                "coa.api.publish_failure_audit_update_failed",
                task_id=task_id,
                error=str(_failure_audit_exc),
            )
        raise HTTPException(
            status_code=503,
            detail="CoA dispatch unavailable; request was not published.",
        ) from _publish_exc

    try:
        async with get_async_session() as audit_session:
            marked = await mark_audit_dispatched(
                session=audit_session,
                request_id=task_id,
            )
            await audit_session.commit()
            if not marked:
                structlog.get_logger("coa.api").info(
                    "coa.api.dispatch_marker_skipped_terminal",
                    task_id=task_id,
                )
    except Exception as _disp_exc:
        structlog.get_logger("coa.api").warning(
            "coa.api.dispatched_at_update_failed",
            task_id=task_id,
            error=str(_disp_exc),
        )
    return _DispatchReference(task_id=task_id, nas_ip=nas_ip)


# --- ENDPOINTS ---


@router.post(
    "/bandwidth",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
    summary="Live Bandwidth Change (CoA)",
)
async def change_bandwidth_live(
    request: CoABandwidthRequest,
    session: deps.SessionDep,
    idempotency_key_header: Annotated[
        str | None,
        Header(
            alias="Idempotency-Key",
            description="Stable key used to deduplicate client retries.",
        ),
    ] = None,
) -> dict[str, Any]:
    """Send CoA-Request to update user bandwidth immediately (via Go Engine)."""
    attributes = {
        "User-Name": request.username,
        "WISPr-Bandwidth-Max-Down": request.max_down_kbps * 1024,  # Go expects raw bps
        "WISPr-Bandwidth-Max-Up": request.max_up_kbps * 1024,
    }
    client_key_provided = bool(
        isinstance(idempotency_key_header, str) and idempotency_key_header.strip(),
    )
    active_session = None
    target_nas_ip = request.nas_ip or "__auto__"
    session_id = None
    framed_ip = None
    calling_station_id = None
    if request.nas_ip is None and not client_key_provided:
        active_session = await _load_active_session(session, request.username)
        if active_session is not None:
            if active_session.nasipaddress:
                target_nas_ip = str(active_session.nasipaddress)
            session_id = (
                str(active_session.acctsessionid)
                if active_session.acctsessionid
                else None
            )
            framed_ip = (
                str(active_session.framedipaddress)
                if active_session.framedipaddress
                else None
            )
            calling_station_id = active_session.callingstationid
    idempotency_key = _build_dispatch_idempotency_key(
        client_key=idempotency_key_header,
        action=f"change_bandwidth:{request.max_down_kbps}:{request.max_up_kbps}",
        nas_ip=target_nas_ip,
        username=request.username,
        session_id=session_id,
        framed_ip=framed_ip,
        calling_station_id=calling_station_id,
    )
    preflight_nas_ip = (
        target_nas_ip
        if request.nas_ip is None and not client_key_provided and active_session
        else request.nas_ip
    )
    replay_ref = await _preflight_replay(
        idempotency_key=idempotency_key,
        username=request.username,
        nas_ip_input=preflight_nas_ip,
        request_type="change_bandwidth",
        attributes=attributes,
    )

    if replay_ref is not None:
        if replay_ref.nas_ip is None:
            raise HTTPException(
                status_code=503,
                detail="Idempotency state is missing its target NAS.",
            )
        nas_ip = replay_ref.nas_ip
        dispatch_ref = replay_ref
    else:
        resolve_nas_ip = request.nas_ip
        if (
            resolve_nas_ip is None
            and not client_key_provided
            and active_session is not None
            and target_nas_ip != "__auto__"
        ):
            resolve_nas_ip = target_nas_ip
        nas_ip, secret_val = await _resolve_nas_context(
            session,
            request.username,
            resolve_nas_ip,
        )
        task_id = str(uuid.uuid4())
        message = CoAGenericRequest(
            task_id=task_id,
            nas_ip=nas_ip,
            secret=secret_val,
            attributes=attributes,
        )
        dispatch_ref = await _audit_dispatch(
            username=request.username,
            nas_ip=nas_ip,
            request_type="change_bandwidth",
            task_id=task_id,
            queue="go.coa.generic",
            message=message,
            attributes=attributes,
            idempotency_key=idempotency_key,
            target_is_derived=request.nas_ip is None and client_key_provided,
        )

    result, dispatch_ref = await _wait_for_dispatch_result(
        dispatch_ref,
        "go.coa.results",
    )
    if dispatch_ref.nas_ip is not None:
        nas_ip = dispatch_ref.nas_ip

    if not result or not result.get("success"):
        if _is_replayed_publish_failure(dispatch_ref):
            raise HTTPException(
                status_code=503,
                detail="CoA dispatch unavailable; request was not published.",
            )
        error = result.get("error") if result else "Timeout"
        raise HTTPException(
            status_code=502,
            detail=f"NAS rejected CoA request: {error}",
        )

    return {
        "success": True,
        "message": f"Bandwidth updated for {request.username} on {nas_ip}",
        "target": {"down": request.max_down_kbps, "up": request.max_up_kbps},
        "engine": "go",
        "latency_ms": result.get("latency_ms"),
    }


@router.post(
    "/vlan",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
    summary="Live VLAN Reassignment (CoA)",
)
async def change_vlan_live(
    request: CoAVlanRequest,
    session: deps.SessionDep,
    idempotency_key_header: Annotated[
        str | None,
        Header(
            alias="Idempotency-Key",
            description="Stable key used to deduplicate client retries.",
        ),
    ] = None,
) -> dict[str, Any]:
    """Send CoA-Request to switch user VLAN immediately (via Go Engine)."""
    attributes = {
        "User-Name": request.username,
        "Tunnel-Type": 13,  # VLAN
        "Tunnel-Medium-Type": 6,  # 802
        "Tunnel-Private-Group-Id": str(request.vlan_id),
    }
    client_key_provided = bool(
        isinstance(idempotency_key_header, str) and idempotency_key_header.strip(),
    )
    active_session = None
    target_nas_ip = request.nas_ip or "__auto__"
    session_id = None
    framed_ip = None
    calling_station_id = None
    if request.nas_ip is None and not client_key_provided:
        active_session = await _load_active_session(session, request.username)
        if active_session is not None:
            if active_session.nasipaddress:
                target_nas_ip = str(active_session.nasipaddress)
            session_id = (
                str(active_session.acctsessionid)
                if active_session.acctsessionid
                else None
            )
            framed_ip = (
                str(active_session.framedipaddress)
                if active_session.framedipaddress
                else None
            )
            calling_station_id = active_session.callingstationid
    idempotency_key = _build_dispatch_idempotency_key(
        client_key=idempotency_key_header,
        action=f"change_vlan:{request.vlan_id}",
        nas_ip=target_nas_ip,
        username=request.username,
        session_id=session_id,
        framed_ip=framed_ip,
        calling_station_id=calling_station_id,
    )
    preflight_nas_ip = (
        target_nas_ip
        if request.nas_ip is None and not client_key_provided and active_session
        else request.nas_ip
    )
    replay_ref = await _preflight_replay(
        idempotency_key=idempotency_key,
        username=request.username,
        nas_ip_input=preflight_nas_ip,
        request_type="change_vlan",
        attributes=attributes,
    )

    if replay_ref is not None:
        if replay_ref.nas_ip is None:
            raise HTTPException(
                status_code=503,
                detail="Idempotency state is missing its target NAS.",
            )
        nas_ip = replay_ref.nas_ip
        dispatch_ref = replay_ref
    else:
        resolve_nas_ip = request.nas_ip
        if (
            resolve_nas_ip is None
            and not client_key_provided
            and active_session is not None
            and target_nas_ip != "__auto__"
        ):
            resolve_nas_ip = target_nas_ip
        nas_ip, secret_val = await _resolve_nas_context(
            session,
            request.username,
            resolve_nas_ip,
        )
        task_id = str(uuid.uuid4())
        message = CoAGenericRequest(
            task_id=task_id,
            nas_ip=nas_ip,
            secret=secret_val,
            attributes=attributes,
        )
        dispatch_ref = await _audit_dispatch(
            username=request.username,
            nas_ip=nas_ip,
            request_type="change_vlan",
            task_id=task_id,
            queue="go.coa.generic",
            message=message,
            attributes=attributes,
            idempotency_key=idempotency_key,
            target_is_derived=request.nas_ip is None and client_key_provided,
        )

    result, dispatch_ref = await _wait_for_dispatch_result(
        dispatch_ref,
        "go.coa.results",
    )
    if dispatch_ref.nas_ip is not None:
        nas_ip = dispatch_ref.nas_ip

    if not result or not result.get("success"):
        if _is_replayed_publish_failure(dispatch_ref):
            raise HTTPException(
                status_code=503,
                detail="CoA dispatch unavailable; request was not published.",
            )
        error = result.get("error") if result else "Timeout"
        raise HTTPException(
            status_code=502,
            detail=f"NAS rejected CoA request: {error}",
        )

    return {
        "success": True,
        "message": f"VLAN updated for {request.username} on {nas_ip}",
        "target": {"vlan_id": request.vlan_id},
        "engine": "go",
        "latency_ms": result.get("latency_ms"),
    }


@router.post(
    "/disconnect",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
    summary="Disconnect User (PoD)",
)
async def disconnect_user(
    request: DisconnectRequest,
    session: deps.SessionDep,
    idempotency_key_header: Annotated[
        str | None,
        Header(
            alias="Idempotency-Key",
            description="Stable key used to deduplicate client retries.",
        ),
    ] = None,
) -> dict[str, Any]:
    """Send Disconnect-Request (Packet of Disconnect - PoD) to kick user (via Go Engine)."""
    client_key_provided = bool(
        isinstance(idempotency_key_header, str) and idempotency_key_header.strip(),
    )
    session_stmt = (
        select(RadAcct)
        .where(RadAcct.username == request.username)
        .where(RadAcct.acctstoptime.is_(None))  # type: ignore[union-attr]
        .order_by(RadAcct.acctstarttime.desc())  # type: ignore[union-attr]
    )
    session_result = await session.execute(session_stmt)
    active_session = session_result.scalars().first()
    session_id = active_session.acctsessionid if active_session else None
    framed_ip = (
        str(active_session.framedipaddress)
        if active_session and active_session.framedipaddress
        else None
    )
    calling_station_id = active_session.callingstationid if active_session else None
    disconnect_fingerprint = (
        _disconnect_fingerprint_from_session(
            username=request.username,
            session_id=session_id,
            framed_ip=framed_ip,
            calling_station_id=calling_station_id,
        )
        if active_session
        else None
    )
    target_nas_ip = request.nas_ip or "__auto__"
    if not client_key_provided and active_session and active_session.nasipaddress:
        target_nas_ip = str(active_session.nasipaddress)
    idempotency_key = _build_dispatch_idempotency_key(
        client_key=idempotency_key_header,
        action="disconnect",
        nas_ip=target_nas_ip,
        username=request.username,
        session_id=session_id if not client_key_provided else None,
        framed_ip=framed_ip if not client_key_provided else None,
        calling_station_id=(calling_station_id if not client_key_provided else None),
    )
    preflight_nas_ip = (
        target_nas_ip
        if (
            request.nas_ip is None
            and not client_key_provided
            and active_session is not None
            and target_nas_ip != "__auto__"
        )
        else request.nas_ip
    )
    replay_ref = await _preflight_replay(
        idempotency_key=idempotency_key,
        username=request.username,
        nas_ip_input=preflight_nas_ip,
        request_type="disconnect",
        attributes={},
        fingerprint=disconnect_fingerprint,
    )
    if replay_ref is None and not client_key_provided:
        cleanup_replay_ref = await _preflight_disconnect_replay_without_active_session(
            username=request.username,
            nas_ip_input=request.nas_ip,
        )
        if cleanup_replay_ref is not None:
            if active_session is not None:
                raise HTTPException(
                    status_code=409,
                    detail=(
                        "A previous no-header disconnect belongs to a different "
                        "session; retry with the original Idempotency-Key."
                    ),
                )
            replay_ref = cleanup_replay_ref

    if replay_ref is not None:
        if replay_ref.nas_ip is None:
            raise HTTPException(
                status_code=503,
                detail="Idempotency state is missing its target NAS.",
            )
        nas_ip = replay_ref.nas_ip
        dispatch_ref = replay_ref
    else:
        nas_ip_input = request.nas_ip
        if (
            nas_ip_input is None
            and active_session is not None
            and active_session.nasipaddress
        ):
            nas_ip_input = str(active_session.nasipaddress)
        nas_ip, secret_val = await _resolve_nas_context(
            session,
            request.username,
            nas_ip_input,
        )

        # Use standard CoARequest for Disconnect (legacy support).
        if not active_session:
            raise HTTPException(
                status_code=404,
                detail=(
                    f"No active session found for user '{request.username}'. "
                    "Cannot disconnect."
                ),
            )

        acct_session_id = active_session.acctsessionid
        session_db_id = active_session.radacctid or 0

        task_id = str(uuid.uuid4())
        coa_logger = structlog.get_logger("coa.api")
        coa_logger.info(
            "coa.api.debug_before_send",
            username=request.username,
            nas_ip=nas_ip,
            session_id=acct_session_id,
            framed_ip=framed_ip,
            calling_station_id=calling_station_id,
        )

        message = CoARequest(
            task_id=task_id,
            action=CoAAction.DISCONNECT,
            session_id=session_db_id,
            nas_ip=nas_ip,
            username=request.username,
            acct_session_id=acct_session_id,
            secret=secret_val,
            framed_ip=framed_ip,
            calling_station_id=calling_station_id,
        )
        audit_attributes = {
            "User-Name": request.username,
            "Acct-Session-Id": acct_session_id,
            "Framed-IP-Address": framed_ip,
            "Calling-Station-Id": calling_station_id,
        }

        dispatch_ref = await _audit_dispatch(
            username=request.username,
            nas_ip=nas_ip,
            request_type="disconnect",
            task_id=task_id,
            queue="go.coa.requests",
            message=message,
            attributes=audit_attributes,
            idempotency_key=idempotency_key,
            target_is_derived=request.nas_ip is None and client_key_provided,
            fingerprint=disconnect_fingerprint,
        )

    task_result, dispatch_ref = await _wait_for_dispatch_result(
        dispatch_ref,
        "go.coa.results",
    )
    if dispatch_ref.nas_ip is not None:
        nas_ip = dispatch_ref.nas_ip

    if not task_result or not task_result.get("success"):
        if _is_replayed_publish_failure(dispatch_ref):
            raise HTTPException(
                status_code=503,
                detail="CoA dispatch unavailable; request was not published.",
            )
        error = task_result.get("error") if task_result else "Timeout"
        raise HTTPException(
            status_code=502,
            detail=f"NAS rejected Disconnect request: {error}",
        )

    return {
        "success": True,
        "message": f"User {request.username} disconnected from {nas_ip}",
        "engine": "go",
        "latency_ms": task_result.get("latency_ms"),
    }
