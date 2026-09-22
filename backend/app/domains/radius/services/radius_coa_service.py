from __future__ import annotations

import hashlib
import uuid
from datetime import UTC, datetime
from typing import TYPE_CHECKING, Any

from pydantic import SecretStr
from sqlalchemy import String, cast, select, update
from sqlalchemy.exc import IntegrityError
from structlog import get_logger

from app.common.schemas.messages_schema import (
    CoAAction,
    CoAGenericRequest,
    PoDRequest,
)
from app.core.messaging import send_to_go_engine
from app.domains.radius.models.coa_audit import (
    CoAAudit,
    CoAStatus,
    CoAVerificationStatus,
)

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession


async def _exec_model(session: Any, statement: Any) -> Any:
    """Return scalar/model results across SQLModel and SQLAlchemy async sessions."""
    if hasattr(session, "exec"):
        return await session.exec(statement)
    import warnings

    with warnings.catch_warnings():
        warnings.filterwarnings(
            "ignore",
            message=r".*session\.exec\(\).*",
            category=DeprecationWarning,
        )
        result = await session.execute(statement)
    return result.scalars()


logger = get_logger("service.radius_coa")


# ============================================================
# CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Added build_dispatch_idempotency_key() used by all CoA/PoD
#               entrypoints so duplicate UI clicks, retries, and policy
#               replays collapse onto one durable audit row.
# REASON      : ADR-0004 Fase 5 - dispatch idempotency backed by the live
#               uq_coa_audit_idempotency_key index; audit-before-dispatch.
# RISK        : Duplicate retries must not re-publish or be mistaken for a
#               different operation.
# MITIGATION  : Revert this file; columns are nullable by design.
# TESTING     : tests/domains/radius/services/test_coa_idempotency.py
# APPROVAL    : Randy Hartono Setiawan
# REF         : docs/adr/0004-radius-session-identity-accounting-v2.md
# ============================================================
def build_dispatch_idempotency_key(
    *,
    action: str,
    nas_ip: str,
    session_id: str | None = None,
    framed_ip: str | None = None,
    calling_station_id: str | None = None,
    username: str | None = None,
) -> str | None:
    """Deterministic per-target dispatch key for duplicate suppression."""
    identity = session_id or framed_ip or calling_station_id or username
    if not identity:
        return None
    material = "\0".join([action, nas_ip, identity]).encode()
    return hashlib.sha256(material).hexdigest()


# ============================================================
# 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-09-02] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Reload the winning CoA audit after a duplicate-key race and
#               return its durable outcome instead of reporting a false send.
# REASON      : The shared service path must not republish a duplicate, but a
#               unique-index loser must still report an already accepted action.
# RISK        : A mismatched key must never be acknowledged as the original
#               operation; database lookup failure remains fail-closed.
# MITIGATION  : Compare username, NAS, request type, and stored attributes;
#               only matching terminal SUCCESS rows return True; in-flight or
#               failed rows remain retryable/unsuccessful to callers.
# TESTING     : test_coa_status_race.py covers successful duplicate replay and
#               the existing publish/status race paths.
# APPROVAL    : Pending repository review.
# REF         : COA-API-IDEMPOTENCY-PUBLISH-FAILURE
# ============================================================
async def _load_audit_by_idempotency_key(
    idempotency_key: str,
) -> CoAAudit | None:
    """Reload the durable winner after a unique-key insertion race."""
    from app.core.db import get_async_session

    statement = select(CoAAudit).where(
        CoAAudit.idempotency_key == idempotency_key,
    )
    async with get_async_session() as session:
        result = await _exec_model(session, statement)
        return result.first()


def _duplicate_audit_is_accepted(
    audit: CoAAudit,
    *,
    username: str,
    nas_ip: str,
    request_type: str,
    attributes: dict[str, Any],
) -> bool:
    """Return whether a duplicate represents the same accepted operation."""
    status = audit.status
    if isinstance(status, str):
        status = CoAStatus(status)
    if (
        audit.username != username
        or audit.nas_ip != nas_ip
        or audit.request_type != request_type
        or (audit.attributes or {}) != attributes
    ):
        return False
    return status == CoAStatus.SUCCESS


# ============================================================
# 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-09-01] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Add an atomic guard for the post-publish SENT transition.
# REASON      : A Go result can commit SUCCESS, FAILED, or TIMEOUT before the
#               dispatch marker transaction runs; an unconditional marker must
#               never regress that terminal audit state.
# RISK        : A stale marker could make completed NAS actions appear pending
#               or hide a rejection in operational audit history.
# MITIGATION  : Compare-and-set only PENDING rows; zero-row updates preserve
#               terminal outcomes and require no data cleanup or migration.
# TESTING     : test_coa_status_race.py covers API and service dispatch paths.
# APPROVAL    : Pending repository review.
# REF         : COA-AUDIT-RACE-CONDITION
# ============================================================
async def mark_audit_dispatched(
    *,
    session: AsyncSession,
    request_id: str,
) -> bool:
    """Mark a still-pending audit as sent without regressing its outcome."""
    dispatched_at = datetime.now(UTC)
    result = await session.execute(
        update(CoAAudit)
        .where(CoAAudit.request_id == request_id)
        .where(CoAAudit.status == CoAStatus.PENDING)
        .where(CoAAudit.dispatched_at.is_(None))
        .values(
            status=CoAStatus.SENT,
            dispatched_at=dispatched_at,
            updated_at=dispatched_at,
        ),
    )
    return getattr(result, "rowcount", 0) == 1


# ============================================================
# 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-09-02] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Add an atomic PENDING-only FAILED transition for dispatch
#               publish failures.
# REASON      : A broker exception after audit insertion must not leave a
#               request permanently PENDING or overwrite a terminal result.
# RISK        : The failure marker may be unavailable during a database outage;
#               the caller must still fail closed and emit an operational log.
# MITIGATION  : Compare-and-set only PENDING rows; callers retain the original
#               publish failure response and no message is re-published.
# TESTING     : test_coa_status_race.py covers the API failure path.
# APPROVAL    : Pending repository review.
# REF         : COA-API-IDEMPOTENCY-PUBLISH-FAILURE
# ============================================================
async def mark_audit_failed(
    *,
    session: AsyncSession,
    request_id: str,
    error_message: str,
) -> bool:
    """Mark a still-pending audit failed without regressing terminal state."""
    failed_at = datetime.now(UTC)
    result = await session.execute(
        update(CoAAudit)
        .where(CoAAudit.request_id == request_id)
        .where(CoAAudit.status == CoAStatus.PENDING)
        .where(CoAAudit.dispatched_at.is_(None))
        .values(
            status=CoAStatus.FAILED,
            error_message=error_message,
            updated_at=failed_at,
        ),
    )
    return getattr(result, "rowcount", 0) == 1


class RadiusCoAService:
    """[MODERNIZED] Radius CoA Service (Python Brain -> Go Execution).

    Architecture:
    1. Python validates usage/logic.
    2. Python determines specific Vendor Attributes (MikroTik v6 vs v7, UniFi, etc).
    3. Python constructs a 'Raw Attribute' payload.
    4. Python publishes to RabbitMQ 'go.coa.requests'.
    5. Go Engine (Dumb) sends the actual UDP packet.
    """

    async def send_coa_request_async(
        self,
        nas_ip: str,
        secret: SecretStr,
        task_id: str,
        vendor_strategy: str = "generic",
        attributes: list[dict[str, Any]] | dict[str, Any] | None = None,
        username: str | None = None,
        session: AsyncSession | None = None,
        acct_session_id: str | None = None,
        nas_port: int = 3799,
        framed_ip: str | None = None,
        calling_station_id: str | None = None,
        request_type: str = "generic",
        action: CoAAction | None = None,
        idempotency_key: str | None = None,
    ) -> bool:
        """Send CoA request to Go engine through the unified messaging system."""

        # Prepare message based on type
        if request_type == "disconnect" and action == CoAAction.DISCONNECT:
            message = PoDRequest(
                task_id=task_id,
                action=action,
                session_id=0,  # Not used in Go for now
                nas_ip=nas_ip,
                username=username or "unknown",
                acct_session_id=acct_session_id or "",
                secret=secret.get_secret_value(),
                nas_port=nas_port,
                framed_ip=framed_ip,
                calling_station_id=calling_station_id,
            )
            queue = "go.pod.requests"
        else:
            message = CoAGenericRequest(
                task_id=task_id,
                nas_ip=nas_ip,
                secret=secret.get_secret_value(),
                attributes=attributes or [],
                nas_port=nas_port,
            )
            queue = "go.coa.generic"
        audit_attributes = (
            dict(attributes) if isinstance(attributes, dict) else {"list": attributes}
        )

        # [2026-05-26] Codex
        # CHANGE  : Use dedicated, short-lived database session for CoAAudit insertions and updates.
        # REASON  : Prevent race condition where Go Engine returns CoA results before the caller's main API transaction is committed, resulting in audit records stuck in 'SENT' status.
        # IMPACT  : Guarantees that audit records are committed to PostgreSQL BEFORE messaging publish, ensuring background workers can always find them.
        # REF     : COA-AUDIT-COMMIT-BEFORE-PUBLISH
        if username:
            from app.core.db import get_async_session

            # ============================================================
            # CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
            # ============================================================
            # [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
            # CHANGE      : Audit-first dispatch with durable idempotency.
            # REASON      : Duplicate PoD/CoA deliveries caused double device actions;
            #               missing audits allowed untraceable dispatches.
            # RISK        : Dispatch now fails closed when the audit row cannot be
            #               written; duplicate winners must be reloaded safely.
            # MITIGATION  : Columns nullable; revert restores fire-and-forget audit.
            # TESTING     : test_coa_idempotency.py; staging soak on disconnect flow.
            # APPROVAL    : Randy Hartono Setiawan
            # REF         : docs/adr/0004-radius-session-identity-accounting-v2.md
            # ============================================================
            # ============================================================
            # CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
            # ============================================================
            # [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
            # CHANGE      : Keep expected idempotency races inside the audit session scope.
            # REASON      : A handled duplicate commit escaped the context manager and was logged as an error.
            # RISK        : Noisy error telemetry can hide real database failures and trigger false incident response.
            # MITIGATION  : Roll back the losing transaction before replay lookup; no second dispatch is allowed.
            # TESTING     : test_coa_duplicate_service_race.py proves no error escapes the scope.
            # APPROVAL    : Randy Hartono Setiawan
            # REF         : COA-API-IDEMPOTENCY-PUBLISH-FAILURE
            # ============================================================
            duplicate_insert = False
            try:
                async with get_async_session() as audit_session:
                    audit_entry = CoAAudit(
                        username=username,
                        nas_ip=nas_ip,
                        request_type=request_type,
                        attributes=audit_attributes,
                        status=CoAStatus.PENDING,
                        request_id=task_id,
                        idempotency_key=idempotency_key,
                    )
                    audit_session.add(audit_entry)
                    try:
                        await audit_session.commit()
                    except IntegrityError:
                        duplicate_insert = True
                        await audit_session.rollback()
            except Exception:
                # Fail-closed: security actions never dispatch without a
                # durable audit row (ADR-0004 Fase 5, ASVS L2).
                logger.exception("radius.coa.audit_insert_failed_no_dispatch")
                return False

            if duplicate_insert:
                if idempotency_key:
                    try:
                        existing_audit = await _load_audit_by_idempotency_key(
                            idempotency_key,
                        )
                    except Exception:
                        logger.exception(
                            "radius.coa.duplicate_audit_lookup_failed",
                            idempotency_key=idempotency_key,
                        )
                        return False
                    if existing_audit is not None:
                        accepted = _duplicate_audit_is_accepted(
                            existing_audit,
                            username=username,
                            nas_ip=nas_ip,
                            request_type=request_type,
                            attributes=audit_attributes,
                        )
                        logger.info(
                            "radius.coa.duplicate_dispatch_reused",
                            idempotency_key=idempotency_key,
                            task_id=task_id,
                            accepted=accepted,
                        )
                        return accepted
                logger.warning(
                    "radius.coa.audit_insert_integrity_error",
                    idempotency_key=idempotency_key,
                    task_id=task_id,
                )
                return False

        logger.debug(
            "radius.coa.publish",
            nas_ip=nas_ip,
            queue=queue,
            task_id=task_id,
        )

        try:
            await send_to_go_engine(queue=queue, message=message)
            if username:
                from app.core.db import get_async_session

                try:
                    async with get_async_session() as audit_session:
                        marked = await mark_audit_dispatched(
                            session=audit_session,
                            request_id=task_id,
                        )
                        await audit_session.commit()
                        if not marked:
                            logger.info(
                                "radius.coa.dispatch_marker_skipped_terminal",
                                request_id=task_id,
                            )
                except Exception:
                    logger.warning("radius.coa.dispatched_at_update_failed")
            return True
        except Exception as e:
            if username:
                from app.core.db import get_async_session

                try:
                    async with get_async_session() as audit_session:
                        marked_failed = await mark_audit_failed(
                            session=audit_session,
                            request_id=task_id,
                            error_message=f"Go Engine publish failed ({type(e).__name__})",
                        )
                        await audit_session.commit()
                        if not marked_failed:
                            logger.info(
                                "radius.coa.publish_failure_marker_skipped_terminal",
                                request_id=task_id,
                            )
                except Exception:
                    logger.warning("radius.coa.audit_update_failed")
            logger.exception(
                "radius.coa.publish_failed",
                error_type=type(e).__name__,
            )
            return False

    async def verify_session_disconnected(
        self,
        *,
        session: AsyncSession,
        request_id: str,
    ) -> bool:
        """Post-CoA verification: look up audit, check if session actually terminated after disconnect."""
        try:
            from sqlalchemy import text as sa_text

            audit = await session.execute(
                sa_text(
                    "SELECT username, request_type FROM coa_audit WHERE request_id = :rid",
                ),
                {"rid": request_id},
            )
            row = audit.first()
            if row is None:
                logger.warning(
                    "radius.coa.verify.audit_not_found",
                    request_id=request_id,
                )
                return False
            username, request_type = row
            if request_type != "disconnect":
                return False
            result = await session.execute(
                sa_text(
                    "SELECT NOT EXISTS (SELECT 1 FROM radacct WHERE username = :u AND acctstoptime IS NULL) AS terminated",
                ),
                {"u": username},
            )
            terminated = result.scalar() or False
            verif_status = (
                CoAVerificationStatus.VERIFIED
                if terminated
                else CoAVerificationStatus.FAILED
            )
            await session.execute(
                sa_text(
                    "UPDATE coa_audit SET verification_status = :vs, verified_at = now() WHERE request_id = :rid",
                ),
                {"vs": verif_status.value, "rid": request_id},
            )
            await session.commit()
            logger.info(
                "radius.coa.verify",
                request_id=request_id,
                username=username,
                terminated=terminated,
            )
            return terminated
        except Exception:
            logger.exception("radius.coa.verify_failed", request_id=request_id)
            return False

    async def update_request_outcome(
        self,
        *,
        session: AsyncSession,
        request_id: str,
        outcome: str,
        latency_ms: float | None = None,
        error_message: str | None = None,
    ) -> bool:
        """Update CoA audit with runtime outcome from Go/FreeRADIUS feedback."""
        normalized = outcome.strip().lower()
        if normalized in {"coa-ack", "disconnect-ack", "ack", "success"}:
            status = CoAStatus.SUCCESS
        elif normalized in {"timeout", "timed_out"}:
            status = CoAStatus.TIMEOUT
        elif normalized in {"coa-nak", "disconnect-nak", "nak", "failed", "error"}:
            status = CoAStatus.FAILED
        else:
            status = CoAStatus.FAILED

        # [2026-08-21] [randyhartonosetiawan23@mhs.politala.ac.id]
        # CHANGE  : Fetch the audit as an ORM entity via session.execute + scalars.
        # REASON  : _exec_model prefers SQLModel session.exec(), which returns a
        #           plain Result (Row) for SQLAlchemy-core select statements —
        #           making the subsequent attribute mutation raise
        #           "can't set attribute" at runtime.
        # IMPACT  : update_request_outcome now reliably mutates the CoAAudit row
        #           from every caller (Go feedback, FreeRADIUS relay).
        # REF     : NAS-COA-AUDIT-FIX-2026-08-21
        stmt = select(CoAAudit).where(CoAAudit.request_id == request_id)
        res = await session.execute(stmt)
        audit = res.scalars().first()
        if audit is None:
            logger.debug(
                "radius.coa.audit_not_found",
                request_id=request_id,
                outcome=outcome,
            )
            return False

        audit.status = status
        audit.latency_ms = latency_ms
        audit.error_message = error_message
        audit.updated_at = datetime.now(UTC)
        await session.flush()

        logger.debug(
            "radius.coa.audit_outcome",
            request_id=request_id,
            outcome=normalized,
            status=status,
            latency_ms=latency_ms,
        )
        return True

    async def change_bandwidth(
        self,
        nas_ip: str,
        secret: SecretStr,
        username: str,
        max_down_kbps: int,
        max_up_kbps: int,
        vendor: str = "mikrotik",  # mikrotik, unifi, etc
        session: AsyncSession | None = None,
        nas_port: int = 3799,
        session_id: str | None = None,
        framed_ip: str | None = None,
    ) -> bool:
        """High-Level API to change bandwidth.
        IMPLEMENTS THE "HARDCODED" LOGIC requested by User for stability.
        """
        task_id = str(uuid.uuid4())
        # [DATE: 2026-09-02] [randyhartonosetiawan23@mhs.politala.ac.id]
        # CHANGE  : Include requested rates in the bandwidth idempotency key.
        # REASON  : A target can legitimately receive different rate changes;
        #           target-only keys incorrectly classify them as duplicates.
        # IMPACT  : Internal CoA service dispatch deduplication only.
        # REF     : COA-API-IDEMPOTENCY-PUBLISH-FAILURE
        idem_key = build_dispatch_idempotency_key(
            action=f"change_bandwidth:{max_down_kbps}:{max_up_kbps}",
            nas_ip=nas_ip,
            session_id=session_id,
            framed_ip=framed_ip,
            username=username,
        )
        raw_attrs: list[dict[str, Any]] = []

        # Identify target session/user first.
        if username:
            raw_attrs.append({"id": 1, "value": username, "data_type": "string"})
        if session_id:
            raw_attrs.append({"id": 44, "value": session_id, "data_type": "string"})
        if framed_ip:
            # Strip CIDR if present
            f_ip = framed_ip.split("/")[0] if "/" in framed_ip else framed_ip
            raw_attrs.append({"id": 8, "value": f_ip, "data_type": "ip"})

        if vendor.lower() in ["mikrotik", "mikrotik_v6", "mikrotik_v7"]:
            raw_attrs.append(
                {
                    "id": 26,
                    "vendor_id": 14988,
                    "vendor_type": 8,
                    "value": f"{max_up_kbps}k/{max_down_kbps}k",
                    "data_type": "string",
                },
            )
        else:
            raw_attrs.append(
                {
                    "id": 26,
                    "vendor_id": 14122,
                    "vendor_type": 2,
                    "value": str(max_down_kbps * 1024),
                    "data_type": "integer",
                },
            )
            raw_attrs.append(
                {
                    "id": 26,
                    "vendor_id": 14122,
                    "vendor_type": 3,
                    "value": str(max_up_kbps * 1024),
                    "data_type": "integer",
                },
            )

        return await self.send_coa_request_async(
            nas_ip=nas_ip,
            secret=secret,
            task_id=task_id,
            vendor_strategy=vendor,
            attributes=raw_attrs,
            username=username,
            session=session,
            request_type="change_bandwidth",
            nas_port=nas_port,
            acct_session_id=session_id,
            framed_ip=framed_ip,
            idempotency_key=idem_key,
        )

    async def quarantine_session(
        self,
        nas_ip: str,
        secret: SecretStr,
        vlan_id: str,
        username: str | None = None,
        session_id: str | None = None,
        session: AsyncSession | None = None,
        nas_port: int = 3799,
        framed_ip: str | None = None,
        calling_station_id: str | None = None,
    ) -> bool:
        """[2026-05-16] Quarantine Orchestrator.
        Moves a session to a restricted VLAN instead of disconnecting.
        Uses RFC 2868/3580 attributes for dynamic VLAN assignment.
        """
        task_id = str(uuid.uuid4())
        idem_key = build_dispatch_idempotency_key(
            action=f"quarantine:{vlan_id}",
            nas_ip=nas_ip,
            session_id=session_id,
            framed_ip=framed_ip,
            calling_station_id=calling_station_id,
            username=username,
        )
        raw_attrs: list[dict[str, Any]] = []

        # Target identifiers
        if username:
            raw_attrs.append({"id": 1, "value": username, "data_type": "string"})
        if session_id:
            raw_attrs.append({"id": 44, "value": session_id, "data_type": "string"})
        if calling_station_id:
            raw_attrs.append(
                {"id": 31, "value": calling_station_id, "data_type": "string"},
            )

        # VLAN Assignment Attributes (RFC 3580)
        # 64: Tunnel-Type = 13 (VLAN)
        raw_attrs.append({"id": 64, "value": "13", "data_type": "integer"})
        # 65: Tunnel-Medium-Type = 6 (802)
        raw_attrs.append({"id": 65, "value": "6", "data_type": "integer"})
        # 81: Tunnel-Private-Group-ID = VLAN ID
        raw_attrs.append({"id": 81, "value": vlan_id, "data_type": "string"})

        logger.info(
            "radius.coa.quarantine",
            nas_ip=nas_ip,
            vlan_id=vlan_id,
            username=username,
            task_id=task_id,
        )

        return await self.send_coa_request_async(
            nas_ip=nas_ip,
            secret=secret,
            task_id=task_id,
            attributes=raw_attrs,
            username=username,
            session=session,
            request_type="quarantine",
            action=CoAAction.COA,
            acct_session_id=session_id,
            nas_port=nas_port,
            framed_ip=framed_ip,
            calling_station_id=calling_station_id,
            idempotency_key=idem_key,
        )

    async def send_pod_request(
        self,
        nas_ip: str,
        secret: SecretStr,
        username: str | None = None,
        session_id: str | None = None,
        session: AsyncSession | None = None,
        nas_port: int = 3799,
        framed_ip: str | None = None,
        calling_station_id: str | None = None,
    ) -> bool:
        """[2026-05-16] New high-priority Kill Switch API.
        Sends a Packet of Disconnect (PoD) to Go engine.
        """
        return await self.send_disconnect_request(
            nas_ip=nas_ip,
            secret=secret,
            username=username,
            session_id=session_id,
            session=session,
            nas_port=nas_port,
            framed_ip=framed_ip,
            calling_station_id=calling_station_id,
        )

    async def send_disconnect_request(
        self,
        nas_ip: str,
        secret: SecretStr,
        username: str | None = None,
        session_id: str | None = None,
        session: AsyncSession | None = None,
        nas_port: int = 3799,
        framed_ip: str | None = None,
        calling_station_id: str | None = None,
    ) -> bool:
        """[MODERNIZED] Send PoD (Packet of Disconnect) to Go engine.
        [RFC 5176] Standardized disconnect request.
        """
        task_id = str(uuid.uuid4())

        # [CLEANUP] Ensure framed_ip is just the IP address (strip CIDR if any)
        if framed_ip and "/" in framed_ip:
            framed_ip = framed_ip.split("/")[0]

        raw_attrs: list[dict[str, Any]] = []
        if username:
            raw_attrs.append({"id": 1, "value": username, "data_type": "string"})
        if session_id:
            raw_attrs.append({"id": 44, "value": session_id, "data_type": "string"})
        if calling_station_id:
            raw_attrs.append(
                {"id": 31, "value": calling_station_id, "data_type": "string"},
            )

        idem_key = build_dispatch_idempotency_key(
            action="disconnect",
            nas_ip=nas_ip,
            session_id=session_id,
            framed_ip=framed_ip,
            calling_station_id=calling_station_id,
            username=username,
        )
        logger.info(
            "radius.disconnect.publish",
            nas_ip=nas_ip,
            username=username,
            session_id=session_id,
            framed_ip=framed_ip,
            calling_station_id=calling_station_id,
            task_id=task_id,
        )

        return await self.send_coa_request_async(
            nas_ip=nas_ip,
            secret=secret,
            task_id=task_id,
            username=username,
            attributes=raw_attrs,
            session=session,
            request_type="disconnect",
            action=CoAAction.DISCONNECT,
            acct_session_id=session_id,
            nas_port=nas_port,
            framed_ip=framed_ip,
            calling_station_id=calling_station_id,
            idempotency_key=idem_key,
        )

    async def disconnect_user(self, session: Any, username: str) -> int:
        """Disconnect all active sessions for a user.
        Finds active sessions in RadAcct, resolves NAS secret, and sends disconnects.

        [PERF] Also invalidates session cache for consistency.
        """
        from sqlmodel import select

        from app.domains.radius.models import RadAcct
        from app.domains.radius.services.redis_session_validator import (
            filter_active_sessions_redis,
        )
        from app.domains.radius.services.session_cache import radius_session_cache

        # Find active sessions
        stmt = select(RadAcct).where(
            RadAcct.username == username,
            RadAcct.acctstoptime.is_(None),
        )
        res = await _exec_model(session, stmt)
        active_sessions = res.all()
        active_sessions = await filter_active_sessions_redis(username, active_sessions)

        count = 0
        for acct in active_sessions:
            if not acct.nasipaddress:
                continue

            # Fetch NAS secret (including aliases)
            from app.domains.radius.services.nas_service import nas_service

            nas = await nas_service.get_by_any_ip(session, str(acct.nasipaddress))

            if nas and nas.secret:
                # [2026-05-05]
                # CHANGE  : Cast acct.nasipaddress to str before passing to send_disconnect_request
                # REASON  : nas_ip: str parameter rejects IPv4Address; asyncpg raises DataError
                #           when SQLAlchemy later re-binds the value to a VARCHAR-typed column.
                # IMPACT  : disconnect_user CoA path
                # REF     : none
                ok = await self.send_disconnect_request(
                    nas_ip=str(acct.nasipaddress),
                    secret=SecretStr(nas.secret),
                    username=username,
                    session_id=acct.acctsessionid,
                    session=session,
                    framed_ip=str(acct.framedipaddress)
                    if acct.framedipaddress
                    else None,
                    calling_station_id=acct.callingstationid,
                )
                if ok:
                    count += 1

                # [PERF] Invalidate individual session from cache
                if acct.acctuniqueid:
                    await radius_session_cache.invalidate_session(acct.acctuniqueid)
            else:
                logger.warning("disconnect_user.no_nas", ip=acct.nasipaddress)

        # [PERF] Invalidate user's active sessions cache
        if count > 0:
            await radius_session_cache.invalidate_user_sessions(username)
            logger.info(
                "disconnect_user.cache_invalidated",
                username=username,
                sessions_disconnected=count,
            )

        return count

    async def propagate_profile_change(
        self,
        session: Any,
        profile_name: str,
        max_down_kbps: int | None = None,
        max_up_kbps: int | None = None,
        force_disconnect: bool = False,
    ) -> int:
        """[BULK] Propagate profile changes to all active sessions in the group.
        Used when a RadiusProfile (group) is updated.

        Logic:
        1. Find all active sessions where user belongs to this group.
        2. If force_disconnect: send Disconnect-Request.
        3. If bandwidth changed: send CoA-Request with new limits.
        """
        # 1. Find users in this group
        # [PERF] Join RadAcct with RadUserGroup to find sessions needing update
        # [ALIASED] We join on nasname OR check if nasipaddress is in aliases
        from sqlalchemy import or_, text
        from sqlmodel import select

        from app.domains.radius.models import Nas, RadAcct, RadUserGroup

        stmt = (
            select(RadAcct, Nas.secret, Nas.type_)
            .join(RadUserGroup, RadAcct.username == RadUserGroup.username)
            .join(
                Nas,
                or_(
                    cast(RadAcct.nasipaddress, String) == Nas.nasname,
                    text("cast(radacct.nasipaddress as text) = ANY(nas.aliases)"),
                ),
            )
            .where(
                RadUserGroup.groupname == profile_name,
                RadAcct.acctstoptime.is_(None),
            )
        )

        res = await _exec_model(session, stmt)
        active_entries = res.all()  # Returns tuples of (RadAcct, secret, nas_type)

        # Filter stale sessions via Redis per-user before sending CoA
        from collections import defaultdict

        from app.domains.radius.services.redis_session_validator import (
            filter_active_sessions_redis,
        )

        by_user: dict[str, list[tuple]] = defaultdict(list)
        for entry in active_entries:
            by_user[entry[0].username].append(entry)

        filtered_entries: list[tuple] = []
        for user, entries in by_user.items():
            accts = [e[0] for e in entries]
            valid_accts = await filter_active_sessions_redis(user, accts)
            valid_set = {id(a) for a in valid_accts}
            for entry in entries:
                if id(entry[0]) in valid_set:
                    filtered_entries.append(entry)

        count = 0
        for acct, secret, nas_type in filtered_entries:
            if not secret:
                continue

            ok = False
            # [2026-05-05] Antigravity
            # CHANGE  : Cast acct.nasipaddress to str at every call site in propagate_profile_change
            # REASON  : IPv4Address objects are rejected by asyncpg when bound to VARCHAR parameters.
            #           str() is the safe, idiomatic coercion.
            # IMPACT  : All bulk profile-change CoA operations
            # REF     : none
            nas_ip_str = str(acct.nasipaddress)
            if force_disconnect:
                ok = await self.send_disconnect_request(
                    nas_ip=nas_ip_str,
                    secret=SecretStr(secret),
                    username=acct.username,
                    session_id=acct.acctsessionid,
                    session=session,
                    framed_ip=str(acct.framedipaddress)
                    if acct.framedipaddress
                    else None,
                    calling_station_id=acct.callingstationid,
                )
            elif max_down_kbps is not None and max_up_kbps is not None:
                ok = await self.change_bandwidth(
                    nas_ip=nas_ip_str,
                    secret=SecretStr(secret),
                    username=acct.username or "unknown",
                    max_down_kbps=max_down_kbps,
                    max_up_kbps=max_up_kbps,
                    vendor=nas_type.value
                    if hasattr(nas_type, "value")
                    else str(nas_type),
                    session=session,
                    session_id=acct.acctsessionid,
                    framed_ip=str(acct.framedipaddress)
                    if acct.framedipaddress
                    else None,
                )

            if ok:
                count += 1

        if count > 0:
            logger.info(
                "radius.profile.propagate_success",
                profile=profile_name,
                sessions_updated=count,
                force_disconnect=force_disconnect,
            )

        return count


radius_coa_service = RadiusCoAService()
