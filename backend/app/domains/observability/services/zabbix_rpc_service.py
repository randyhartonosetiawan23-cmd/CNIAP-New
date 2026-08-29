"""Zabbix RPC Service - Client for Go Engine Zabbix Master.

[2026-05-09] Antigravity
CHANGE  : Created ZabbixRPCService to replace direct Zabbix API calls.
REASON  : Consolidating all Zabbix integration into Go Engine.
IMPACT  : backend.observability
"""

import json
import uuid
from datetime import UTC, datetime
from typing import Any

from structlog import get_logger

from app.core.cache import cache
from app.core.config import settings
from app.core.rabbitmq import rabbitmq_publisher
from app.domains.radius.services.nas_telemetry_keys import canonical_nas_channel_key

logger = get_logger("service.zabbix_rpc")


class ZabbixRPCService:
    """Service to interact with Zabbix via Go Engine RPC."""

    async def sync_hosts(self, hosts: list[dict[str, Any]]) -> bool:
        """Push host metadata to Zabbix via Go Engine.

        Args:
            hosts: List of host specifications (ip, name, community, etc.)
        """
        # [2026-07-11] Resolve template names to IDs before sending to Go.
        # Go Engine host.create requires template IDs, not names.
        from app.domains.observability.services.zabbix_service import zabbix_service

        for host in hosts:
            if host.get("templates"):
                resolved_ids = []
                for t_name in host["templates"]:
                    tid = await zabbix_service.client.get_template_by_name(t_name)
                    if tid:
                        resolved_ids.append(tid)
                    else:
                        logger.warning(
                            "zabbix.rpc.template_not_found",
                            name=t_name,
                            host=host.get("host"),
                        )
                host["templates"] = resolved_ids

        request_id = str(uuid.uuid4())
        payload = {
            "request_id": request_id,
            "action": "sync_hosts",
            "hosts": hosts,
        }

        try:
            # [2026-07-11] Wrap in envelope (Go consumer expects {message_id, source, payload, ...})
            envelope = {
                "message_id": str(uuid.uuid4()),
                "source": "backend.zabbix_rpc",
                "destination": "go_engine",
                "message_type": "host_sync_event",
                "timestamp": datetime.now(UTC).isoformat(),
                "payload": payload,
            }
            await rabbitmq_publisher.publish(
                envelope,
                routing_key="go.zabbix.sync",
                exchange_name="cniap.direct",
            )
            logger.info(
                "zabbix.rpc.sync_triggered",
                count=len(hosts),
                request_id=request_id,
            )
            return True
        except Exception as e:
            logger.exception("zabbix.rpc.sync_failed", error=str(e))
            return False

    async def trigger_poll(self, ip: str | None = None) -> bool:
        """Trigger an immediate poll for one or all NAS devices.

        Args:
            ip: Specific NAS IP to poll, or None for all.
        """
        request_id = str(uuid.uuid4())
        payload = {
            "request_id": request_id,
            "action": "poll_now",
            "hosts": [{"ip": ip}] if ip else [],
        }

        try:
            await rabbitmq_publisher.publish(
                payload,
                routing_key="go.zabbix.sync",
            )
            logger.info("zabbix.rpc.poll_triggered", ip=ip, request_id=request_id)
            return True
        except Exception as e:
            logger.exception("zabbix.rpc.poll_failed", ip=ip, error=str(e))
            return False

    async def get_hosts(self) -> list[dict[str, Any]]:
        """Proxy call to Go Engine to get Zabbix hosts."""
        # [TODO] Implement RabbitMQ RPC (Request/Response)
        # For now, we might rely on Go Engine periodic sync to Redis
        # or implement a simple wait loop for the response.
        logger.warning("zabbix.rpc.get_hosts.not_implemented_rpc_wait")
        return []

    async def get_nas_telemetry(self, nas_id: str | int) -> dict[str, Any] | None:
        """Read canonical NAS telemetry from Redis DB0.

        The Rust data plane owns the live SNMP, ICMP, flow, radius, and interface
        channels, so this helper now composes the canonical overlay instead of
        reading the deprecated telemetry:nas:*:state key.
        """
        # [DATE: 2026-08-27] [randyhartonosetiawan23@mhs.politala.ac.id]
        # CHANGE  : Use the shared literal-ID NAS channel key builder.
        # REASON  : Zabbix observer reads must see the same Rust-owned DB0
        #           channels as the primary backend overlay.
        # IMPACT  : Observer telemetry reads and NAS interface visibility.
        # REF     : NAS-INTERFACE-REDIS-KEY-CANONICAL-2026-08-27
        try:
            snmp = await cache.get(
                canonical_nas_channel_key(nas_id, "snmp"),
                db_index=settings.REDIS_DB,
            )
            icmp = await cache.get(
                canonical_nas_channel_key(nas_id, "icmp"),
                db_index=settings.REDIS_DB,
            )
            flow = await cache.hgetall(
                canonical_nas_channel_key(nas_id, "flow"),
                db_index=settings.REDIS_DB,
            )
            radius = await cache.hgetall(
                canonical_nas_channel_key(nas_id, "radius"),
                db_index=settings.REDIS_DB,
            )
            interface_map = await cache.hgetall(
                canonical_nas_channel_key(nas_id, "interfaces"),
                db_index=settings.REDIS_DB,
            )

            if not any((snmp, icmp, flow, radius, interface_map)):
                return None

            interfaces: list[dict[str, Any]] = []
            for raw_value in interface_map.values():
                try:
                    parsed = json.loads(raw_value)
                except json.JSONDecodeError:
                    continue
                if isinstance(parsed, dict):
                    interfaces.append(parsed)
            interfaces.sort(key=lambda item: int(item.get("index", 0) or 0))

            return {
                "source": "canonical",
                "snmp": snmp,
                "icmp": icmp,
                "flow": flow or None,
                "radius": radius or None,
                "interfaces": interfaces or None,
            }
        except Exception as e:
            logger.exception(
                "zabbix.rpc.redis_read_failed",
                nas_id=nas_id,
                error=str(e),
            )
        return None

    async def delete_host(self, host_id: str) -> bool:
        """Trigger host deletion in Go Engine."""
        request_id = str(uuid.uuid4())
        payload = {
            "request_id": request_id,
            "action": "delete_host",
            "host_id": host_id,
        }
        try:
            await rabbitmq_publisher.publish(payload, routing_key="go.zabbix.sync")
            logger.info("zabbix.rpc.delete_triggered", host_id=host_id)
            return True
        except Exception as e:
            logger.exception("zabbix.rpc.delete_failed", host_id=host_id, error=str(e))
            return False


zabbix_rpc_service = ZabbixRPCService()
