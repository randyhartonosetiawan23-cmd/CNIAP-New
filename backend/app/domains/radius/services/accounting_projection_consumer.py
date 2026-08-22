"""ADR-0004 Fase 3 shadow projector for canonical accounting events.

Consumes ``AccountingEventV2`` messages published by the Rust engine after its
authoritative database flush and maintains a rebuildable Redis projection under
the ``radius:v2:*`` namespace.

Shadow semantics (Fase 3):
- The active read path is NOT touched; legacy Go-mirror consumption and NAS
  counters continue unchanged.
- Every write is idempotent (event-id dedup + absolute HSET values), so broker
  redelivery cannot drift counters.
- A periodic reconciliation compares PostgreSQL (authoritative) against the
  projection and logs drift; repair stays disabled by default until cutover.

Envelope contract (see docs/architecture/inter_service_contracts.md):
    {message_id, source, destination, message_type: "AccountingEventV2",
     timestamp, payload: {...v2 fields...}, correlation_id}

# ============================================================
# CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : New shadow consumer + projector for AccountingEventV2 on queue
#               py.radius.accounting.v2 (exchange go.radius.accounting, routing
#               key accounting.interim) writing only radius:v2:* keys, plus a
#               periodic PostgreSQL-vs-projection reconcile loop (repair off).
# REASON      : ADR-0004 Fase 3 requires a single idempotent projector fed by
#               post-commit events before any reader cutover.
# RISK        : Low. New queue and namespace; no existing consumer, reader, or
#               counter path is modified. Broker load limited to interim rates.
# MITIGATION  : Disable via RADIUS_V2_PROJECTION_DISABLED=true; namespace keys
#               are disposable and rebuildable from radacct.
# TESTING     : Unit tests for validation/merge/reconcile plan in
#               backend/tests/domains/radius/services/test_accounting_projection.py;
#               live soak once the Rust publisher gate is enabled in staging.
# APPROVAL    : Randy Hartono Setiawan
# REF         : docs/adr/0004-radius-session-identity-accounting-v2.md
# ============================================================
"""

from __future__ import annotations

import asyncio
import contextlib
import json
import os
import time
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

import aio_pika
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from structlog import get_logger

from app.core.cache import cache
from app.core.config import settings
from app.core.db import get_async_session
from app.core.rabbitmq import get_rabbitmq_ssl_context
from app.domains.radius.models.accounting_inbox import (
    InboxStatus,
    RadiusAccountingEventInbox,
)
from app.domains.radius.models.radius_models import RadAcct

logger = get_logger("radius.accounting_projection")

_QUEUE_NAME = "py.radius.accounting.v2"
_EXCHANGE_NAME = "go.radius.accounting"
_ROUTING_KEYS = ("accounting.interim",)

_NS = "radius:v2"
_SESSION_TTL_SECONDS = 48 * 3600
_EVENT_DEDUP_TTL_SECONDS = 24 * 3600
_RECONCILE_INTERVAL_SECONDS = 300

_ALLOWED_STATUSES = frozenset(
    {"Start", "Interim-Update", "Stop", "Accounting-On", "Accounting-Off"},
)
_CLOSED_STATUSES = frozenset({"Stop", "Accounting-Off"})

# Shadow-phase kill switches; promoted into settings at the Fase 5 cutover.
_DISABLED_ENV = "RADIUS_V2_PROJECTION_DISABLED"
_REPAIR_ENV = "RADIUS_V2_RECONCILE_REPAIR"


@dataclass(frozen=True)
class AccountingEventV2:
    """Validated v2 lifecycle event extracted from a Rust envelope payload."""

    event_id: str
    acct_unique_id: str
    acct_session_id: str
    username: str
    nas_ip: str
    status_type: str
    session_time: int
    input_octets: int
    output_octets: int
    event_timestamp: str | None


def _env_flag(name: str, default: str = "") -> bool:
    return os.environ.get(name, default).strip().lower() in {"1", "true", "yes"}


def validate_event(payload: Any) -> AccountingEventV2 | None:
    """Validate an envelope payload; return None for anything not a usable v2 event."""
    if not isinstance(payload, dict):
        return None
    if payload.get("schema_version") != 2:
        return None

    event_id = payload.get("event_id")
    acct_unique_id = payload.get("acct_unique_id")
    acct_session_id = payload.get("acct_session_id")
    username = payload.get("username")
    nas_ip = payload.get("nas_ip")
    status_type = payload.get("status_type")

    if not all(
        isinstance(value, str) and value.strip()
        for value in (event_id, acct_unique_id, acct_session_id, username, nas_ip)
    ):
        return None
    if not isinstance(status_type, str) or status_type not in _ALLOWED_STATUSES:
        return None

    try:
        session_time = int(payload.get("session_time", 0))
        input_octets = int(payload.get("input_octets", 0))
        output_octets = int(payload.get("output_octets", 0))
    except (TypeError, ValueError):
        return None
    if min(session_time, input_octets, output_octets) < 0:
        return None

    event_timestamp = payload.get("event_timestamp")
    return AccountingEventV2(
        event_id=event_id,
        acct_unique_id=acct_unique_id,
        acct_session_id=acct_session_id,
        username=username,
        nas_ip=nas_ip,
        status_type=status_type,
        session_time=session_time,
        input_octets=input_octets,
        output_octets=output_octets,
        event_timestamp=event_timestamp if isinstance(event_timestamp, str) else None,
    )


def newest_wins(stored_session_time: str | bytes | None, incoming: int) -> bool:
    """Absolute-value merge guard: equal-or-newer progress replaces stored state."""
    if stored_session_time is None:
        return True
    try:
        return incoming >= int(stored_session_time)
    except (TypeError, ValueError):
        return True


def reconcile_plan(
    db_active_ids: set[str],
    projected_members: set[str],
) -> tuple[set[str], set[str]]:
    """Diff authoritative rows against the projection.

    Returns (missing_from_projection, stale_in_projection).
    """
    missing = db_active_ids - projected_members
    stale = projected_members - db_active_ids
    return missing, stale


class AccountingProjectionConsumer:
    """Shadow consumer maintaining the radius:v2:* projection from v2 events."""

    def __init__(self) -> None:
        self.url = settings.rabbitmq_url
        self._connection: aio_pika.RobustConnection | None = None
        self._is_running = False
        self._consume_task: asyncio.Task[Any] | None = None
        self._reconcile_task: asyncio.Task[Any] | None = None
        self._message_tasks: set[asyncio.Task[Any]] = set()
        self._semaphore = asyncio.Semaphore(10)

    async def start(self) -> None:
        if _env_flag(_DISABLED_ENV):
            logger.info("accounting_projection.disabled_by_env")
            return
        if self._is_running:
            return
        self._is_running = True
        self._consume_task = asyncio.create_task(self._consume_loop())
        self._reconcile_task = asyncio.create_task(self._reconcile_loop())
        logger.info(
            "accounting_projection.started",
            queue=_QUEUE_NAME,
            routing_keys=list(_ROUTING_KEYS),
            repair=_env_flag(_REPAIR_ENV),
        )

    async def stop(self) -> None:
        self._is_running = False
        for task in (self._consume_task, self._reconcile_task):
            if task:
                task.cancel()
                with contextlib.suppress(asyncio.CancelledError):
                    await task
        self._consume_task = None
        self._reconcile_task = None
        await self._drain_message_tasks()
        if self._connection:
            with contextlib.suppress(Exception):
                await self._connection.close()
        logger.info("accounting_projection.stopped")

    async def _consume_loop(self) -> None:
        while self._is_running:
            try:
                ssl_context = get_rabbitmq_ssl_context()
                connection = await aio_pika.connect_robust(
                    self.url,
                    ssl_context=ssl_context,
                )
                self._connection = connection

                async with connection:
                    channel = await connection.channel()
                    await channel.set_qos(prefetch_count=50)

                    exchange = await channel.declare_exchange(
                        _EXCHANGE_NAME,
                        type=aio_pika.ExchangeType.TOPIC,
                        durable=True,
                    )
                    queue = await channel.declare_queue(_QUEUE_NAME, durable=True)
                    for routing_key in _ROUTING_KEYS:
                        await queue.bind(exchange, routing_key=routing_key)

                    logger.info(
                        "accounting_projection.listening",
                        queue=_QUEUE_NAME,
                    )

                    async with queue.iterator() as queue_iter:
                        async for message in queue_iter:
                            task = asyncio.create_task(self._process_message(message))
                            self._message_tasks.add(task)
                            task.add_done_callback(self._message_task_done)
            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.exception(
                    "accounting_projection.connection_error",
                    error=str(e),
                )
                await asyncio.sleep(5)

    def _message_task_done(self, task: asyncio.Task[Any]) -> None:
        self._message_tasks.discard(task)
        if task.cancelled():
            return
        exc = task.exception()
        if exc:
            logger.error(
                "accounting_projection.process_task_failed",
                error=str(exc),
            )

    async def _drain_message_tasks(self) -> None:
        if not self._message_tasks:
            return
        done, pending = await asyncio.wait(self._message_tasks, timeout=5)
        for task in done:
            self._message_task_done(task)
        for task in pending:
            task.cancel()
        if pending:
            await asyncio.gather(*pending, return_exceptions=True)
        self._message_tasks.clear()

    async def _process_message(self, message: aio_pika.Message) -> None:
        async with self._semaphore:
            async with message.process():
                try:
                    envelope = json.loads(message.body)
                except json.JSONDecodeError as e:
                    logger.warning("accounting_projection.invalid_json", error=str(e))
                    return
                # Tolerate both enveloped publishes and direct raw-payload posts so
                # staging probes can exercise this path without the full producer.
                payload = (
                    envelope.get("payload", {})
                    if isinstance(envelope, dict) and "payload" in envelope
                    else envelope
                )
                event = validate_event(payload)
                if event is None:
                    logger.warning(
                        "accounting_projection.invalid_event_dropped",
                        message_type=(
                            envelope.get("message_type")
                            if isinstance(envelope, dict)
                            else None
                        ),
                    )
                    return
                await self._project(event)

    async def _project(self, event: AccountingEventV2) -> None:
        if not cache.redis:
            logger.warning("accounting_projection.no_redis")
            return

        dedup_key = f"{_NS}:event:{event.event_id}"
        claimed = await cache.redis.set(
            dedup_key,
            "1",
            nx=True,
            ex=_EVENT_DEDUP_TTL_SECONDS,
        )
        if not claimed:
            logger.debug(
                "accounting_projection.duplicate_skipped",
                event_id=event.event_id,
            )
            return

        # [2026-08-22] ADR-0004 Fase 5: durable cross-restart claim backed by
        # radius_accounting_event_inbox.UNIQUE(event_id); Redis NX remains the
        # hot-path fast filter. DB claim failure degrades to Redis-only in
        # shadow mode and is logged for observability.
        try:
            async with get_async_session() as inbox_session:
                inbox_session.add(
                    RadiusAccountingEventInbox(
                        event_id=event.event_id,
                        source="rust_engine",
                        routing_key="accounting.interim",
                    ),
                )
                await inbox_session.commit()
        except IntegrityError:
            logger.debug(
                "accounting_projection.inbox_duplicate_skipped",
                event_id=event.event_id,
            )
            return
        except Exception:
            logger.exception("accounting_projection.inbox_claim_failed")

        session_key = f"{_NS}:session:{event.acct_unique_id}"
        stored_time = await cache.redis.hget(session_key, "session_time")
        if not newest_wins(stored_time, event.session_time):
            logger.debug(
                "accounting_projection.stale_event_ignored",
                event_id=event.event_id,
            )
            return

        mapping = {
            "username": event.username,
            "acct_session_id": event.acct_session_id,
            "nas_ip": event.nas_ip,
            "status_type": event.status_type,
            "session_time": str(event.session_time),
            "input_octets": str(event.input_octets),
            "output_octets": str(event.output_octets),
            "last_event_id": event.event_id,
            "last_event_timestamp": event.event_timestamp or "",
            "updated_at": str(int(time.time())),
        }
        await cache.redis.hset(session_key, mapping=mapping)
        await cache.redis.expire(session_key, _SESSION_TTL_SECONDS)

        epoch_score = int(time.time())
        if event.status_type in _CLOSED_STATUSES:
            await cache.redis.zrem(f"{_NS}:active", event.acct_unique_id)
            await cache.redis.zrem(f"{_NS}:user:{event.username}", event.acct_unique_id)
        else:
            await cache.redis.zadd(
                f"{_NS}:active",
                {event.acct_unique_id: epoch_score},
            )
            await cache.redis.zadd(
                f"{_NS}:user:{event.username}",
                {event.acct_unique_id: epoch_score},
            )

        logger.debug(
            "accounting_projection.projected",
            event_id=event.event_id,
            status=event.status_type,
        )

        try:
            async with get_async_session() as inbox_session:
                await inbox_session.execute(
                    update(RadiusAccountingEventInbox)
                    .where(
                        RadiusAccountingEventInbox.event_id == event.event_id,
                    )
                    .values(
                        status=InboxStatus.PROCESSED,
                        processed_at=datetime.now(UTC),
                    ),
                )
                await inbox_session.commit()
        except Exception:
            logger.debug(
                "accounting_projection.inbox_mark_processed_failed",
                event_id=event.event_id,
            )

    async def _reconcile_loop(self) -> None:
        repair = _env_flag(_REPAIR_ENV)
        while self._is_running:
            try:
                await asyncio.sleep(_RECONCILE_INTERVAL_SECONDS)
                await self.reconcile_once(repair=repair)
            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.exception("accounting_projection.reconcile_error", error=str(e))

    async def reconcile_once(self, repair: bool = False) -> None:
        """Compare authoritative PostgreSQL actives against the v2 projection."""
        if not cache.redis:
            return

        async with get_async_session() as session:
            result = await session.execute(
                select(RadAcct.acctuniqueid).where(RadAcct.acctstoptime.is_(None)),  # type: ignore[union-attr]
            )
            db_active_ids = {row[0] for row in result.all()}

        members_raw = await cache.redis.zrange(f"{_NS}:active", 0, -1)
        projected_members = {
            member.decode() if isinstance(member, bytes) else str(member)
            for member in members_raw or []
        }

        missing, stale = reconcile_plan(db_active_ids, projected_members)

        repaired = False
        if repair and (missing or stale):
            pipe = cache.redis.pipeline(transaction=False)
            for unique_id in stale:
                pipe.zrem(f"{_NS}:active", unique_id)
            now_score = int(time.time())
            for unique_id in missing:
                pipe.zadd(f"{_NS}:active", {unique_id: now_score})
            await pipe.execute()
            repaired = True

        logger.info(
            "accounting_projection.reconcile",
            db_active=len(db_active_ids),
            projected=len(projected_members),
            missing=len(missing),
            stale=len(stale),
            repaired=repaired,
        )


accounting_projection_consumer = AccountingProjectionConsumer()
