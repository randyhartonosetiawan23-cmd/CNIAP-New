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
from typing import Any

import aio_pika
from structlog import get_logger

from app.core.config import settings
from app.core.db import get_async_session
from app.core.rabbitmq import get_rabbitmq_ssl_context

logger = get_logger("radius.accounting_consumer")


class RadiusAccountingConsumer:
    """Consumes RADIUS accounting start/stop events from Go Engine RabbitMQ exchange
    and triggers Smart Policy Engine evaluation for each login event.

    This enables:
    - Auto-Disconnect oldest session upon Acct-Start (if limit exceeded)
    - Dynamic Bandwidth Split upon Acct-Start and Acct-Stop
    """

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

        # Evaluate Policy Engine on Acct-Start, Acct-Stop, and Acct-Interim
        if routing_key in ("accounting.start", "accounting.stop", "accounting.interim"):
            await self._evaluate_smart_policies(username, routing_key, payload)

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
