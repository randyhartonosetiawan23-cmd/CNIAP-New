"""Zabbix RPC Service - Client for Go Engine Zabbix Master.

[2026-05-09] Antigravity
CHANGE  : Created ZabbixRPCService to replace direct Zabbix API calls.
REASON  : Consolidating all Zabbix integration into Go Engine.
IMPACT  : backend.observability
"""

import uuid
from typing import Any

from structlog import get_logger

from app.core.cache import cache
from app.core.config import settings
from app.core.rabbitmq import rabbitmq_publisher

logger = get_logger("service.zabbix_rpc")

class ZabbixRPCService:
    """Service to interact with Zabbix via Go Engine RPC."""

    async def sync_hosts(self, hosts: list[dict[str, Any]]) -> bool:
        """Push host metadata to Zabbix via Go Engine.

        Args:
            hosts: List of host specifications (ip, name, community, etc.)
        """
        request_id = str(uuid.uuid4())
        payload = {
            "request_id": request_id,
            "action": "sync_hosts",
            "hosts": hosts,
        }

        try:
            await rabbitmq_publisher.publish(
                payload,
                routing_key="go.zabbix.sync",
            )
            logger.info("zabbix.rpc.sync_triggered", count=len(hosts), request_id=request_id)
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
        """Read pre-processed telemetry from Redis (supporting both Rust and Go Engines).
        [2026-05-17] engineer@sistem.id
        CHANGE  : Configured REDIS_DB_RUST (DB 2) as primary source with REDIS_DB_GO (DB 1) as fallback.
        REASON  : SNMP monitoring has been migrated to the native Rust Engine which persists metrics to DB 2. Adding fallback preserves backward compatibility.
        IMPACT  : zabbix_rpc_service, nas_service, NAS telemetry dashboard overlay
        REF     : none
        """
        key = f"telemetry:nas:{nas_id}:state"
        try:
            # 1. Query Rust Engine telemetry cache (DB 2)
            rust_data = await cache.get(key, db_index=settings.REDIS_DB_RUST)
            if rust_data:
                return rust_data
            # 2. Fallback to Go Engine telemetry cache (DB 1)
            return await cache.get(key, db_index=settings.REDIS_DB_GO)
        except Exception as e:
            logger.exception("zabbix.rpc.redis_read_failed", nas_id=nas_id, error=str(e))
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
