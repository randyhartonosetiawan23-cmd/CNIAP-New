from __future__ import annotations

import asyncio
import os
import uuid
from dataclasses import dataclass
from typing import Any

import httpx
from structlog import get_logger

logger = get_logger("service.routeros")


@dataclass(slots=True)
class RouterOSConfig:
    base_url: str
    username: str
    password: str
    timeout_seconds: float = 10.0
    max_retries: int = 3


class RouterOSService:
    """RouterOS adapter with retry + idempotency guards."""

    def __init__(self) -> None:
        self._op_cache: dict[str, dict[str, Any]] = {}

    def _load_config(self) -> RouterOSConfig:
        base_url = os.getenv("ROUTEROS_API_BASE_URL", "").rstrip("/")
        username = os.getenv("ROUTEROS_API_USERNAME", "")
        password = os.getenv("ROUTEROS_API_PASSWORD", "")
        if not base_url or not username or not password:
            msg = "RouterOS API credentials are not configured"
            raise RuntimeError(msg)
        return RouterOSConfig(
            base_url=base_url,
            username=username,
            password=password,
            timeout_seconds=float(os.getenv("ROUTEROS_API_TIMEOUT", "10")),
            max_retries=int(os.getenv("ROUTEROS_API_MAX_RETRIES", "3")),
        )

    async def _request(
        self,
        method: str,
        path: str,
        payload: dict[str, Any] | None = None,
        idempotency_key: str | None = None,
    ) -> dict[str, Any]:
        cfg = self._load_config()
        if idempotency_key and idempotency_key in self._op_cache:
            return self._op_cache[idempotency_key]

        headers = {"Content-Type": "application/json"}
        if idempotency_key:
            headers["X-Idempotency-Key"] = idempotency_key

        last_error: Exception | None = None
        for attempt in range(1, cfg.max_retries + 1):
            try:
                async with httpx.AsyncClient(
                    timeout=cfg.timeout_seconds,
                    auth=(cfg.username, cfg.password),
                ) as client:
                    response = await client.request(
                        method=method,
                        url=f"{cfg.base_url}{path}",
                        json=payload,
                        headers=headers,
                    )
                    response.raise_for_status()
                    data = response.json() if response.content else {"ok": True}
                    if idempotency_key:
                        self._op_cache[idempotency_key] = data
                    return data
            except (httpx.TimeoutException, httpx.HTTPError) as exc:
                last_error = exc
                if attempt < cfg.max_retries:
                    await asyncio.sleep(0.5 * attempt)
                    continue
                raise

        raise RuntimeError(str(last_error) if last_error else "RouterOS request failed")

    async def provision_hotspot_user(
        self,
        *,
        username: str,
        password: str,
        profile: str,
        rate_limit: str | None = None,
        shared_users: int | None = None,
        idempotency_key: str | None = None,
    ) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "name": username,
            "password": password,
            "profile": profile,
        }
        if rate_limit:
            payload["rate-limit"] = rate_limit
        if shared_users is not None:
            payload["shared-users"] = shared_users

        op_key = idempotency_key or str(uuid.uuid4())
        return await self._request(
            "PUT",
            f"/rest/ip/hotspot/user/{username}",
            payload=payload,
            idempotency_key=op_key,
        )

    async def reconcile_hotspot_users(self, usernames: list[str]) -> dict[str, Any]:
        remote = await self._request("GET", "/rest/ip/hotspot/user")
        remote_names = {
            item.get("name")
            for item in (remote if isinstance(remote, list) else [])
            if isinstance(item, dict)
        }
        local_names = set(usernames)
        return {
            "missing_on_router": sorted(local_names - remote_names),
            "orphan_on_router": sorted(remote_names - local_names),
        }


routeros_service = RouterOSService()
