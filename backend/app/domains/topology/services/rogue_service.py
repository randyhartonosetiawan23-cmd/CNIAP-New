"""
Rogue Device Detection Service.

[SECURITY] Identifies potential rogue devices by comparing:
- Discovered devices (via SNMP/Arp)
- Managed devices (NAS table)
"""


from dataclasses import dataclass
from datetime import UTC, datetime
from typing import TYPE_CHECKING

from sqlalchemy import select
from structlog import get_logger

from app.domains.radius.models import Nas

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("security.rogue")


@dataclass
class RogueAlert:
    mac_address: str
    ip_address: str
    vlan: int
    switch_ip: str
    detected_at: datetime
    status: str = "ROGUE"


class RogueService:
    """
    Security Service for Rogue Device Detection.
    """

    async def detect_rogues(
        self,
        session: AsyncSession,
        discovered_devices: list[dict],
    ) -> list[RogueAlert]:
        """
        Compare discovered devices against authorized NAS list.

        :param discovered_devices: List of dicts with 'mac', 'ip', 'switch_ip', 'vlan'
                                   (Typically populated by a Discovery Service scan)
        """
        if not discovered_devices:
            return []

        # 1. Fetch Authorized NAS IPs/MACs
        # Note: Standard RADIUS nas table usually only has IP (nasname).
        # Deep rogue detection needs MAC whitelist. For now, we trust NAS IPs.
        stmt = select(Nas.nasname)
        result = await session.execute(stmt)
        authorized_ips = {row.nasname for row in result.all()}

        alerts = []
        for device in discovered_devices:
            dev_ip = device.get("ip")
            dev_mac = device.get("mac")

            # Simple Logic: If it looks like a network device (e.g. on Management VLAN)
            # but is NOT in our NAS table, it's potentially rogue.
            # Assuming VLAN 10 is Management for this example context.
            is_mgmt_vlan = device.get("vlan") == 10

            if is_mgmt_vlan and dev_ip and dev_ip not in authorized_ips:
                alerts.append(
                    RogueAlert(
                        mac_address=dev_mac or "Unknown",
                        ip_address=dev_ip,
                        vlan=device.get("vlan", 0),
                        switch_ip=device.get("switch_ip", "Unknown"),
                        detected_at=datetime.now(UTC),
                    ),
                )

        if alerts:
            logger.warning("Rogue devices detected", count=len(alerts))

        return alerts


rogue_service = RogueService()
