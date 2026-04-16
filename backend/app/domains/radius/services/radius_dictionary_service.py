from typing import TYPE_CHECKING

from sqlalchemy import select
from structlog import get_logger

from app.domains.radius.models.radius_dictionary import (
    RadiusDictionaryAttribute,
)

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.radius.dictionary")


class RadiusDictionaryService:
    """
    [DICTIONARY] Manages RADIUS Attribute Definitions.
    Provides lookup, validation, and auto-completion for attributes.
    """

    async def get_attribute(
        self,
        session: AsyncSession,
        name: str,
        vendor: str = "Mikrotik",
    ) -> RadiusDictionaryAttribute | None:
        """Find an attribute definition by name and vendor."""
        stmt = select(RadiusDictionaryAttribute).where(
            RadiusDictionaryAttribute.name == name,
            RadiusDictionaryAttribute.vendor == vendor,
        )
        res = await session.execute(stmt)
        return res.scalars().first()

    async def get_all_attributes(
        self,
        session: AsyncSession,
        vendor: str | None = None,
    ) -> list[RadiusDictionaryAttribute]:
        """List all known attributes, optionally filtered by vendor."""
        stmt = select(RadiusDictionaryAttribute)
        if vendor:
            stmt = stmt.where(RadiusDictionaryAttribute.vendor == vendor)
        stmt = stmt.order_by(RadiusDictionaryAttribute.name)
        res = await session.execute(stmt)
        return list(res.scalars().all())

    async def seed_defaults(self, session: AsyncSession) -> None:
        """
        [SEED] Populate dictionary with common MikroTik & Standard attributes.
        Idempotent: checks existence before inserting.
        """
        # 1. Standard
        defaults = [
            (
                "Session-Timeout",
                "Standard",
                "integer",
                "Max session duration (seconds)",
            ),
            ("Idle-Timeout", "Standard", "integer", "Max idle time (seconds)"),
            ("Filter-Id", "Standard", "string", "Firewall Filter ID"),
            ("Framed-IP-Address", "Standard", "ipaddr", "Assigned IP Address"),
            ("Framed-Route", "Standard", "string", "Static Route"),
            ("Port-Limit", "Standard", "integer", "Max simulataneous ports"),
        ]

        # 2. MikroTik
        mikrotik = [
            (
                "Mikrotik-Rate-Limit",
                "Mikrotik",
                "string",
                "RX/TX Rate Limit (e.g. 10M/10M)",
            ),
            ("Mikrotik-Group", "Mikrotik", "string", "RouterOS User Group"),
            (
                "Mikrotik-Address-List",
                "Mikrotik",
                "string",
                "Add user IP to Address List (for Queue Tree)",
            ),
            ("Mikrotik-Wireless-VLANID", "Mikrotik", "integer", "Assign VLAN ID"),
            ("Mikrotik-Wireless-PSK", "Mikrotik", "string", "WPA Pre-Shared Key"),
            ("Mikrotik-Mark-Id", "Mikrotik", "string", "Packet Mark ID"),
        ]

        # 3. WISPr (Ubiquiti/Ruckus/Generic)
        wispr = [
            (
                "WISPr-Bandwidth-Max-Down",
                "WISPr",
                "integer",
                "Max Download Speed (bps)",
            ),
            ("WISPr-Bandwidth-Max-Up", "WISPr", "integer", "Max Upload Speed (bps)"),
        ]

        # 4. Cisco
        cisco = [
            ("Ascend-Data-Rate", "Cisco", "integer", "Max Download Speed (bps)"),
            ("Ascend-Xmit-Rate", "Cisco", "integer", "Max Upload Speed (bps)"),
        ]

        # 5. ChilliSpot (Coova)
        chilli = [
            ("ChilliSpot-Bandwidth-Max-Down", "ChilliSpot", "integer", "Down Limit"),
            ("ChilliSpot-Bandwidth-Max-Up", "ChilliSpot", "integer", "Up Limit"),
        ]

        all_attrs = defaults + mikrotik + wispr + cisco + chilli

        for name, vendor, type_, desc in all_attrs:
            exists = await self.get_attribute(session, name, vendor)
            if not exists:
                attr = RadiusDictionaryAttribute(
                    name=name,
                    vendor=vendor,
                    type=type_,
                    description=desc,
                    is_common=True,
                    is_seeded=True,
                )
                session.add(attr)

        await session.commit()
        logger.info("radius.dictionary.seed_complete")


dictionary_service = RadiusDictionaryService()
