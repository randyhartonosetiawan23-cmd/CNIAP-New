"""RADIUS Accounting Event Consumer.

Consumes accounting events from RabbitMQ (published by Go Engine) and evaluates
the Smart Policy Engine in real-time.

Exchange: go.radius.accounting
Routing Keys:
  - accounting.start   -> Evaluate policy (Auto-Disconnect / Dynamic Split)
  - accounting.stop    -> Evaluate policy (Re-calculate bandwidth split)
"""

from __future__ import annotations

import asyncio
import contextlib
import hashlib
import json
from datetime import UTC, datetime
from typing import Any

import aio_pika
from structlog import get_logger

from app.core.cache import cache
from app.core.config import settings
from app.core.db import get_async_session
from app.core.rabbitmq import get_rabbitmq_ssl_context
from app.core.websocket import broadcast_event

logger = get_logger("radius.accounting_consumer")

# Deduplication TTL for policy evaluation per user (seconds)
# Within this window, duplicate accounting events for the same user skip re-evaluation
_POLICY_DEDUP_TTL = 10


class RadiusAccountingConsumer:
    _LUA_CLAMP_DECR = (
        "local cur = tonumber(redis.call('HGET', KEYS[1], KEYS[2])) or 0\n"
        "if cur > 0 then\n"
        "    return redis.call('HINCRBY', KEYS[1], KEYS[2], -1)\n"
        "end\n"
        "return cur\n"
    )

    @staticmethod
    def _policy_dedup_key(
        username: str,
        routing_key: str,
        payload: dict[str, Any],
    ) -> str:
        """Build a session-scoped, privacy-preserving policy idempotency key."""
        session_identity = (
            payload.get("acct_unique_id")
            or payload.get("Acct-Unique-Session-Id")
            or payload.get("acct_session_id")
            or payload.get("Acct-Session-Id")
            or payload.get("framed_ip_address")
            or payload.get("Framed-IP-Address")
            or payload.get("nas_ip")
            or payload.get("NAS-IP-Address")
            or "unknown-session"
        )
        material = f"{username}\0{routing_key}\0{session_identity}".encode()
        digest = hashlib.sha256(material).hexdigest()
        return f"cniap:accounting:dedup:{digest}"

    def __init__(self) -> None:
        self.url = settings.rabbitmq_url
        self._connection: aio_pika.RobustConnection | None = None
        self._is_running = False
        self._consume_task: asyncio.Task | None = None
        self._message_tasks: set[asyncio.Task[Any]] = set()
        self._semaphore = asyncio.Semaphore(10)
        self.queue_name = "py.radius.accounting.policy"
        self.exchange_name = "go.radius.accounting"
        self.routing_keys = [
            "accounting.start",
            "accounting.stop",
            "accounting.interim",
        ]

    async def start(self) -> None:
        if self._is_running:
            return
        self._is_running = True
        self._consume_task = asyncio.create_task(self._consume_loop())
        logger.info("radius_accounting_consumer.started")

    async def stop(self) -> None:
        self._is_running = False
        if self._connection:
            with contextlib.suppress(Exception):
                await self._connection.close()
        if self._consume_task:
            self._consume_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._consume_task
        await self._drain_message_tasks()
        logger.info("radius_accounting_consumer.stopped")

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
                        self.exchange_name,
                        type=aio_pika.ExchangeType.TOPIC,
                        durable=True,
                    )

                    queue = await channel.declare_queue(
                        self.queue_name,
                        durable=True,
                    )

                    for rk in self.routing_keys:
                        await queue.bind(exchange, routing_key=rk)

                    logger.info(
                        "radius_accounting_consumer.listening",
                        queue=self.queue_name,
                        routing_keys=self.routing_keys,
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
                    "radius_accounting_consumer.connection_error",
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
                "radius_accounting_consumer.process_task_failed",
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
                routing_key = message.routing_key or "unknown"
                await self._handle_event(routing_key, message.body)

    async def _handle_event(self, routing_key: str, body: bytes) -> None:
        try:
            payload: dict[str, Any] = json.loads(body)
        except json.JSONDecodeError as e:
            logger.warning("radius_accounting_consumer.invalid_json", error=str(e))
            return

        username = (
            payload.get("username")
            or payload.get("User-Name")
            or payload.get("Username")
        )
        if not username:
            return

        nas_ip = (
            payload.get("nas_ip")
            or payload.get("NAS-IP-Address")
            or payload.get("nasipaddress")
        )

        logger.debug(
            "radius_accounting_consumer.event_received",
            routing_key=routing_key,
            username=username,
            nas_ip=nas_ip,
        )

        if nas_ip:
            await self._update_nas_session_count(nas_ip, routing_key, payload)

        if routing_key in ("accounting.start", "accounting.stop", "accounting.interim"):
            dedup_key = self._policy_dedup_key(username, routing_key, payload)
            if cache.redis:
                already_seen = await cache.redis.get(dedup_key)
                if already_seen:
                    logger.debug(
                        "radius_accounting_consumer.dedup_skip",
                        username=username,
                        routing_key=routing_key,
                    )
                    return
                await cache.redis.set(dedup_key, "1", ex=_POLICY_DEDUP_TTL)
            await self._evaluate_smart_policies(username, routing_key, payload)

    async def _update_nas_session_count(
        self,
        nas_ip: str,
        routing_key: str,
        payload: dict[str, Any],
    ) -> None:
        if not cache.redis:
            return

        try:
            lookup_key = f"cniap:nas:lookup:ip:{nas_ip}"
            raw_id = await cache.redis.get(lookup_key)
            if not raw_id:
                return

            # [DATE: 2026-08-17] [Antigravity]
            # CHANGE  : Enclosed multiple exception types in tuple for standard Python 3 exception handling.
            # REASON  : Fix SyntaxError during byte-compilation (invalid Python 2 syntax).
            # IMPACT  : Zero runtime SyntaxError during NAS radius accounting message consumption.
            # REF     : none
            try:
                nas_id = int(json.loads(raw_id))
            except (ValueError, TypeError, json.JSONDecodeError):
                nas_id = int(raw_id)



            # [DATE: 2026-07-28] [randyhartonosetiawan23@mhs.politala.ac.id]
            # CHANGE  : Write the canonical plain-ID NAS RADIUS projection key.
            # REASON  : Brace keys split telemetry state and recreated stale keys after cleanup.
            # IMPACT  : Redis NAS radius hash and frontend metric broadcasts.
            # REF     : CNIAP-0155
            redis_key = f"cniap:nas:{nas_id}:radius"
            now_iso = datetime.now(UTC).isoformat()

            publisher_count = payload.get("session_count")
            if isinstance(publisher_count, int) and routing_key in (
                "accounting.start",
                "accounting.stop",
            ):
                await cache.hset(
                    redis_key,
                    mapping={
                        "active_sessions": str(publisher_count),
                        "last_seen": now_iso,
                    },
                    db_index=settings.REDIS_DB,
                )
                ws_payload: dict[str, Any] = {
                    "nas_id": nas_id,
                    "active_sessions": publisher_count,
                    "source": "freeradius_accounting",
                    "channel": "radius",
                    "contract_version": "nas.telemetry.v1",
                    "timestamp": now_iso,
                }
                await broadcast_event("metric.update", ws_payload, room="monitoring")
                await broadcast_event("metric.update", ws_payload, room="dashboard")
                return

            if routing_key == "accounting.interim":
                await cache.redis.hset(redis_key, "last_seen", now_iso)
                return

            if routing_key == "accounting.start":
                await cache.redis.hincrby(redis_key, "active_sessions", 1)
            elif routing_key == "accounting.stop":
                await cache.redis.eval(
                    self._LUA_CLAMP_DECR,
                    2,
                    redis_key,
                    "active_sessions",
                )

            await cache.redis.hset(redis_key, "last_seen", now_iso)

            new_count_raw = await cache.redis.hget(redis_key, "active_sessions")
            new_count = int(new_count_raw or 0)
            ws_payload: dict[str, Any] = {
                "nas_id": nas_id,
                "active_sessions": new_count,
                "source": "freeradius_accounting",
                "channel": "radius",
                "contract_version": "nas.telemetry.v1",
                "timestamp": now_iso,
            }
            await broadcast_event("metric.update", ws_payload, room="monitoring")
            await broadcast_event("metric.update", ws_payload, room="dashboard")
        except Exception as e:
            logger.warning(
                "accounting.session_count.update_failed",
                nas_ip=nas_ip,
                error=str(e),
            )

    async def _evaluate_smart_policies(
        self,
        username: str,
        routing_key: str,
        payload: dict[str, Any],
    ) -> None:
        try:
            from app.domains.policy.models.policy import PolicyScope
            from app.domains.policy.services.policy_service import policy_service
            from app.domains.radius.services.quota_service import quota_service

            context = {
                **payload,
                "User-Name": username,
                "Acct-Session-Id": payload.get("acct_session_id", ""),
                "Framed-IP-Address": payload.get("framed_ip_address", ""),
                "Calling-Station-Id": payload.get("calling_station_id", ""),
                "NAS-IP-Address": payload.get("nas_ip", ""),
                "Routing-Key": routing_key,
                "Trigger-Phase": "accounting",
            }

            payload_session_count = payload.get("session_count")
            if isinstance(payload_session_count, int):
                context["Session-Count"] = str(payload_session_count)

            for key in ["Profile-Dynamic-Bandwidth-Split", "Profile-Bandwidth-ID"]:
                if key in payload:
                    context[key] = str(payload[key])

            async with get_async_session() as session:
                decision = await policy_service.evaluate_context(
                    session,
                    PolicyScope.ACCOUNTING,
                    context,
                )

                if decision.get("actions"):
                    await quota_service._execute_actions(
                        session,
                        username,
                        decision["actions"],
                        context=context,
                    )
                    await session.commit()

            # ── Unconditional CoA rate-limit enforcement on accounting.start ──
            # [2026-07-23] CNIAP
            # CHANGE  : Send Mikrotik-Rate-Limit via CoA for ALL users on
            #           accounting.start, regardless of dynamic_bandwidth_split.
            # REASON  : Guest profiles have dynamic_bandwidth_split=false,
            #           so the bandwidth_limit_dynamic policy never fires,
            #           and MikroTik never creates a queue. This unconditional
            #           path ensures every user gets a rate-limit queue at
            #           session start time.
            # IMPACT  : CoA sent on accounting.start for all users.
            # REF     : GUEST-QUEUE-FIX-UNCONDITIONAL-COA
            if routing_key == "accounting.start":
                await self._send_initial_rate_limit_coa(username, payload)

        except Exception as e:
            logger.exception(
                "radius_accounting_consumer.policy_eval_failed",
                username=username,
                error=str(e),
            )

    async def _send_initial_rate_limit_coa(
        self,
        username: str,
        payload: dict[str, Any],
    ) -> None:
        """Send CoA with Mikrotik-Rate-Limit on accounting.start for ALL users.

        Resolves the user's group → radgroupreply CNIAP-MikroTik-Rate-Limit,
        then sends the raw value (e.g. "60M/60M") directly as a Mikrotik
        vendor-specific attribute via CoA, ensuring MikroTik creates the
        queue/rate-limit regardless of dynamic_bandwidth_split.
        """
        try:
            import uuid

            from pydantic import SecretStr
            from sqlalchemy import text

            from app.domains.radius.services.nas_service import nas_service
            from app.domains.radius.services.radius_coa_service import (
                radius_coa_service,
            )

            nas_ip = payload.get("nas_ip") or payload.get("NAS-IP-Address")
            if not nas_ip:
                return

            async with get_async_session() as session:
                # 1. Get user's group from radusergroup
                group_result = await session.execute(
                    text(
                        "SELECT groupname FROM radusergroup "
                        "WHERE username = :username ORDER BY priority LIMIT 1",
                    ),
                    {"username": username},
                )
                group_row = group_result.first()
                if not group_row:
                    logger.info(
                        "rate_limit_coa.no_group",
                        username=username,
                    )
                    return
                groupname = group_row[0]

                # 2. Get CNIAP-MikroTik-Rate-Limit from radgroupreply
                #    Value format is "60M/60M" or "61440k/61440k" — send
                #    the raw string directly to MikroTik via CoA.
                rate_result = await session.execute(
                    text(
                        "SELECT value FROM radgroupreply "
                        "WHERE groupname = :groupname "
                        "AND attribute = 'CNIAP-MikroTik-Rate-Limit' LIMIT 1",
                    ),
                    {"groupname": groupname},
                )
                rate_row = rate_result.first()
                if not rate_row:
                    logger.info(
                        "rate_limit_coa.no_rate_attr",
                        username=username,
                        groupname=groupname,
                    )
                    return

                rate_limit_raw = rate_row[0]

                # 3. Resolve NAS secret
                nas = await nas_service.get_by_any_ip(session, nas_ip)
                if not nas or not nas.secret:
                    logger.warning(
                        "rate_limit_coa.nas_not_found",
                        username=username,
                        nas_ip=nas_ip,
                    )
                    return

                acct_session_id = (
                    payload.get("acct_session_id")
                    or payload.get("Acct-Session-Id")
                    or ""
                )
                framed_ip = payload.get("framed_ip_address") or payload.get(
                    "Framed-IP-Address",
                )

                logger.info(
                    "rate_limit_coa.sending",
                    username=username,
                    groupname=groupname,
                    nas_ip=nas_ip,
                    rate_limit=rate_limit_raw,
                )

                # 4. Build raw vendor-specific attribute:
                #    Mikrotik-Rate-Limit = Vendor 14988, Type 8
                #    Send the EXACT string from radgroupreply (e.g. "60M/60M")
                #    to avoid any k/M conversion issues.
                raw_attrs: list[dict[str, Any]] = [
                    {
                        "id": 1,  # User-Name
                        "value": username,
                        "data_type": "string",
                    },
                    {
                        "id": 26,  # Vendor-Specific
                        "vendor_id": 14988,  # MikroTik
                        "vendor_type": 8,  # Mikrotik-Rate-Limit
                        "value": rate_limit_raw,
                        "data_type": "string",
                    },
                ]
                if acct_session_id:
                    raw_attrs.append(
                        {
                            "id": 44,  # Acct-Session-Id
                            "value": acct_session_id,
                            "data_type": "string",
                        },
                    )
                if framed_ip:
                    f_ip = framed_ip.split("/")[0] if "/" in framed_ip else framed_ip
                    raw_attrs.append(
                        {
                            "id": 8,  # Framed-IP-Address
                            "value": f_ip,
                            "data_type": "ip",
                        },
                    )

                task_id = str(uuid.uuid4())
                ok = await radius_coa_service.send_coa_request_async(
                    nas_ip=nas_ip,
                    secret=SecretStr(nas.secret),
                    task_id=task_id,
                    vendor_strategy="mikrotik",
                    attributes=raw_attrs,
                    username=username,
                    session=session,
                    request_type="rate_limit_init",
                    nas_port=3799,
                    acct_session_id=acct_session_id,
                    framed_ip=framed_ip,
                )

                if ok:
                    logger.info(
                        "rate_limit_coa.sent_ok",
                        username=username,
                        nas_ip=nas_ip,
                        rate_limit=rate_limit_raw,
                        task_id=task_id,
                    )
                else:
                    logger.warning(
                        "rate_limit_coa.sent_failed",
                        username=username,
                        nas_ip=nas_ip,
                        rate_limit=rate_limit_raw,
                    )

        except Exception:
            logger.exception(
                "rate_limit_coa.error",
                username=username,
            )


radius_accounting_consumer = RadiusAccountingConsumer()
