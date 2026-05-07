"""Rust Policy Integration Service.

[POLICY] Handles communication with Rust Engine for policy offloading.
"""

import json
import time

import httpx
from aio_pika import Message, connect_robust
from structlog import get_logger

from app.core.config import settings

logger = get_logger("policy.rust")


class RustPolicyService:
    """Service to offload policy decisions to the high-performance Rust Engine.
    """

    async def sync_policies(self, policies: list[dict]) -> None:
        """Push active policies to Rust Engine via standard messaging pipeline.
        """
        logger.info("Syncing policies to Rust Engine", count=len(policies))

        try:
            from app.core.messaging import send_to_rust_engine
            from app.domains.policy.services.deployment_service import PolicyUpdateMessage
            
            # Construct payload matching Rust's expectations
            payload = PolicyUpdateMessage(
                policy_version=int(time.time()),
                rules=policies
            )
            
            await send_to_rust_engine(
                queue="rust.policy.update",
                message=payload
            )
            logger.info("Successfully queued policies for Rust Engine")

        except Exception as e:
            logger.exception("Failed to sync policies to Rust Engine", error=str(e))
            # Critical error but don't crash main app flow

    async def check_policy_status(self) -> dict:
        """Query Rust Engine API for policy engine status.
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
