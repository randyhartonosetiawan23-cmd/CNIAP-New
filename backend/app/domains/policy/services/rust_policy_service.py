"""
Rust Policy Integration Service.

[POLICY] Handles communication with Rust Engine for policy offloading.
"""

from __future__ import annotations

import json
import time

import httpx
from aio_pika import Message, connect_robust
from structlog import get_logger

from app.core.config import settings

logger = get_logger("policy.rust")


class RustPolicyService:
    """
    Service to offload policy decisions to the high-performance Rust Engine.
    """

    async def sync_policies(self, policies: list[dict]) -> None:
        """
        Push active policies to Rust Engine via RabbitMQ.
        """
        logger.info("Syncing policies to Rust Engine", count=len(policies))

        try:
            # Connect to RabbitMQ using settings
            from app.core.rabbitmq import get_rabbitmq_ssl_context

            ssl_context = get_rabbitmq_ssl_context()
            connection = await connect_robust(
                settings.rabbitmq_url, ssl_context=ssl_context
            )
            async with connection:
                channel = await connection.channel()

                # Ensure queue exists (durable to match Rust consumer)
                await channel.declare_queue("rust.policy.update", durable=True)

                # Construct payload matching Rust's PolicyUpdateMessage
                payload = {"policy_version": int(time.time()), "rules": policies}

                message = Message(
                    body=json.dumps(payload).encode(),
                    content_type="application/json",
                    delivery_mode=2,  # Persistent
                )

                await channel.default_exchange.publish(
                    message,
                    routing_key="rust.policy.update",
                )
                logger.info("Successfully pushed policies to Rust Engine")

        except Exception as e:
            logger.exception("Failed to sync policies to Rust Engine", error=str(e))
            # Critical error but don't crash main app flow
            pass

    async def check_policy_status(self) -> dict:
        """
        Query Rust Engine API for policy engine status.
        """
        # Rust Engine running on port 8090 (per docker-compose)
        url = "http://rust_engine:8090/health"

        async with httpx.AsyncClient(timeout=3.0) as client:
            try:
                resp = await client.get(url)
                if resp.status_code == 200:
                    return {
                        "status": "active",
                        "engine": "rust",
                        "details": resp.json(),
                    }
                return {
                    "status": "unhealthy",
                    "engine": "rust",
                    "code": resp.status_code,
                }
            except Exception as e:
                logger.warning("Rust Engine health check failed", error=str(e))
                return {"status": "unavailable", "engine": "rust", "error": str(e)}


rust_policy_service = RustPolicyService()
