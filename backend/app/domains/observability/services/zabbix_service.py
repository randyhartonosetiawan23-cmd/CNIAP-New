"""Enhanced Zabbix Integration Service.

[OWASP A09] All API calls logged for audit.
[ZERO TRUST] All requests authenticated and validated.

This service provides a secure proxy to Zabbix API.
"""

import os
import time
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import httpx
from structlog import get_logger

from app.core.circuit_breaker import CircuitOpenError, zabbix_breaker
from app.core.config import settings

logger = get_logger("service.zabbix")

# ============================================================
# 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-08-24] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Centralize SNMPv3 protocol mapping for every Zabbix host path.
# REASON      : ensure_host_registered dropped stored auth/privacy protocols and
#               create_host replaced valid integer 0 (MD5/DES) with defaults.
# RISK        : Incorrect mapping prevents Zabbix SNMPv3 authentication.
# MITIGATION  : Preserve Zabbix 7 protocol integers and default only unknown names.
# TESTING     : Regression covers SHA256/AES256 and integer-zero preservation.
# APPROVAL    : Pending final implementation review.
# REF         : NAS-SNMP-MULTIVENDOR-PROFILE-2026-08-24
# ============================================================
_ZABBIX_SNMP_AUTH_PROTOCOLS = {
    "MD5": 0,
    "SHA": 1,
    "SHA1": 1,
    "SHA224": 2,
    "SHA256": 3,
    "SHA384": 4,
    "SHA512": 5,
}
_ZABBIX_SNMP_PRIV_PROTOCOLS = {
    "DES": 0,
    "AES": 1,
    "AES128": 1,
    "AES192": 2,
    "AES256": 3,
    "AES192C": 4,
    "AES256C": 5,
}


def _normalize_snmp_protocol(value: Any) -> str:
    raw_value = getattr(value, "value", value)
    if raw_value is None:
        return ""
    if isinstance(raw_value, int):
        return str(raw_value)
    return str(raw_value).upper().replace("-", "").replace("_", "")


def _zabbix_snmp_auth_protocol(value: Any) -> int:
    """Map persisted SNMP auth protocol names to Zabbix API integers."""
    normalized = _normalize_snmp_protocol(value)
    if normalized.isdigit():
        return int(normalized)
    return _ZABBIX_SNMP_AUTH_PROTOCOLS.get(normalized, 1)


def _zabbix_snmp_priv_protocol(value: Any) -> int:
    """Map persisted SNMP privacy protocol names to Zabbix API integers."""
    normalized = _normalize_snmp_protocol(value)
    if normalized.isdigit():
        return int(normalized)
    return _ZABBIX_SNMP_PRIV_PROTOCOLS.get(normalized, 1)


class ZabbixAPIError(Exception):
    """Zabbix API error."""

    def __init__(self, code: int, message: str) -> None:
        self.code = code
        self.message = message
        super().__init__(f"Zabbix API Error [{code}]: {message}")


def _annotate_hosts_with_interface_availability(
    hosts: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Project primary SNMP-interface state onto the legacy host contract."""
    annotated_hosts: list[dict[str, Any]] = []
    for host in hosts:
        annotated = dict(host)
        interfaces = host.get("interfaces", [])
        if not isinstance(interfaces, list):
            interfaces = []
        primary = next(
            (
                interface
                for interface in interfaces
                if str(interface.get("type")) == "2"
                and str(interface.get("main")) == "1"
            ),
            next(
                (
                    interface
                    for interface in interfaces
                    if str(interface.get("type")) == "2"
                ),
                {},
            ),
        )
        annotated["available"] = str(primary.get("available") or "0")
        annotated["error"] = str(primary.get("error") or "")
        annotated_hosts.append(annotated)
    return annotated_hosts


class ZabbixClient:
    """Secure Zabbix API client with Zero Trust principles.

    [SECURITY] All calls are authenticated and logged.
    [PERF] Uses connection pooling via httpx.AsyncClient.
    [RELIABILITY] Retry logic with exponential backoff.
    """

    def __init__(
        self,
        url: str | None = None,
        user: str | None = None,
        password: str | None = None,
    ) -> None:
        self.url = url or settings.ZABBIX_URL
        self.user = user or settings.ZABBIX_USER
        self.password = password or settings.ZABBIX_PASSWORD.get_secret_value()
        self.timeout = getattr(settings, "ZABBIX_TIMEOUT", 30)
        self.max_retries = getattr(settings, "ZABBIX_MAX_RETRIES", 3)
        self.retry_delay = getattr(settings, "ZABBIX_RETRY_DELAY", 1.0)
        self._auth_token: str | None = None
        self._client: httpx.AsyncClient | None = None
        self._last_health: float = 0.0
        self._health_cache: dict[str, Any] = {}
        self._last_auth_failure: float = 0.0
        self._auth_failure_backoff: float = 300.0

    async def _get_client(self) -> httpx.AsyncClient:
        if self._client is None:
            self._client = httpx.AsyncClient(timeout=float(self.timeout))
        return self._client

    async def close(self) -> None:
        if self._client:
            await self._client.aclose()
            self._client = None

    async def health_check(self) -> dict[str, Any]:
        """[MONITORING] Check Zabbix API connectivity.

        Returns:
            Dict with connected status, version, and latency.

        """
        import time

        # [CACHE] Simple TTL cache (30s) to prevent spamming Zabbix API
        now = time.monotonic()
        if self._last_health > 0 and now - self._last_health < 30:
            return self._health_cache

        if not self.url:
            return {"connected": False, "error": "ZABBIX_URL not configured"}

        start = time.monotonic()
        try:
            result = await self._call("apiinfo.version", {})
            latency = (time.monotonic() - start) * 1000  # ms

            result_data = {
                "connected": True,
                "version": result,
                "latency_ms": round(latency, 2),
                "url": self.url,
            }
            # Update cache
            self._last_health = now
            self._health_cache = result_data
            return result_data
        except ZabbixAPIError as e:
            return {
                "connected": False,
                "error": e.message,
                "url": self.url,
            }
        except Exception as e:
            return {
                "connected": False,
                "error": str(e),
                "url": self.url,
            }

    async def _call(self, method: str, params: dict[str, Any] | None = None) -> Any:
        """[AUDIT] Execute Zabbix JSON-RPC call with retry logic."""
        import asyncio

        if not self.url:
            logger.warning("zabbix.api.no_url")
            return None

        client = await self._get_client()

        payload = {
            "jsonrpc": "2.0",
            "method": method,
            "params": params or {},
            "id": 1,
        }

        # [MODERN] Use Authorization Header for Zabbix 6.4+
        headers = {}
        if method not in {"user.login", "apiinfo.version"}:
            if not self._auth_token:
                await self.authenticate()
            if self._auth_token:
                headers["Authorization"] = f"Bearer {self._auth_token}"

        last_error: Exception | None = None

        for attempt in range(self.max_retries):
            try:
                logger.info(
                    "zabbix.api.call",
                    method=method,
                    attempt=attempt + 1,
                    has_auth=bool(self._auth_token),
                )

                # [RESILIENCE] Circuit breaker — fail fast when Zabbix is unreachable
                async with zabbix_breaker:
                    # [2026-07-11] [randyhartonosetiawan23@mhs.politala.ac.id]
                    # CHANGE  : Redact Zabbix login password from JSON-RPC debug payloads.
                    # REASON  : user.login params include a plaintext password and must never be emitted to logs.
                    # IMPACT  : Zabbix API client observability logs only; request payload remains unchanged.
                    # REF     : none
                    safe_payload = payload
                    if method == "user.login":
                        safe_payload = {
                            **payload,
                            "params": {
                                **payload.get("params", {}),
                                "password": "***REDACTED***",
                            },
                        }
                    logger.debug(
                        "zabbix.api.request",
                        method=method,
                        payload=safe_payload,
                    )
                    response = await client.post(
                        self.url,
                        json=payload,
                        headers=headers,
                    )
                    response.raise_for_status()
                    data = response.json()

                if "error" in data:
                    err = data["error"]
                    logger.debug("zabbix.api.error_response", method=method, error=err)
                    code = err.get("code", -1)
                    message = err.get("message", "Unknown")
                    data_msg = err.get("data")
                    if data_msg:
                        message = f"{message}: {data_msg}"

                    # [FIX 2026-07-11] Only treat -32602 + "Not authorized" as session invalid.
                    # Zabbix 7.4 uses -32602 for ALL param validation errors (including
                    # missing operations, invalid conditions, etc.). Blindly retrying on
                    # ALL -32602 causes infinite re-auth loops.
                    if (
                        code == -32602
                        and data_msg
                        and "Not authorized" in str(data_msg)
                        and method not in {"user.login", "apiinfo.version"}
                    ):
                        logger.warning("zabbix.api.session_invalid", method=method)
                        self._auth_token = None
                        await self.authenticate()
                        if self._auth_token:
                            headers["Authorization"] = f"Bearer {self._auth_token}"
                            continue

                    raise ZabbixAPIError(
                        code,
                        message,
                    )

                return data.get("result")

            except CircuitOpenError as exc:
                # Circuit open — no point retrying, raise immediately
                raise ZabbixAPIError(-32603, str(exc)) from exc
            except httpx.HTTPError as e:
                last_error = e
                logger.warning(
                    "zabbix.api.retry",
                    method=method,
                    attempt=attempt + 1,
                    error=str(e),
                )
                if attempt < self.max_retries - 1:
                    await asyncio.sleep(self.retry_delay * (attempt + 1))
            except ZabbixAPIError:
                raise  # Don't retry API errors

        logger.exception("zabbix.api.http_error", method=method)
        raise ZabbixAPIError(-1, str(last_error)) from last_error

    def _load_password(self) -> str:
        path = os.environ.get("ZABBIX_PASSWORD_FILE")
        if path:
            try:
                return Path(path).read_text(encoding="utf-8").strip()
            except OSError as exc:
                logger.warning(
                    "zabbix.api.password_file_unreadable",
                    path=path,
                    error=str(exc),
                )
        return settings.ZABBIX_PASSWORD.get_secret_value()

    async def authenticate(self) -> str | None:
        """[SECURITY] Authenticate with Zabbix API."""
        self.user = settings.ZABBIX_USER
        self.password = self._load_password()

        if not self.url or not self.user:
            return None
        if not self.password or "[CHANGE_ME]" in self.password:
            logger.error("zabbix.api.auth_misconfigured", user=self.user)
            return None

        now = time.monotonic()
        if (
            self._last_auth_failure
            and now - self._last_auth_failure < self._auth_failure_backoff
        ):
            logger.warning("zabbix.api.auth_backoff", user=self.user)
            return None

        try:
            # Prefer modern schema (username), fallback to legacy schema (user)
            try:
                self._auth_token = await self._call(
                    "user.login",
                    {"username": self.user, "password": self.password},
                )
            except ZabbixAPIError as exc:
                if exc.code != -32602:
                    raise
                logger.warning("zabbix.api.auth_legacy_fallback")
                self._auth_token = await self._call(
                    "user.login",
                    {"user": self.user, "password": self.password},
                )
            logger.info("zabbix.api.authenticated", user=self.user)
            return self._auth_token
        except ZabbixAPIError as exc:
            self._last_auth_failure = time.monotonic()
            logger.warning(
                "zabbix.api.auth_failed",
                user=self.user,
                code=exc.code,
                error=exc.message,
            )
            return None

    # ==========================================================================
    # HOST OPERATIONS
    # ==========================================================================

    async def get_hosts(
        self,
        group_ids: list[str] | None = None,
        host_ids: list[str] | None = None,
        search_ip: str | None = None,
        limit: int = 1000,
    ) -> list[dict[str, Any]]:
        """Get hosts from Zabbix with filtering."""
        if not self._auth_token:
            await self.authenticate()

        if not self._auth_token:
            logger.warning("zabbix.api.auth_unavailable", method="host.get")
            return []

        params: dict[str, Any] = {
            "output": ["hostid", "host", "name", "status", "available"],
            "selectInterfaces": ["ip", "available", "error", "details"],
            "limit": limit,
        }
        if group_ids:
            params["groupids"] = group_ids
        if host_ids:
            params["hostids"] = host_ids
        if search_ip:
            params["filter"] = {"ip": search_ip}

        return await self._call("host.get", params)

    async def get_items(
        self,
        host_id: str,
        key_pattern: str | None = None,
    ) -> list[dict[str, Any]]:
        """Get items for a specific host."""
        if not self._auth_token:
            await self.authenticate()

        if not self._auth_token:
            logger.warning("zabbix.api.auth_unavailable", method="item.get")
            return []

        # [2026-05-17] engineer@sistem.id
        # CHANGE  : Added "snmp_oid" and "type" to output fields.
        # REASON  : Enables the dynamic mapping of SNMP keys to OIDs for the Rust Engine polling flow.
        # IMPACT  : get_items API schema, zabbix_service
        # REF     : none
        params: dict[str, Any] = {
            "output": [
                "itemid",
                "name",
                "key_",
                "lastvalue",
                "units",
                "snmp_oid",
                "type",
            ],
            "hostids": host_id,
            "filter": {"status": 0},  # Only enabled items
        }
        if key_pattern:
            params["search"] = {"key_": key_pattern}
            params["searchWildcardsEnabled"] = True

        result = await self._call("item.get", params)
        return result or []

    async def get_hosts_extended(
        self,
        group_ids: list[str] | None = None,
        limit: int = 1000,
    ) -> list[dict[str, Any]]:
        """[TOPOLOGY] Get hosts with inventory and interface-owned availability."""
        if not self._auth_token:
            await self.authenticate()

        if not self._auth_token:
            logger.warning("zabbix.api.auth_unavailable", method="host.get")
            return []

        # ============================================================
        # 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
        # ============================================================
        # [DATE: 2026-08-24] [randyhartonosetiawan23@mhs.politala.ac.id]
        # CHANGE      : Read SNMP availability/error from Zabbix host interfaces.
        # REASON      : Zabbix 7.4 does not expose a host-level `available` field;
        #               treating it as authoritative marked healthy NAS devices offline.
        # RISK        : Callers relying on the undocumented top-level field must use interfaces.
        # MITIGATION  : Retain host status and return complete SNMP interface diagnostics.
        # TESTING     : Zabbix service parameter tests and observer-only task tests.
        # APPROVAL    : Pending reviewer approval.
        # REF         : NAS-SNMP-MULTIVENDOR-PROFILE-2026-08-24
        # ============================================================
        interface_fields = [
            "interfaceid",
            "ip",
            "dns",
            "port",
            "type",
            "main",
            "available",
            "error",
            "errors_from",
            "disable_until",
        ]
        params: dict[str, Any] = {
            "output": ["hostid", "host", "name", "status"],
            "selectInterfaces": interface_fields,
            "selectInventory": "extend",
            "selectTags": "extend",
            "limit": limit,
        }

        if group_ids:
            params["groupids"] = group_ids

        try:
            result = await self._call("host.get", params)
            return _annotate_hosts_with_interface_availability(result or [])
        except ZabbixAPIError as exc:
            if exc.code != -32602:
                raise

            # Fallback for stricter API schema combinations.
            logger.warning("zabbix.api.host_get_schema_fallback")
            fallback_params: dict[str, Any] = {
                "output": ["hostid", "host", "name", "status"],
                "selectInterfaces": interface_fields,
                "limit": limit,
            }
            if group_ids:
                fallback_params["groupids"] = group_ids

            try:
                result = await self._call("host.get", fallback_params)
                return _annotate_hosts_with_interface_availability(result or [])
            except ZabbixAPIError as fallback_exc:
                logger.warning(
                    "zabbix.api.host_get_failed_after_fallback",
                    code=fallback_exc.code,
                    error=fallback_exc.message,
                )
                return []

    async def get_latest_metrics_bulk(
        self,
        host_ids: list[str],
        keys: list[str],
    ) -> dict[str, dict[str, float]]:
        """[PERF] Fetch latest values for specific keys across multiple hosts.

        Returns:
            Dict: {host_id: {key: value}}

        """
        if not self._auth_token:
            await self.authenticate()

        if not self._auth_token:
            logger.warning("zabbix.api.auth_unavailable", method="item.get")
            return {}

        params = {
            "output": ["hostid", "key_", "lastvalue"],
            "hostids": host_ids,
            "filter": {"key_": keys},
        }

        items = await self._call("item.get", params)
        result: dict[str, dict[str, float]] = {}

        for item in items or []:
            hid = item["hostid"]
            key = item["key_"]
            try:
                val = float(item["lastvalue"])
            except ValueError, TypeError:
                val = 0.0

            if hid not in result:
                result[hid] = {}
            result[hid][key] = val

        return result

    async def get_host_by_ip(self, ip: str) -> dict[str, Any] | None:
        """Find host by IP address."""
        if not self._auth_token:
            await self.authenticate()

        if not self._auth_token:
            logger.warning("zabbix.api.auth_unavailable", method="host.get")
            return None

        result = await self._call(
            "host.get",
            {
                "output": ["hostid", "host", "name", "status"],
                "filter": {"ip": ip},
                "selectInterfaces": ["ip"],
            },
        )

        return result[0] if result else None

    # ==========================================================================
    # PROBLEMS & ALERTS
    # ==========================================================================

    async def get_problems(
        self,
        severity_min: int = 2,  # Average and above
        limit: int = 100,
    ) -> list[dict[str, Any]]:
        """Get active problems/alerts."""
        if not self._auth_token:
            await self.authenticate()

        if not self._auth_token:
            logger.warning("zabbix.api.auth_unavailable", method="problem.get")
            return []

        result = await self._call(
            "problem.get",
            {
                "output": "extend",
                "selectTags": "extend",
                "severities": list(range(severity_min, 6)),
                "sortfield": ["eventid"],
                "sortorder": "DESC",
                "limit": limit,
            },
        )

        return result or []

    async def acknowledge_problem(
        self,
        event_ids: list[str],
        message: str,
        close: bool = False,
    ) -> bool:
        """[AUDIT] Acknowledge problem with message."""
        if not self._auth_token:
            await self.authenticate()

        params: dict[str, Any] = {
            "eventids": event_ids,
            "message": message,
            "action": 6 if close else 2,  # 6 = ack + close, 2 = ack only
        }

        logger.info(
            "zabbix.api.acknowledge",
            event_ids=event_ids,
            close=close,
        )

        result = await self._call("event.acknowledge", params)
        return bool(result)

    # ==========================================================================
    # METRICS & HISTORY
    # ==========================================================================

    async def get_item_history(
        self,
        host_id: str,
        item_keys: list[str],
        period_hours: int = 24,
    ) -> list[dict[str, Any]]:
        """Get metric history for a host."""
        if not self._auth_token:
            await self.authenticate()

        # First get item IDs
        items = await self._call(
            "item.get",
            {
                "hostids": [host_id],
                "filter": {"key_": item_keys},
                "output": ["itemid", "key_", "name", "value_type"],
            },
        )

        if not items:
            return []

        # Get history for each item
        time_from = int((datetime.now(UTC).timestamp()) - (period_hours * 3600))
        history_data = []

        for item in items:
            history = await self._call(
                "history.get",
                {
                    "itemids": [item["itemid"]],
                    "time_from": time_from,
                    "output": "extend",
                    "sortfield": "clock",
                    "sortorder": "DESC",
                    "limit": 1000,
                },
            )

            history_data.append(
                {
                    "item": item,
                    "history": history or [],
                },
            )

        return history_data

    async def get_trends(
        self,
        host_id: str,
        item_keys: list[str],
        period_days: int = 7,
    ) -> list[dict[str, Any]]:
        """Get long-term trend data for a host.

        Zabbix trend.get returns aggregated data (hourly averages for data older than 24h).
        Useful for weekly/monthly views.
        """
        if not self._auth_token:
            await self.authenticate()

        # First get item IDs
        items = await self._call(
            "item.get",
            {
                "hostids": [host_id],
                "filter": {"key_": item_keys},
                "output": ["itemid", "key_", "name", "value_type"],
            },
        )

        if not items:
            return []

        # Get trends for each item
        time_from = int((datetime.now(UTC).timestamp()) - (period_days * 86400))
        trend_data = []

        for item in items:
            trends = await self._call(
                "trend.get",
                {
                    "itemids": [item["itemid"]],
                    "time_from": time_from,
                    "output": "extend",
                },
            )

            trend_data.append(
                {
                    "item": item,
                    "trends": trends or [],
                    "period_days": period_days,
                },
            )

        return trend_data

    async def get_maps(self, limit: int = 50) -> list[dict[str, Any]]:
        """Get available network maps.

        Returns list of maps with basic info.
        """
        if not self._auth_token:
            await self.authenticate()

        result = await self._call(
            "map.get",
            {
                "output": ["sysmapid", "name", "width", "height"],
                "selectLinks": "extend",
                "selectSelements": ["selementid", "elementtype", "label", "x", "y"],
                "limit": limit,
            },
        )

        return result or []

    async def get_map_by_id(self, map_id: str) -> dict[str, Any] | None:
        """Get detailed map with elements and links.

        Returns map topology for visualization.
        """
        if not self._auth_token:
            await self.authenticate()

        result = await self._call(
            "map.get",
            {
                "sysmapids": [map_id],
                "output": "extend",
                "selectLinks": "extend",
                "selectSelements": "extend",
            },
        )

        if result:
            map_data = result[0]
            # Enrich elements with host data
            for element in map_data.get("selements", []):
                if element.get("elementtype") == "0":  # Host
                    element_id = element.get("elements", [{}])[0].get("hostid")
                    if element_id:
                        hosts = await self._call(
                            "host.get",
                            {
                                "hostids": [element_id],
                                "output": [
                                    "hostid",
                                    "host",
                                    "name",
                                    "status",
                                    "available",
                                ],
                                "selectInterfaces": ["ip"],
                            },
                        )
                        if hosts:
                            element["host_data"] = hosts[0]
            return map_data

        return None

    async def get_graph_data(
        self,
        host_id: str,
        item_keys: list[str] | None = None,
        period_hours: int = 24,
    ) -> dict[str, Any]:
        """Get chart-ready time series data.

        Returns data formatted for frontend chart libraries (Recharts).
        Default keys: CPU load, memory utilization.
        """
        if not self._auth_token:
            await self.authenticate()

        if item_keys is None:
            item_keys = [
                "system.cpu.load[percpu,avg1]",
                "vm.memory.utilization",
                "net.if.in[eth0]",
                "net.if.out[eth0]",
            ]

        history = await self.get_item_history(host_id, item_keys, period_hours)

        # Transform to chart-friendly format
        series = []
        for item_data in history:
            item = item_data["item"]
            points = []
            for h in item_data["history"]:
                points.append(
                    {
                        "timestamp": int(h["clock"]) * 1000,  # JS timestamp
                        "value": float(h["value"]),
                    },
                )

            series.append(
                {
                    "key": item["key_"],
                    "name": item["name"],
                    "data": sorted(points, key=lambda x: x["timestamp"]),
                },
            )

        return {
            "host_id": host_id,
            "period_hours": period_hours,
            "series": series,
            "generated_at": datetime.now(UTC).isoformat(),
        }

    # [2026-05-12] Antigravity
    # CHANGE  : Added smart host_id resolution by host or ip filter if a string/IP is passed.
    # REASON  : Enables callers (like the advanced-bandwidth-analytics API) to supply a nasname directly without needing an extra lookup step, ensuring robust integration.
    async def get_advanced_bandwidth_report(
        self,
        host_id: str,
        period: str = "24h",
    ) -> dict[str, Any]:
        """Get advanced bandwidth report separated by Physical and VLAN interfaces.
        Uses history for <24h, trends for longer periods.
        """
        if not self._auth_token:
            await self.authenticate()

        original_host_id = host_id
        if not host_id.isdigit():
            h_res = await self._call(
                "host.get",
                {"filter": {"host": host_id}, "output": ["hostid"]},
            )
            if not h_res:
                h_res = await self._call(
                    "host.get",
                    {"filter": {"ip": host_id}, "output": ["hostid"]},
                )
            if h_res:
                host_id = h_res[0]["hostid"]
            else:
                return {
                    "period": period,
                    "host_id": original_host_id,
                    "physical": [],
                    "vlan": [],
                }

        hours = 24
        use_trends = False
        if period == "1h":
            hours = 1
        elif period == "24h":
            hours = 24
        elif period == "7d":
            hours = 7 * 24
            use_trends = True
        elif period == "30d":
            hours = 30 * 24
            use_trends = True
        elif period == "365d":
            hours = 365 * 24
            use_trends = True

        time_from = int((datetime.now(UTC).timestamp()) - (hours * 3600))

        items = await self._call(
            "item.get",
            {
                "hostids": [host_id],
                "search": {"key_": "net.if*"},
                "searchWildcardsEnabled": True,
                "output": ["itemid", "name", "key_", "value_type"],
            },
        )

        if not items:
            return {"physical": [], "vlan": []}

        physical_item_ids = []
        vlan_item_ids = []
        item_map = {}

        for item in items:
            name_lower = item["name"].lower()
            key_lower = item["key_"].lower()
            if "net.if.in" not in key_lower and "net.if.out" not in key_lower:
                continue

            item_map[item["itemid"]] = item
            if "vlan" in name_lower or "bridge" in name_lower or "tunnel" in name_lower:
                vlan_item_ids.append(item["itemid"])
            else:
                physical_item_ids.append(item["itemid"])

        # CHANGE: Refactored fetch_and_group to group item requests by their integer value_type.
        # REASON: Zabbix API requires the 'history' parameter corresponding to item value_type to resolve storage tables without throwing Invalid params errors.
        async def fetch_and_group(item_ids: list[str]) -> list[dict[str, Any]]:
            if not item_ids:
                return []

            # Group items by value_type
            type_groups: dict[int, list[str]] = {}
            for iid in item_ids:
                vtype = int(item_map[iid].get("value_type", 3))
                type_groups.setdefault(vtype, []).append(iid)

            series_map: dict[str, Any] = {}

            for vtype, ids_subset in type_groups.items():
                if use_trends:
                    # trend.get does not strictly mandate the 'history' param but accepts it or derives from cache.
                    # However, passing it or querying subset ensures stability.
                    data = await self._call(
                        "trend.get",
                        {
                            "itemids": ids_subset,
                            "time_from": time_from,
                            "output": ["itemid", "clock", "num", "value_avg"],
                        },
                    )
                else:
                    data = await self._call(
                        "history.get",
                        {
                            "history": vtype,
                            "itemids": ids_subset,
                            "time_from": time_from,
                            "output": ["itemid", "clock", "value"],
                            "sortfield": "clock",
                            "sortorder": "ASC",
                        },
                    )

                for d in data or []:
                    iid = d["itemid"]
                    item = item_map[iid]
                    # Normalize interface name cleanly for charting
                    ifname = (
                        item["name"].replace("Interface ", "").split(":")[0].strip()
                    )
                    ifname = ifname.replace("()", "").strip()
                    direction = "in" if "net.if.in" in item["key_"].lower() else "out"

                    if ifname not in series_map:
                        series_map[ifname] = {"name": ifname, "in": [], "out": []}

                    val = float(d.get("value_avg", d.get("value", 0)))
                    series_map[ifname][direction].append(
                        {
                            "timestamp": int(d["clock"]) * 1000,
                            "value": val,
                        },
                    )

            return list(series_map.values())

        return {
            "period": period,
            "host_id": host_id,
            "physical": await fetch_and_group(physical_item_ids),
            "vlan": await fetch_and_group(vlan_item_ids),
        }

    # ==========================================================================
    # HOST GROUPS
    # ==========================================================================

    async def get_host_groups(self) -> list[dict[str, Any]]:
        """Get all host groups."""
        if not self._auth_token:
            await self.authenticate()

        result = await self._call(
            "hostgroup.get",
            {
                "output": ["groupid", "name"],
                "sortfield": "name",
            },
        )
        return result or []

    async def get_host_group_by_name(self, name: str) -> dict[str, Any] | None:
        """Get host group by exact name."""
        if not self._auth_token:
            await self.authenticate()

        result = await self._call(
            "hostgroup.get",
            {"filter": {"name": [name]}, "output": ["groupid", "name"]},
        )
        return result[0] if result else None

    async def create_host_group(self, name: str) -> str | None:
        """Create a new host group."""
        if not self._auth_token:
            await self.authenticate()

        try:
            result = await self._call("hostgroup.create", {"name": name})
            return result["groupids"][0]
        except ZabbixAPIError as e:
            logger.warning("zabbix.group.create_failed", name=name, error=e.message)
            return None

    # ==========================================================================
    # TEMPLATES
    # ==========================================================================

    async def get_templates(self) -> list[dict[str, Any]]:
        """Get available templates."""
        if not self._auth_token:
            await self.authenticate()

        result = await self._call(
            "template.get",
            {
                "output": ["templateid", "name", "description"],
                "sortfield": "name",
            },
        )
        return result or []

    async def get_template_by_name(self, name: str) -> str | None:
        """Get template ID by exact name."""
        if not self._auth_token:
            await self.authenticate()

        result = await self._call(
            "template.get",
            {"filter": {"name": [name]}, "output": ["templateid"]},
        )
        return result[0]["templateid"] if result else None

    # ==========================================================================
    # TRIGGERS
    # ==========================================================================

    async def get_triggers(
        self,
        host_ids: list[str] | None = None,
        only_active: bool = True,
        limit: int = 100,
    ) -> list[dict[str, Any]]:
        """Get triggers with optional host filter."""
        if not self._auth_token:
            await self.authenticate()

        params: dict[str, Any] = {
            "output": ["triggerid", "description", "priority", "value", "lastchange"],
            "selectHosts": ["hostid", "host", "name"],
            "sortfield": ["priority", "lastchange"],
            "sortorder": "DESC",
            "limit": limit,
        }

        if host_ids:
            params["hostids"] = host_ids

        if only_active:
            params["filter"] = {"value": 1}  # value=1 means problem state

        result = await self._call("trigger.get", params)
        return result or []

    # ==========================================================================
    # HOST MANAGEMENT
    # ==========================================================================

    async def create_host(
        self,
        host: str,
        name: str,
        ip_address: str,
        group_ids: list[str],
        template_ids: list[str] | None = None,
        snmp_community: str | None = None,
        snmp_version: int = 2,
        snmp_security_name: str | None = None,
        snmp_auth_protocol: int | None = None,
        snmp_auth_password: str | None = None,
        snmp_priv_protocol: int | None = None,
        snmp_priv_password: str | None = None,
    ) -> dict[str, Any] | None:
        """Create a new host in Zabbix.

        [SYNC] Used by auto-sync to create hosts from NAS devices.
        [2026-05-16] Antigravity
        CHANGE  : Extended to support SNMPv3 USM (SecurityName, Auth/Priv).
        REASON  : Hardening NAS telemetry for GKT-series units requiring encrypted polling.
        """
        if not self._auth_token:
            await self.authenticate()

        # Build interface (SNMP or Agent)
        interface_type = 2 if (snmp_community or snmp_version == 3) else 1
        interface = {
            "type": interface_type,
            "main": 1,
            "useip": 1,
            "ip": ip_address,
            "dns": "",
            "port": "161" if interface_type == 2 else "10050",
        }

        if interface_type == 2:
            if snmp_version == 3:
                # [SECURITY] SNMPv3 Details (Security Level: authPriv preferred)
                details = {
                    "version": 3,
                    "securityname": snmp_security_name or "public",
                    "securitylevel": 2,  # 0=noAuthNoPriv, 1=authNoPriv, 2=authPriv
                }
                if snmp_auth_password:
                    details.update(
                        {
                            "authprotocol": snmp_auth_protocol
                            if snmp_auth_protocol is not None
                            else 1,  # 0=MD5, 1=SHA1 (Default), 2=SHA224, etc.
                            "authpassphrase": snmp_auth_password,
                        },
                    )
                if snmp_priv_password:
                    details.update(
                        {
                            "privprotocol": snmp_priv_protocol
                            if snmp_priv_protocol is not None
                            else 1,  # 0=DES, 1=AES128 (Default)
                            "privpassphrase": snmp_priv_password,
                        },
                    )
                interface["details"] = details
            else:
                interface["details"] = {
                    "version": 2,
                    "community": snmp_community or "public",
                }

        params = {
            "host": host,
            "name": name,
            "interfaces": [interface],
            "groups": [{"groupid": gid} for gid in group_ids],
        }

        if template_ids:
            params["templates"] = [{"templateid": tid} for tid in template_ids]

        try:
            result = await self._call("host.create", params)
            logger.info("zabbix.host.created", host=host, version=snmp_version)
            return result
        except ZabbixAPIError as e:
            logger.warning("zabbix.host.create_failed", host=host, error=e.message)
            return None

    async def update_host(
        self,
        host_id: str,
        name: str | None = None,
        template_ids: list[str] | None = None,
    ) -> bool:
        """Update an existing host."""
        if not self._auth_token:
            await self.authenticate()

        params: dict[str, Any] = {"hostid": host_id}

        if name:
            params["name"] = name

        if template_ids is not None:
            params["templates"] = [{"templateid": tid} for tid in template_ids]

        try:
            await self._call("host.update", params)
            logger.info("zabbix.host.updated", host_id=host_id)
            return True
        except ZabbixAPIError as e:
            logger.warning(
                "zabbix.host.update_failed",
                host_id=host_id,
                error=e.message,
            )
            return False

    async def delete_host(self, host_id: str) -> bool:
        """Delete a host from Zabbix.

        [SYNC] Used when NAS device is removed.
        """
        if not self._auth_token:
            await self.authenticate()

        try:
            await self._call("host.delete", [host_id])
            logger.info("zabbix.host.deleted", host_id=host_id)
            return True
        except ZabbixAPIError as e:
            logger.warning(
                "zabbix.host.delete_failed",
                host_id=host_id,
                error=e.message,
            )
            return False

    # ==========================================================================
    # SLA & PERFORMANCE METRICS
    # ==========================================================================

    async def get_sla_report(
        self,
        period_hours: int = 24,
        host_group_id: str | None = None,
    ) -> dict[str, Any]:
        """Get SLA/availability report for hosts.

        Calculates average availability across all monitored hosts.
        Uses Zabbix host.get with availability info or service.get for SLA.
        """
        if not self._auth_token:
            await self.authenticate()

        try:
            # Get hosts with availability status
            params: dict[str, Any] = {
                "output": ["hostid", "host", "name", "available"],
                "selectInterfaces": ["available"],
                "filter": {"status": 0},  # Only enabled hosts
            }

            if host_group_id:
                params["groupids"] = [host_group_id]

            hosts = await self._call("host.get", params)

            if not hosts:
                return {"availability": 99.99, "hosts_total": 0, "hosts_available": 0}

            # Calculate availability
            # available: 0 = unknown, 1 = available, 2 = unavailable
            available_count = sum(
                1 for h in hosts if h.get("available") == "1" or h.get("available") == 1
            )
            total_count = len(hosts)

            availability = (
                (available_count / total_count * 100) if total_count > 0 else 99.99
            )

            return {
                "availability": round(availability, 2),
                "hosts_total": total_count,
                "hosts_available": available_count,
                "hosts_unavailable": total_count - available_count,
                "period_hours": period_hours,
            }

        except Exception as e:
            logger.warning("zabbix.sla_report.failed", error=str(e))
            return {"availability": 99.99, "error": str(e)}

    async def get_avg_latency(
        self,
        period_hours: int = 24,
        item_key: str = "icmppingsec",
        host_group_id: str | None = None,
    ) -> float | None:
        """Get average latency from ICMP ping items across hosts.

        Args:
            period_hours: Time period to analyze
            item_key: Zabbix item key for latency (default: icmppingsec)
            host_group_id: Optional filter by host group

        Returns:
            Average latency in seconds, or None if unavailable

        """
        if not self._auth_token:
            await self.authenticate()

        try:
            # Get all items matching the key pattern
            params: dict[str, Any] = {
                "output": ["itemid", "hostid", "lastvalue", "value_type"],
                "search": {"key_": item_key},
                "searchWildcardsEnabled": True,
                "filter": {"status": 0},  # Only enabled items
            }

            if host_group_id:
                params["groupids"] = [host_group_id]

            items = await self._call("item.get", params)

            if not items:
                return None

            # Calculate average from last values
            latency_values = []
            for item in items:
                try:
                    value = float(item.get("lastvalue", 0))
                    if value > 0:  # Filter out zero/error values
                        latency_values.append(value)
                except ValueError, TypeError:
                    continue

            if not latency_values:
                return None

            return sum(latency_values) / len(latency_values)

        except Exception as e:
            logger.warning("zabbix.avg_latency.failed", error=str(e))
            return None

    async def update_host_status(
        self,
        host_id: str,
        status: int,
    ) -> bool:
        """Enable or disable a host.

        Args:
            host_id: Zabbix host ID
            status: 0 = enabled, 1 = disabled

        """
        if not self._auth_token:
            await self.authenticate()

        try:
            await self._call(
                "host.update",
                {
                    "hostid": host_id,
                    "status": status,
                },
            )
            logger.info("zabbix.host.status_updated", host_id=host_id, status=status)
            return True
        except Exception as e:
            logger.warning("zabbix.host.status_update_failed", error=str(e))
            return False

    # ==========================================================================
    # DASHBOARD DATA
    # ==========================================================================

    async def get_dashboard_summary(self) -> dict[str, Any]:
        """Get summary data for CNIAP dashboard."""
        if not self._auth_token:
            await self.authenticate()

        # Get host counts
        hosts = await self.get_hosts(limit=1000)
        online = sum(1 for h in hosts if h.get("available") == "1")
        offline = len(hosts) - online

        # Get problem counts by severity
        problems = await self.get_problems(severity_min=0, limit=500)
        severity_counts = {0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0}
        for p in problems:
            sev = int(p.get("severity", 0))
            severity_counts[sev] = severity_counts.get(sev, 0) + 1

        return {
            "hosts": {
                "total": len(hosts),
                "online": online,
                "offline": offline,
                "availability": (online / len(hosts) * 100) if hosts else 0,
            },
            "problems": {
                "total": len(problems),
                "by_severity": {
                    "disaster": severity_counts.get(5, 0),
                    "high": severity_counts.get(4, 0),
                    "average": severity_counts.get(3, 0),
                    "warning": severity_counts.get(2, 0),
                    "info": severity_counts.get(1, 0),
                    "not_classified": severity_counts.get(0, 0),
                },
            },
            "last_updated": datetime.now(UTC).isoformat(),
        }


# Singleton instance
zabbix_client = ZabbixClient()


class ZabbixIntegrationService:
    """Service Layer untuk Integrasi Zabbix (Via Go Engine + Direct API).

    [OWASP A04] Uses proxy pattern - never exposes Zabbix directly.
    """

    def __init__(self) -> None:
        self.queue_name = "go.zabbix.sync"
        self.client = zabbix_client

    async def get_hosts(
        self,
        group_ids: list[str] | None = None,
        limit: int = 100,
    ) -> list[dict[str, Any]]:
        """Get monitored hosts for dashboard."""
        return await self.client.get_hosts(group_ids, limit)

    async def get_problems(
        self,
        severity_min: int = 2,
        limit: int = 100,
    ) -> list[dict[str, Any]]:
        """Get active problems for dashboard."""
        return await self.client.get_problems(severity_min, limit)

    async def acknowledge_problem(
        self,
        event_id: str,
        message: str,
        acknowledged_by: str,
    ) -> bool:
        """[AUDIT] Acknowledge problem with user tracking."""
        logger.info(
            "zabbix.acknowledge",
            event_id=event_id,
            by=acknowledged_by,
        )

        return await self.client.acknowledge_problem(
            event_ids=[event_id],
            message=f"Acknowledged by {acknowledged_by}: {message}",
        )

    async def get_dashboard_data(self) -> dict[str, Any]:
        """Get unified dashboard data."""
        return await self.client.get_dashboard_summary()

    async def register_core_infrastructure(self) -> dict[str, Any]:
        """[AUTOMATION] Register core CNIAP infrastructure in Zabbix.
        Registers: API, Database, Redis, RabbitMQ.
        """
        logger.info("zabbix.infra.register_start")

        infra_config = [
            {
                "host": "cniap-backend",
                "name": "CNIAP Backend API",
                "dns": "backend",
                "groups": ["Applications", "Linux servers"],
                "templates": ["Linux by Zabbix agent"],
                "agent": True,
            },
            {
                "host": "cniap-database",
                "name": "CNIAP Database (TimescaleDB)",
                "dns": "db",
                "groups": ["Databases"],
                "templates": ["PostgreSQL by Zabbix agent 2"],
                "agent": True,
            },
            {
                "host": "cniap-redis",
                "name": "CNIAP Redis Cache",
                "dns": "redis",
                "groups": ["Applications"],
                "templates": ["Redis by Zabbix agent 2"],
                "agent": True,
            },
            {
                "host": "cniap-rabbitmq",
                "name": "CNIAP RabbitMQ Message Broker",
                "dns": "rabbitmq",
                "groups": ["Applications"],
                "templates": ["RabbitMQ by HTTP"],
                "agent": False,
                "http_port": 15672,
            },
        ]

        results = {"total": len(infra_config), "created": 0, "existing": 0, "errors": 0}

        for item in infra_config:
            try:
                # 1. Ensure groups exist
                group_ids = []
                for group_name in item["groups"]:
                    group = await self.client.get_host_group_by_name(group_name)
                    if group:
                        group_ids.append(group["groupid"])
                    else:
                        gid = await self.client.create_host_group(group_name)
                        if gid:
                            group_ids.append(gid)

                # 2. Get template IDs
                template_ids = []
                for t_name in item["templates"]:
                    tid = await self.client.get_template_by_name(t_name)
                    if tid:
                        template_ids.append(tid)

                # 3. Check if host already exists (by technical name)
                existing = await self.client._call(
                    "host.get",
                    {"filter": {"host": [item["host"]]}, "output": ["hostid"]},
                )

                if existing:
                    results["existing"] += 1
                    logger.info("zabbix.infra.host_exists", host=item["host"])
                    continue

                # 4. Create Host
                interface = {
                    "type": 1,  # Agent
                    "main": 1,
                    "useip": 0,  # Use DNS
                    "ip": "",
                    "dns": item["dns"],
                    "port": "10050"
                    if item["agent"]
                    else str(item.get("http_port", 80)),
                }

                host_params = {
                    "host": item["host"],
                    "name": item["name"],
                    "interfaces": [interface],
                    "groups": [{"groupid": gid} for gid in group_ids],
                    "templates": [{"templateid": tid} for tid in template_ids],
                }

                await self.client._call("host.create", host_params)
                results["created"] += 1
                logger.info("zabbix.infra.host_created", host=item["host"])

            except Exception as e:
                results["errors"] += 1
                logger.exception(
                    "zabbix.infra.registration_failed",
                    host=item["host"],
                    error=str(e),
                )

        return results

    async def register_nas_infrastructure(self) -> dict[str, Any]:
        """[AUTOMATION] Register all NAS devices from RADIUS inventory into Zabbix.
        Uses SNMP if community is provided, otherwise ICMP.
        """
        from sqlalchemy import select

        from app.core.db import get_async_session
        from app.domains.radius.models.radius_models import Nas

        logger.info("zabbix.nas.register_start")

        # 1. Ensure "RADIUS Infrastructure" group exists
        group_name = "RADIUS Infrastructure"
        group = await self.client.get_host_group_by_name(group_name)
        if group:
            group_id = group["groupid"]
        else:
            group_id = await self.client.create_host_group(group_name)
            if not group_id:
                return {"status": "error", "reason": "Failed to create host group"}

        # 2. Get Template IDs
        snmp_template_id = await self.client.get_template_by_name(
            "Network Generic Device by SNMP",
        )
        icmp_template_id = await self.client.get_template_by_name("ICMP Ping")

        results = {"total": 0, "created": 0, "existing": 0, "errors": 0}

        async with get_async_session() as session:
            nas_list = (
                (await session.execute(select(Nas).where(Nas.is_deleted.is_(False))))
                .scalars()
                .all()
            )
            results["total"] = len(nas_list)

            for nas in nas_list:
                try:
                    # Check if already linked
                    if nas.zabbix_host_id:
                        results["existing"] += 1
                        continue

                    # Create new host
                    template_ids = []
                    is_snmp = bool(nas.community or nas.snmp_version == "v3")

                    if is_snmp and snmp_template_id:
                        template_ids.append(snmp_template_id)
                    elif icmp_template_id:
                        template_ids.append(icmp_template_id)

                    host_name = nas.shortname or f"NAS-{nas.nasname}"

                    # [SECURITY] Decrypt credentials before sending to Zabbix RPC
                    from app.security.encryption import field_encryption

                    raw_community = (
                        field_encryption.decrypt(nas.community)
                        if nas.community
                        else None
                    )
                    raw_auth_pass = (
                        field_encryption.decrypt(nas.snmp_auth_password)
                        if nas.snmp_auth_password
                        else None
                    )
                    raw_priv_pass = (
                        field_encryption.decrypt(nas.snmp_priv_password)
                        if nas.snmp_priv_password
                        else None
                    )

                    logger.info(
                        "zabbix.nas.creating_host",
                        host=nas.nasname,
                        name=host_name,
                        v3=(nas.snmp_version == "v3"),
                    )
                    # Map protocol names to integers for Zabbix API.
                    auth_proto_int = _zabbix_snmp_auth_protocol(
                        getattr(nas, "snmp_auth_protocol", None),
                    )
                    priv_proto_int = _zabbix_snmp_priv_protocol(
                        getattr(nas, "snmp_priv_protocol", None),
                    )

                    created = await self.client.create_host(
                        host=nas.nasname,
                        name=host_name,
                        ip_address=nas.nasname,
                        group_ids=[group_id],
                        template_ids=template_ids,
                        snmp_community=raw_community,
                        snmp_version=3 if nas.snmp_version == "v3" else 2,
                        snmp_security_name=nas.snmp_security_name or "public",
                        snmp_auth_protocol=auth_proto_int,
                        snmp_auth_password=raw_auth_pass,
                        snmp_priv_protocol=priv_proto_int,
                        snmp_priv_password=raw_priv_pass,
                    )

                    if created:
                        nas.zabbix_host_id = created["hostids"][0]
                        session.add(nas)
                        results["created"] += 1
                        logger.info(
                            "zabbix.nas.host_created",
                            nas_id=nas.id,
                            host_id=nas.zabbix_host_id,
                        )
                    else:
                        results["errors"] += 1
                        logger.warning(
                            "zabbix.nas.create_failed_no_result",
                            nas_id=nas.id,
                        )

                except Exception as e:
                    results["errors"] += 1
                    logger.exception(
                        "zabbix.nas.registration_error",
                        nas_id=nas.id,
                        error=str(e),
                    )

            await session.commit()

        return results

    async def sync_host(self, nas_id: int, nas_data: dict[str, Any]) -> None:
        """[SYNC] Send host sync to Go Engine via RabbitMQ."""
        import json
        from uuid import uuid4

        from aio_pika import ExchangeType, Message, connect_robust

        from app.core.config import settings

        logger.info("Syncing host to Go Engine", nas_id=nas_id)

        try:
            # Connect to RabbitMQ
            from app.core.rabbitmq import get_rabbitmq_ssl_context

            ssl_context = get_rabbitmq_ssl_context()
            connection = await connect_robust(
                settings.rabbitmq_url,
                ssl_context=ssl_context,
            )
            async with connection:
                channel = await connection.channel()

                # Ensure queue exists
                queue_name = "go.zabbix.sync"
                await channel.declare_queue(queue_name, durable=True)

                # Construct Payload
                payload = {"action": "sync_hosts", "hosts": [nas_data]}

                # Construct Envelope (Required by Go Engine Consumer)
                envelope = {
                    "message_id": str(uuid4()),
                    "source": "backend.zabbix_service",
                    "destination": "go_engine",
                    "message_type": "host_sync_event",
                    "timestamp": datetime.now(UTC).isoformat(),
                    "payload": payload,
                }

                message = Message(
                    body=json.dumps(envelope).encode(),
                    content_type="application/json",
                    delivery_mode=2,  # Persistent
                )

                exchange = await channel.declare_exchange(
                    "cniap.direct",
                    type=ExchangeType.DIRECT,
                    durable=True,
                )
                await exchange.publish(
                    message,
                    routing_key=queue_name,
                )
                logger.info("Successfully synced host to Go Engine", nas_id=nas_id)

        except Exception as e:
            logger.exception(
                "Failed to sync host to Go Engine",
                nas_id=nas_id,
                error=str(e),
            )
            # Non-blocking, just log error

    # ==========================================================================
    # BIDIRECTIONAL SYNC: ZABBIX → NAS
    # ==========================================================================

    async def import_hosts_to_nas(
        self,
        group_ids: list[str] | None = None,
        dry_run: bool = False,
    ) -> dict[str, Any]:
        """[SYNC] Import hosts from Zabbix to NAS database.

        Enables bidirectional sync by discovering hosts in Zabbix
        and creating corresponding NAS entries if they don't exist.

        Args:
            group_ids: Optional list of Zabbix host group IDs to import from
            dry_run: If True, only return what would be imported

        Returns:
            Dict with import statistics and results

        """
        if not settings.ZABBIX_URL:
            return {"status": "skipped", "reason": "ZABBIX_URL not configured"}

        # Get hosts from Zabbix
        hosts = await self.client.get_hosts_extended(group_ids=group_ids, limit=500)

        results = {
            "total_zabbix_hosts": len(hosts),
            "imported": [],
            "skipped": [],
            "errors": [],
            "dry_run": dry_run,
        }

        # Import each host (lazy import to avoid circular deps)
        from sqlalchemy import select

        from app.db.session import async_session_factory
        from app.domains.radius.models.radius_models import Nas

        async with async_session_factory() as db:
            for host in hosts:
                host_name = host.get("host", "")
                host_display = host.get("name", host_name)

                # Get IP from interfaces
                interfaces = host.get("interfaces", [])
                ip_address = None
                for iface in interfaces:
                    if iface.get("main") == "1" and iface.get("ip"):
                        ip_address = iface.get("ip")
                        break

                if not ip_address:
                    results["skipped"].append(
                        {
                            "host": host_name,
                            "reason": "No IP address found",
                        },
                    )
                    continue

                # Check if NAS already exists
                existing = await db.execute(
                    select(Nas).where(Nas.nasname == ip_address),
                )
                existing_nas = existing.scalar_one_or_none()

                if existing_nas:
                    results["skipped"].append(
                        {
                            "host": host_name,
                            "ip": ip_address,
                            "reason": "Already exists in NAS",
                            "nas_id": existing_nas.id,
                        },
                    )
                    continue

                if dry_run:
                    results["imported"].append(
                        {
                            "host": host_name,
                            "name": host_display,
                            "ip": ip_address,
                            "zabbix_host_id": host.get("hostid"),
                            "action": "would_import",
                        },
                    )
                    continue

                # Create NAS entry
                try:
                    new_nas = Nas(
                        nasname=ip_address,
                        shortname=host_name[:32],  # Max 32 chars
                        type="other",
                        secret="imported_from_zabbix",  # nosec B106
                        is_monitored=True,
                        description=f"Imported from Zabbix: {host_display}",
                        zabbix_host_id=host.get("hostid"),
                    )
                    db.add(new_nas)
                    await db.commit()
                    await db.refresh(new_nas)

                    results["imported"].append(
                        {
                            "host": host_name,
                            "name": host_display,
                            "ip": ip_address,
                            "nas_id": new_nas.id,
                            "zabbix_host_id": host.get("hostid"),
                        },
                    )

                    logger.info(
                        "zabbix.import.created_nas",
                        ip=ip_address,
                        nas_id=new_nas.id,
                        zabbix_host_id=host.get("hostid"),
                    )

                except Exception as e:
                    await db.rollback()
                    results["errors"].append(
                        {
                            "host": host_name,
                            "ip": ip_address,
                            "error": str(e),
                        },
                    )
                    logger.warning(
                        "zabbix.import.failed",
                        host=host_name,
                        error=str(e),
                    )

        results["summary"] = {
            "imported_count": len(results["imported"]),
            "skipped_count": len(results["skipped"]),
            "error_count": len(results["errors"]),
        }

        return results

    async def sync_status_from_zabbix(
        self,
        nas_ids: list[int] | None = None,
    ) -> dict[str, Any]:
        """[SYNC] Update NAS status from Zabbix host availability.

        Fetches current host status from Zabbix and updates
        corresponding NAS entries in the database.
        """
        if not settings.ZABBIX_URL:
            return {"status": "skipped", "reason": "ZABBIX_URL not configured"}

        from sqlalchemy import select

        from app.db.session import async_session_factory
        from app.domains.radius.models.radius_models import Nas

        results = {"updated": [], "not_found": [], "errors": []}

        async with async_session_factory() as db:
            # Get NAS entries with Zabbix host IDs
            query = select(Nas).where(Nas.zabbix_host_id.isnot(None))
            if nas_ids:
                query = query.where(Nas.id.in_(nas_ids))

            result = await db.execute(query)
            nas_list = result.scalars().all()

            for nas in nas_list:
                try:
                    # Get Zabbix host status
                    hosts = await self.client._call(
                        "host.get",
                        {
                            "hostids": [nas.zabbix_host_id],
                            "output": ["hostid", "available", "error"],
                        },
                    )

                    if not hosts:
                        results["not_found"].append(
                            {
                                "nas_id": nas.id,
                                "zabbix_host_id": nas.zabbix_host_id,
                            },
                        )
                        continue

                    host = hosts[0]
                    available = host.get("available", "0")

                    # Update NAS monitoring status based on Zabbix availability
                    # available: 0=unknown, 1=available, 2=unavailable
                    nas.is_monitored = available == "1"

                    results["updated"].append(
                        {
                            "nas_id": nas.id,
                            "nasname": nas.nasname,
                            "zabbix_available": available,
                            "zabbix_error": host.get("error", ""),
                        },
                    )

                except Exception as e:
                    results["errors"].append(
                        {
                            "nas_id": nas.id,
                            "error": str(e),
                        },
                    )

            await db.commit()

        return results

    # ==========================================================================
    # ZABBIX 7.4 FEATURES: VISUALIZATION & BROWSER
    # ==========================================================================

    async def get_honeycomb_data(
        self,
        group_ids: list[str] | None = None,
        item_key: str = "system.cpu.load[percpu,avg1]",
    ) -> dict[str, Any]:
        """[VISUALIZATION] Get data formatted for Zabbix 7-style Honeycomb view.
        Aggregates metrics by host and tags.
        """
        # 1. Get Hosts
        hosts = await self.client.get_hosts_extended(group_ids=group_ids, limit=200)
        host_map = {h["hostid"]: h for h in hosts}
        host_ids = list(host_map.keys())

        if not host_ids:
            return {"items": []}

        # 2. Get Items (Metrics)
        # In Zabbix 7, we can use item.get with 'selectTags'
        items = await self.client._call(
            "item.get",
            {
                "hostids": host_ids,
                "search": {"key_": item_key},
                "output": [
                    "itemid",
                    "hostid",
                    "lastvalue",
                    "prevvalue",
                    "lastclock",
                    "units",
                ],
                "selectTags": "extend",
                "sortfield": "itemid",
            },
        )

        result = []
        for item in items or []:
            host = host_map.get(item["hostid"])
            if not host:
                continue

            # Calculate trend/color based on threshold (simple logic for now)
            val = float(item["lastvalue"])
            status = "ok"
            if val > 80:
                status = "critical"
            elif val > 50:
                status = "warning"

            result.append(
                {
                    "host": host["name"],
                    "value": val,
                    "units": item.get("units", ""),
                    "status": status,
                    "tags": {t["tag"]: t["value"] for t in item.get("tags", [])},
                    "last_updated": item["lastclock"],
                },
            )

        return {
            "metric": item_key,
            "items": result,
            "total_hosts": len(hosts),
        }

    async def create_browser_check(
        self,
        name: str,
        url: str,
        script: str | None = None,
        host_id: str | None = None,
    ) -> bool:
        """[SYNTHETIC] Create a Zabbix Browser Item (Zabbix 7.4+).
        Uses simple 'web.page.get' or specialized browser script items depending on complexity.
        """
        if not host_id:
            # Use specific "Synthetic Monitors" host or create one
            # For now, require host_id
            return False

        # Zabbix 7.4 Browser Item Type is '19' (Browser)
        # But commonly we use '3' (Simple Check) or '10' (External) if using wrapper.
        # Native Browser item requires Zabbix Web Service.
        # ItemType 19 = Browser item.

        params = {
            "hostid": host_id,
            "name": name,
            "key_": f"browser.get[{url}]",
            "type": 19,  # Browser Item
            "value_type": 4,  # Text
            "delay": "1m",
            "params": script
            or f"""
                browser = new Browser();
                browser.navigate("{url}");
                return browser.getTitle();
            """,
        }

        try:
            await self.client._call("item.create", params)
            logger.info("zabbix.synthetic.created", name=name, url=url)
            return True
        except ZabbixAPIError as e:
            logger.exception("zabbix.synthetic.error", error=e.message)
            return False

    async def ensure_host_registered(self, nas: Any) -> bool:
        """Ensure NAS is registered as a Host in Zabbix.
        Creates or Updates based on IP.
        """
        if not settings.ZABBIX_URL:
            logger.info("zabbix.sync.skipped", reason="no_url")
            return False

        try:
            # Check if host exists
            existing = await self.client.get_host_by_ip(nas.nasname)

            groups = await self.client.get_host_groups()
            if groups:
                group_id = groups[0]["groupid"]
            else:
                group_id = "2"  # Fallback

            if existing:
                await self.client.update_host(
                    host_id=existing["hostid"],
                    name=getattr(nas, "shortname", None) or nas.nasname,
                )
                return True

            # [SECURITY] Decrypt credentials before sending to Zabbix
            from app.security.encryption import field_encryption

            raw_community = (
                field_encryption.decrypt(nas.community)
                if getattr(nas, "community", None)
                else None
            )
            raw_auth_pass = (
                field_encryption.decrypt(nas.snmp_auth_password)
                if getattr(nas, "snmp_auth_password", None)
                else None
            )
            raw_priv_pass = (
                field_encryption.decrypt(nas.snmp_priv_password)
                if getattr(nas, "snmp_priv_password", None)
                else None
            )

            result = await self.client.create_host(
                host=nas.nasname,
                name=getattr(nas, "shortname", None) or nas.nasname,
                ip_address=nas.nasname,
                group_ids=[group_id],
                snmp_community=raw_community,
                snmp_version=3 if getattr(nas, "snmp_version", None) == "v3" else 2,
                snmp_security_name=getattr(nas, "snmp_security_name", None),
                snmp_auth_protocol=_zabbix_snmp_auth_protocol(
                    getattr(nas, "snmp_auth_protocol", None),
                ),
                snmp_auth_password=raw_auth_pass,
                snmp_priv_protocol=_zabbix_snmp_priv_protocol(
                    getattr(nas, "snmp_priv_protocol", None),
                ),
                snmp_priv_password=raw_priv_pass,
            )
            return bool(result)
        except Exception as e:
            logger.warning("zabbix.sync.failed", error=str(e), nas=nas.nasname)
            return False

    async def delete_host_if_exists(self, nas: Any) -> bool:
        """Delete NAS host from Zabbix if it exists.

        [SYNC] Called when NAS device is removed from the system.
        """
        if not settings.ZABBIX_URL:
            logger.info("zabbix.delete.skipped", reason="no_url")
            return False

        try:
            existing = await self.client.get_host_by_ip(nas.nasname)
            if existing:
                result = await self.client.delete_host(existing["hostid"])
                logger.info(
                    "zabbix.host.delete.success",
                    nas=nas.nasname,
                    host_id=existing["hostid"],
                )
                return result
            logger.info(
                "zabbix.delete.skipped",
                reason="host_not_found",
                nas=nas.nasname,
            )
            return True  # Not an error if host doesn't exist
        except Exception as e:
            logger.warning("zabbix.delete.failed", error=str(e), nas=nas.nasname)
            return False

    # [2026-05-12] Antigravity
    # CHANGE  : Delegated get_advanced_bandwidth_report to the underlying ZabbixClient instance.
    # REASON  : Exposes advanced continuous bandwidth timeseries analytics directly to API controllers while preserving the secure Proxy/Integration boundary.
    # IMPACT  : Zabbix API route `/hosts/{host_id}/advanced-bandwidth-analytics`
    async def get_advanced_bandwidth_report(
        self,
        host_id: str,
        period: str = "24h",
    ) -> dict[str, Any]:
        """Delegate retrieval of advanced timeseries bandwidth analytics to ZabbixClient."""
        return await self.client.get_advanced_bandwidth_report(host_id, period)


def import_uuid4() -> Any:
    from uuid import uuid4

    return uuid4()


# Singleton
zabbix_service = ZabbixIntegrationService()
