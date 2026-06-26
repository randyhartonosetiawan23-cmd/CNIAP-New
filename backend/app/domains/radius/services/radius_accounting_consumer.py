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
                    "radius_accounting_consumer.connection_error", error=str(e),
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
        if nas_ip:
            await self._update_nas_session_count(nas_ip, routing_key, payload)

        if routing_key in ("accounting.start", "accounting.stop", "accounting.interim"):
            dedup_key = f"cniap:accounting:dedup:{username}:{routing_key}"
            if cache.redis:
                already_seen = await cache.redis.get(dedup_key)
                if already_seen:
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

            try:
                nas_id = int(json.loads(raw_id))
            except (ValueError, TypeError, json.JSONDecodeError):
                nas_id = int(raw_id)

            redis_key = f"cniap:nas:{{{nas_id}}}:radius"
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
                    self._LUA_CLAMP_DECR, 2, redis_key, "active_sessions"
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
        self, username: str, routing_key: str, payload: dict[str, Any],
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
                        session, username, decision["actions"], context=context,
                    )
                    await session.commit()

        except Exception as e:
            logger.exception(
                "radius_accounting_consumer.policy_eval_failed",
                username=username,
                error=str(e),
            )


radius_accounting_consumer = RadiusAccountingConsumer()
