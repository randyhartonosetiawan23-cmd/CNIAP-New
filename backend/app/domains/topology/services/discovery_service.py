"""Discovery Service - Device Network Discovery via Go SNMP Engine

Responsibilities:
- Orchestrate network discovery scans
- Send SNMP poll requests to Go Engine via RabbitMQ
- Process discovery results
- Update device inventory
- Trigger rogue device detection

Integration:
- Publishes to: go.snmp.requests (RabbitMQ)
- Reads from: Redis (Go Engine result cache)
- Updates: topology.devices, topology.interfaces tables
"""

import json
import uuid
from datetime import UTC, datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy import select
from structlog import get_logger

from app.core.rabbitmq import rabbitmq_publisher
from app.domains.radius.models import Nas as NAS

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.discovery")


class DiscoveryService:
    """Service for network device discovery via SNMP."""

    async def start_network_scan(
        self,
        session: AsyncSession,
        *,
        cidr: str,
        snmp_community: str = "public",
        snmp_timeout: int = 5,
    ) -> str:
        """Start network discovery scan by sending request to Go Engine.

        Args:
            session: Database session
            cidr: CIDR notation (e.g. "192.168.1.0/24")
            snmp_community: SNMP community string
            snmp_timeout: SNMP timeout in seconds

        Returns:
            request_id: Unique scan request ID

        Raises:
            ValueError: If CIDR is invalid or too large

        """
        request_id = str(uuid.uuid4())

        logger.info(
            "discovery.scan.start",
            request_id=request_id,
            cidr=cidr,
        )

        # Build target list from CIDR
        targets = self._expand_cidr(cidr)

        if not targets:
            msg = f"Invalid or empty CIDR: {cidr}"
            raise ValueError(msg)

        if len(targets) > 254:
            msg = f"CIDR too large: {len(targets)} hosts (max 254)"
            raise ValueError(msg)

        # Build SNMP request for Go Engine
        snmp_request = {
            "request_id": request_id,
            "action": "get",  # Get system OIDs
            "targets": [
                {"ip": ip, "community": snmp_community, "port": 161} for ip in targets
            ],
            "oids": [
                "1.3.6.1.2.1.1.1.0",  # sysDescr
                "1.3.6.1.2.1.1.3.0",  # sysUpTime
                "1.3.6.1.2.1.1.4.0",  # sysContact
                "1.3.6.1.2.1.1.5.0",  # sysName
                "1.3.6.1.2.1.1.6.0",  # sysLocation
            ],
        }

        # Send to Go Engine via RabbitMQ
        try:
            # [INTEGRATION] Publish to go.snmp.requests queue via direct RabbitMQ publisher
            await rabbitmq_publisher.publish(
                snmp_request,
                routing_key="go.snmp.requests",
            )

            logger.info(
                "discovery.scan.published",
                request_id=request_id,
                target_count=len(targets),
            )

            return request_id

        except Exception as e:
            logger.exception(
                "discovery.scan.publish_failed",
                request_id=request_id,
                error=str(e),
            )
            raise

    async def check_scan_result(
        self,
        request_id: str,
    ) -> dict[str, Any] | None:
        """Check scan result from Redis (Go Engine writes results there).

        Args:
            request_id: UUID from start_network_scan()

        Returns:
            Discovery results or None if not ready

        """
        from app.core.cache import cache

        if not cache.redis:
            logger.warning("discovery.check_result.redis_unavailable")
            return None

        # [INTEGRATION] Go Engine writes results to: taskiq:result:{request_id}
        cache_key = f"taskiq:result:{request_id}"

        try:
            cached = await cache.redis.get(cache_key)
            if cached:
                result = json.loads(cached)
                logger.info(
                    "discovery.scan.result_ready",
                    request_id=request_id,
                    status=result.get("status"),
                )
                return result
            return None
        except Exception as e:
            logger.exception("discovery.check_result.error", error=str(e))
            return None

    async def process_discovery_results(
        self,
        session: AsyncSession,
        result_data: dict[str, Any],
    ) -> dict[str, Any]:
        """Process discovery results and update device inventory.

        Args:
            session: Database session
            result_data: Results from Go Engine

        Returns:
            Processing summary

        """
        request_id = result_data.get("request_id")
        results = result_data.get("results", [])

        logger.info(
            "discovery.process.start",
            request_id=request_id,
            result_count=len(results),
        )

        devices_found = 0
        devices_updated = 0

        for target_result in results:
            if not target_result.get("success"):
                continue

            target_ip = target_result.get("target")
            snmp_data = self._parse_snmp_results(target_result.get("results", []))

            # Check if device exists in NAS table (including aliases)
            from app.domains.radius.services.nas_service import nas_service
            existing_nas = await nas_service.get_by_any_ip(session, ip_or_hostname=target_ip)

            if existing_nas:
                # Update existing device
                if snmp_data.get("sysName"):
                    existing_nas.shortname = snmp_data["sysName"]
                if snmp_data.get("sysLocation"):
                    existing_nas.location = snmp_data["sysLocation"]
                devices_updated += 1
            else:
                # New device discovered - could create pending device entry
                # For now just count it
                devices_found += 1

            logger.info(
                "discovery.device.found",
                ip=target_ip,
                sys_name=snmp_data.get("sysName"),
                sys_descr=snmp_data.get("sysDescr"),
            )

        await session.commit()

        summary = {
            "request_id": request_id,
            "devices_found": devices_found,
            "devices_updated": devices_updated,
            "status": "completed",
            "completed_at": datetime.now(UTC).isoformat(),
        }

        logger.info("discovery.process.completed", **summary)

        return summary

    def _expand_cidr(self, cidr: str) -> list[str]:
        """Expand CIDR to list of IPs.

        Args:
            cidr: CIDR notation (e.g. "192.168.1.0/24")

        Returns:
            List of IP addresses

        """
        from ipaddress import IPv4Network

        try:
            network = IPv4Network(cidr, strict=False)
            if network.num_addresses > 256:  # Allow 254 hosts + network/broadcast
                # For safety, if user asks for /8, we just return empty or error?
                # The service `start_network_scan` raises if len > 254.
                # So we can just return a truncated list or let the caller check raw network size?
                # Caller calls _expand_cidr then checks len.
                # If we truncate here, caller won't know it was too large.
                # BETTER: Just return first 255 items so caller sees it's too big.
                pass

            # Efficient slice without building full list
            import itertools

            # Get up to 255 items to trigger the "too large" check
            hosts = list(itertools.islice(network.hosts(), 255))
            return [str(ip) for ip in hosts]
        except ValueError:
            logger.exception("discovery.cidr.invalid", cidr=cidr)
            return []

    def _parse_snmp_results(self, results: list[dict]) -> dict[str, Any]:
        """Parse SNMP results into structured data.

        Args:
            results: List of SNMP OID/value pairs

        Returns:
            Structured device info

        """
        data: dict[str, Any] = {}

        oid_map = {
            "1.3.6.1.2.1.1.1.0": "sysDescr",
            "1.3.6.1.2.1.1.3.0": "sysUpTime",
            "1.3.6.1.2.1.1.4.0": "sysContact",
            "1.3.6.1.2.1.1.5.0": "sysName",
            "1.3.6.1.2.1.1.6.0": "sysLocation",
        }

        for result in results:
            oid = result.get("oid")
            value = result.get("value")
            if oid in oid_map:
                data[oid_map[oid]] = value

        return data

    async def promote_to_nas(
        self,
        session: AsyncSession,
        *,
        ip: str,
        shortname: str,
        secret: str,
        description: str | None = None,
        nas_type: str = "other",
        created_by: str = "system",
    ) -> NAS:
        """Promote a discovered device to a RADIUS NAS.

        Args:
            session: Database session
            ip: Device IP address
            shortname: NAS short name
            secret: RADIUS shared secret
            description: Optional description
            nas_type: NAS type (other, cisco, mikrotik, etc.)
            created_by: Username creating the NAS

        Returns:
            Created NAS object

        Raises:
            ValueError: If device already exists as NAS

        """
        # Check if NAS already exists (including aliases)
        from app.domains.radius.services.nas_service import nas_service
        if await nas_service.get_by_any_ip(session, ip_or_hostname=ip):
            msg = f"NAS with IP {ip} already exists"
            raise ValueError(msg)

        # Create new NAS
        nas = NAS(
            nasname=ip,
            shortname=shortname,
            secret=secret,
            description=description or f"Promoted from discovery: {shortname}",
            type=nas_type,
            server=None,  # Optional
            community=None,  # Optional SNMP community
            ports=None,  # Optional port config
            is_active=True,
            created_at=datetime.now(UTC),
        )

        session.add(nas)
        await session.commit()
        await session.refresh(nas)

        logger.info(
            "discovery.promote_to_nas",
            ip=ip,
            shortname=shortname,
            created_by=created_by,
        )

        return nas


# Singleton instance
discovery_service = DiscoveryService()
