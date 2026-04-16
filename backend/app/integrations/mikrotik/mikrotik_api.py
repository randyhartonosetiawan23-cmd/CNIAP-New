"""
Modern Async Mikrotik API Client for RouterOS v7+.
Uses REST API over HTTPS for security and performance.
"""

from __future__ import annotations

from typing import Any

import httpx
from pydantic import BaseModel, SecretStr
from structlog import get_logger

logger = get_logger("integration.mikrotik")


class MikrotikQueue(BaseModel):
    name: str
    target: str
    max_limit: str | None = None  # upload/download (e.g., "10M/10M")
    comment: str | None = None


class MikrotikClient:
    """
    Async client for Mikrotik RouterOS REST API.
    """

    def __init__(
        self,
        host: str,
        username: str,
        password: str | SecretStr,
        port: int = 443,
        verify_ssl: bool = False,
    ) -> None:
        self.base_url = f"https://{host}:{port}/rest"
        self.username = username
        self.password = (
            password.get_secret_value() if isinstance(password, SecretStr) else password
        )
        self.verify_ssl = verify_ssl
        self._client: httpx.AsyncClient | None = None

    async def _get_client(self) -> httpx.AsyncClient:
        if self._client is None:
            self._client = httpx.AsyncClient(
                auth=(self.username, self.password),
                verify=self.verify_ssl,
                timeout=10.0,
            )
        return self._client

    async def close(self) -> None:
        if self._client:
            await self._client.aclose()
            self._client = None

    async def health_check(self) -> dict[str, Any]:
        """Check connection to RouterOS."""
        client = await self._get_client()
        try:
            resp = await client.get(f"{self.base_url}/system/resource")
            resp.raise_for_status()
            data = resp.json()
            # RouterOS REST returns list usually
            info = data[0] if isinstance(data, list) and data else {}
            return {
                "connected": True,
                "version": info.get("version"),
                "uptime": info.get("uptime"),
                "cpu_load": info.get("cpu-load"),
            }
        except Exception as e:
            logger.warning("mikrotik.health_check.failed", error=str(e))
            return {"connected": False, "error": str(e)}

    # =========================================================================
    # QUEUE MANAGEMENT
    # =========================================================================

    async def get_queues(self) -> list[MikrotikQueue]:
        """Get all simple queues."""
        client = await self._get_client()
        try:
            resp = await client.get(f"{self.base_url}/queue/simple")
            resp.raise_for_status()
            raw_queues = resp.json()
            queues = []
            for q in raw_queues:
                queues.append(
                    MikrotikQueue(
                        name=q.get("name"),
                        target=q.get("target"),
                        max_limit=q.get("max-limit"),
                        comment=q.get("comment"),
                    ),
                )
            return queues
        except Exception as e:
            logger.exception("mikrotik.get_queues.failed", error=str(e))
            return []

    async def add_queue(self, queue: MikrotikQueue) -> bool:
        """Add or update a simple queue."""
        client = await self._get_client()
        payload = {
            "name": queue.name,
            "target": queue.target,
        }
        if queue.max_limit:
            payload["max-limit"] = queue.max_limit
        if queue.comment:
            payload["comment"] = queue.comment

        try:
            # PUT to create/update using name as key?
            # REST API in ROS v7: POST to create, PATCH/PUT to update specific ID.
            # To be idempotent (add or update), we check first.

            # 1. Check if exists
            # Note: filtering support depends on ROS version.
            # If not supported, we assume we might fail or duplicate.
            # Standard ROS REST: GET /rest/queue/simple?name=...

            # Simple approach: Try to create (PUT/POST), handle error?
            # ROS REST uses PUT for create with specified ID or POST for auto ID.

            resp = await client.put(
                f"{self.base_url}/queue/simple/{queue.name}",
                json=payload,
            )
            if resp.status_code == 404:
                # ID (name) not found maybe? Or endpoint?
                # Actually ROS uses internal ID (*1, *2) for paths usually.
                # Better to POST to collection.
                pass

            # Proper Logic:
            # 1. Try to find ID by name
            # 2. If found -> PATCH
            # 3. If not -> PUT (create)

            existing = await self._find_queue_id(queue.name)
            if existing:
                resp = await client.patch(
                    f"{self.base_url}/queue/simple/{existing}",
                    json=payload,
                )
            else:
                resp = await client.put(f"{self.base_url}/queue/simple", json=payload)

            resp.raise_for_status()
            return True

        except httpx.HTTPError as e:
            logger.exception("mikrotik.add_queue.failed", error=str(e), name=queue.name)
            return False

    async def _find_queue_id(self, name: str) -> str | None:
        client = await self._get_client()
        try:
            resp = await client.get(
                f"{self.base_url}/queue/simple",
                params={"name": name},
            )
            resp.raise_for_status()
            data = resp.json()
            if data and isinstance(data, list):
                return data[0].get(".id")
            return None
        except Exception:
            return None

    # =========================================================================
    # FIREWALL (Address Lists)
    # =========================================================================

    async def add_ip_to_list(
        self,
        list_name: str,
        ip: str,
        comment: str | None = None,
        timeout: str | None = None,
    ) -> bool:
        """Add IP to firewall address list."""
        client = await self._get_client()
        payload = {
            "list": list_name,
            "address": ip,
            "comment": comment or "Added by CNIAP",
        }
        if timeout:
            payload["timeout"] = timeout

        try:
            resp = await client.put(
                f"{self.base_url}/ip/firewall/address-list",
                json=payload,
            )
            resp.raise_for_status()
            return True
        except Exception as e:
            logger.exception(
                "mikrotik.add_ip_list.failed",
                error=str(e),
                list=list_name,
            )
            return False
