# [2026-05-06] AI-ASSISTANT
# CHANGE  : Create RadiusAccountingConsumer — RabbitMQ consumer for accounting events
# REASON  : Policy Engine enforcement (Auto-Disconnect / Dynamic Bandwidth Split) requires
#           real-time trigger on Acct-Start and Acct-Stop events from Go Engine.
#           Polling (enforce_quotas_task every 5min) handles the interval, but this
#           consumer ensures near-instant enforcement (<2s) on each login event.
# IMPACT  : background_services, policy_service (ACCOUNTING scope), quota_service
# REF     : implementation_plan.md — Phase 4: Event Trigger
"""RADIUS Accounting Event Consumer.

Consumes accounting events from RabbitMQ (published by Go Engine) and evaluates
the Smart Policy Engine in real-time.

Exchange: go.radius.accounting
Routing Keys:
  - accounting.start   → Evaluate policy (Auto-Disconnect / Dynamic Split)
  - accounting.stop    → Evaluate policy (Re-calculate bandwidth split)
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


class RadiusAccountingConsumer:
    """Consumes RADIUS accounting start/stop events from Go Engine RabbitMQ exchange
    and triggers Smart Policy Engine evaluation for each login event.

    This enables:
    - Auto-Disconnect oldest session upon Acct-Start (if limit exceeded)
    - Dynamic Bandwidth Split upon Acct-Start and Acct-Stop
    """

    # [2026-06-08] Codex
    # Lua script for atomic clamp-decrement on accounting.stop.
    # Defined at class level to avoid re-creating the string on every event.
    # Executes atomically in Redis — concurrent stop events are serialised,
    # preventing the counter from going negative.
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
        self.queue_name = "py.radius.accounting.policy"
        self.exchange_name = "go.radius.accounting"
        # Bind to start, stop, and interim events
        self.routing_keys = [
            "accounting.start",
            "accounting.stop",
            "accounting.interim",
        ]

    async def start(self) -> None:
        """Start the background consumer."""
        if self._is_running:
            return
        self._is_running = True
        self._consume_task = asyncio.create_task(self._consume_loop())
        logger.info("radius_accounting_consumer.started")

    async def stop(self) -> None:
        """Stop the background consumer."""
        self._is_running = False
        if self._connection:
            with contextlib.suppress(Exception):
                await self._connection.close()
        if self._consume_task:
            self._consume_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._consume_task
        logger.info("radius_accounting_consumer.stopped")

    async def _consume_loop(self) -> None:
        """Main consumption loop with reconnection backoff."""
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
                    # Low prefetch to avoid overwhelming policy engine under burst load
                    await channel.set_qos(prefetch_count=5)

                    # Declare exchange as TOPIC to match Go Engine's publish pattern
                    exchange = await channel.declare_exchange(
                        self.exchange_name,
                        type=aio_pika.ExchangeType.TOPIC,
                        durable=True,
                    )

                    # Dedicated durable queue so messages survive restarts
                    queue = await channel.declare_queue(
                        self.queue_name,
                        durable=True,
                    )

                    # Bind to accounting.start and accounting.stop
                    for rk in self.routing_keys:
                        await queue.bind(exchange, routing_key=rk)

                    logger.info(
                        "radius_accounting_consumer.listening",
                        queue=self.queue_name,
                        routing_keys=self.routing_keys,
                    )

                    async with queue.iterator() as queue_iter:
                        async for message in queue_iter:
                            async with message.process():
                                routing_key = message.routing_key or "unknown"
                                await self._handle_event(routing_key, message.body)

            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.exception(
                    "radius_accounting_consumer.connection_error", error=str(e),
                )
                await asyncio.sleep(5)  # Reconnect backoff

    async def _handle_event(self, routing_key: str, body: bytes) -> None:
        """Route accounting events to the appropriate handler."""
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
            logger.debug(
                "radius_accounting_consumer.skip_no_username",
                routing_key=routing_key,
            )
            return

        logger.info(
            "radius_accounting_consumer.event_received",
            routing_key=routing_key,
            username=username,
        )

        # [2026-06-08] Codex
        # CHANGE  : Update NAS radius channel in Redis on every accounting event.
        # REASON  : This is the only real-time writer for cniap:nas:{id}:radius — without it
        #           the hash stays empty after startup and Active Sessions stays 0.
        # IMPACT  : NAS Active Sessions KPI card, telemetry summary, per-row session counts.
        # REF     : NAS-SESSION-COUNT-GAP
        nas_ip = (
            payload.get("nas_ip")
            or payload.get("NAS-IP-Address")
            or payload.get("nasipaddress")
        )
        if nas_ip:
            await self._update_nas_session_count(nas_ip, routing_key, payload)

        # Evaluate Policy Engine on Acct-Start, Acct-Stop, and Acct-Interim
        if routing_key in ("accounting.start", "accounting.stop", "accounting.interim"):
            await self._evaluate_smart_policies(username, routing_key, payload)

    async def _update_nas_session_count(
        self,
        nas_ip: str,
        routing_key: str,
        payload: dict[str, Any],
    ) -> None:
        """Write active session count delta to the canonical NAS radius Redis channel.

        Uses HINCRBY for atomic increment/decrement so concurrent events from the
        same NAS do not race. Falls back to the publisher-supplied session_count
        when available (avoids any drift from out-of-order events).

        Key: cniap:nas:{nas_id}:radius  (hash, DB0)
        Fields:
            active_sessions  — running count of open sessions
            last_seen        — ISO-8601 timestamp of last accounting activity
        """
        if not cache.redis:
            return

        try:
            # Resolve NAS ID from the canonical DB0 reverse-lookup key.
            lookup_key = f"cniap:nas:lookup:ip:{nas_ip}"
            raw_id = await cache.redis.get(lookup_key)
            if not raw_id:
                logger.debug(
                    "accounting.session_count.nas_not_found",
                    nas_ip=nas_ip,
                )
                return

            # cache.set() stores the value as a JSON-encoded string (e.g. '"42"' or '42').
            try:
                nas_id = int(json.loads(raw_id))
            except (ValueError, TypeError, json.JSONDecodeError):
                nas_id = int(raw_id)

            redis_key = f"cniap:nas:{{{nas_id}}}:radius"
            now_iso = datetime.now(UTC).isoformat()

            # If the publisher already counted sessions on their side, use it directly.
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
                logger.debug(
                    "accounting.session_count.set",
                    nas_id=nas_id,
                    count=publisher_count,
                    routing_key=routing_key,
                )
                # Broadcast immediately for publisher-supplied counts too.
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

            # Atomic increment / decrement via Lua script.
            # [2026-06-08] Codex
            # CHANGE  : Replace read-check-decrement (TOCTOU) with a single Lua script.
            # REASON  : Two concurrent accounting.stop events both reading count=1 would
            #           each pass the `current > 0` guard and produce -1. Lua executes
            #           atomically inside Redis so concurrent stop events are serialised.
            # IMPACT  : NAS session counter correctness under burst stop events.
            # REF     : NAS-SESSION-COUNT-GAP
            # [2026-06-08] Codex
            # CHANGE  : accounting.interim only refreshes last_seen — never mutates counter.
            # REASON  : interim is a keepalive for existing sessions, not a new login or
            #           logout. Running HINCRBY on interim events corrupts the counter
            #           (e.g. 143 starts → 143 interims → counter drifts to 5 or wrong value).
            #           Only start/stop change the session count.
            # IMPACT  : NAS session counter correctness — no drift from interim bursts.
            # REF     : NAS-SESSION-COUNT-GAP
            if routing_key == "accounting.interim":
                # Interim: only touch last_seen, do not change the count or broadcast.
                await cache.redis.hset(redis_key, "last_seen", now_iso)
                return

            if routing_key == "accounting.start":
                await cache.redis.hincrby(redis_key, "active_sessions", 1)
            elif routing_key == "accounting.stop":
                # Lua: atomically decrement but clamp at 0.
                await cache.redis.eval(
                    self._LUA_CLAMP_DECR, 2, redis_key, "active_sessions"
                )

            # Refresh last_seen for start/stop only.
            await cache.redis.hset(redis_key, "last_seen", now_iso)

            logger.debug(
                "accounting.session_count.updated",
                nas_id=nas_id,
                routing_key=routing_key,
            )

            # [2026-06-08] Codex
            # CHANGE  : Broadcast metric.update after updating Redis radius channel.
            # REASON  : Without this broadcast the frontend only sees the new count on the
            #           next REST poll (30–60s). Broadcasting allows the useWebSocket handler
            #           to patch NasRow.active_sessions and setTelemetrySummary immediately.
            # IMPACT  : NAS Active Sessions KPI card and per-row Sessions column real-time.
            # REF     : NAS-SESSION-COUNT-GAP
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
            # Non-critical path — never block policy evaluation.
            logger.warning(
                "accounting.session_count.update_failed",
                nas_ip=nas_ip,
                error=str(e),
            )

    async def _evaluate_smart_policies(
        self, username: str, routing_key: str, payload: dict[str, Any],
    ) -> None:
        """Call Policy Engine (ACCOUNTING scope) for the user.

        This triggers:
        - System: Auto-Disconnect Oldest Session   (radius_coa_disconnect_oldest)
        - System: Dynamic Bandwidth Splitting       (bandwidth_limit_dynamic)
        """
        try:
            logger.debug("accounting.consumer.eval_start", payload=payload)
            from app.domains.policy.models.policy import PolicyScope
            from app.domains.policy.services.policy_service import policy_service
            from app.domains.radius.services.quota_service import quota_service

            # [2026-05-06] Antigravity
            # CHANGE  : Include Acct-Session-Id and Routing-Key in context
            # REASON  : Allows Policy Action (bandwidth_limit_dynamic) to distinguish between
            #           Start (new session) and Stop (session cleanup) events.
            # IMPACT  : Real-time dynamic bandwidth accuracy
            # [2026-05-10] engineer@sistem.id
            # CHANGE  : Pass entire payload to policy context
            # REASON  : Provides maximum flexibility for policy rules (e.g., custom VSAs,
            #           simulated profile attributes).
            context = {
                **payload,  # Include all raw fields
                "User-Name": username,
                "Acct-Session-Id": payload.get("acct_session_id", ""),
                "Framed-IP-Address": payload.get("framed_ip_address", ""),
                "Calling-Station-Id": payload.get("calling_station_id", ""),
                "NAS-IP-Address": payload.get("nas_ip", ""),
                "Routing-Key": routing_key,
                "Trigger-Phase": "accounting",
            }

            # Prefer real-time session count from publisher when available
            payload_session_count = payload.get("session_count")
            if isinstance(payload_session_count, int):
                context["Session-Count"] = str(payload_session_count)

            # Metadata properties explicitly injected by FreeRADIUS/Publisher bindings.
            # E.g. Splitting policies condition checks.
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
                    logger.debug(
                        "radius_accounting_consumer.policy_matched",
                        username=username,
                        rule=decision.get("matched_rule", {}).get("name"),
                        actions=decision["actions"],
                    )
                    await quota_service._execute_actions(
                        session, username, decision["actions"], context=context,
                    )
                    await session.commit()
                else:
                    logger.debug(
                        "radius_accounting_consumer.no_action",
                        username=username,
                        reason=decision.get("reason"),
                    )

        except Exception as e:
            logger.exception(
                "radius_accounting_consumer.policy_eval_failed",
                username=username,
                error=str(e),
            )


# Module-level singleton
radius_accounting_consumer = RadiusAccountingConsumer()
