from typing import TYPE_CHECKING

from structlog import get_logger

from app.domains.radius.models.radius_qos import RadiusBandwidthProfile
from app.domains.radius.schemas.radius_qos import (
    RadiusBandwidthProfileCreate,
    RadiusBandwidthProfileUpdate,
)
from app.services.base import CRUDBase

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.radius.qos")


class RadiusQoSService(
    CRUDBase[
        RadiusBandwidthProfile,
        RadiusBandwidthProfileCreate,
        RadiusBandwidthProfileUpdate,
    ],
):
    """[QoS] Logic for resolving Bandwidth Profiles into RADIUS Attributes.
    Provides full CRUD for templates + resolution logic.
    """

    def __init__(self) -> None:
        super().__init__(RadiusBandwidthProfile)

    async def resolve_bandwidth_profile(
        self,
        session: AsyncSession,
        profile_id: int,
    ) -> list[tuple[str, str, str]]:
        """Convert a BandwidthProfile ID into a LIST of (Attribute, Op, Value) tuples.
        Implements 'Broadcast Strategy': Sends attributes for multiple vendors simultaneously.

        Supported Vendors:
        - MikroTik: 'Mikrotik-Rate-Limit' (String 'rx/tx')
        - Ubiquiti/Generic: 'WISPr-Bandwidth-Max-Down'/'Up' (Integer bps)
        - Cisco: 'Ascend-Data-Rate' (Integer bps) - Example, varies by model (AV-Pair often used)
        """
        profile = await session.get(RadiusBandwidthProfile, profile_id)
        if not profile:
            return []

        attributes: list[tuple[str, str, str]] = []

        # 1. MikroTik (String 'rx/tx')
        # [Use-Case] Hotspot/PPPoE Simple Queues
        val_mikrotik = profile.get_mikrotik_rate_limit_string()
        attributes.append(("CNIAP-MikroTik-Rate-Limit", ":=", val_mikrotik))

        # 2. WISPr (Standard/Ubiquiti/Ruckus) (Integer bps)
        # [Use-Case] Enterprise Wi-Fi Hotspots
        attributes.append(
            ("WISPr-Bandwidth-Max-Down", ":=", str(profile.download_limit)),
        )
        attributes.append(("WISPr-Bandwidth-Max-Up", ":=", str(profile.upload_limit)))

        # 3. Cisco (Example - Ascend-Data-Rate)
        # [Use-Case] Legacy/Standard Concentrator
        attributes.append(("Ascend-Data-Rate", ":=", str(profile.download_limit)))
        attributes.append(("Ascend-Xmit-Rate", ":=", str(profile.upload_limit)))

        # 4. ChilliSpot / CoovaChilli (Open Source Hotspot)
        attributes.append(
            ("ChilliSpot-Bandwidth-Max-Down", ":=", str(profile.download_limit)),
        )
        attributes.append(
            ("ChilliSpot-Bandwidth-Max-Up", ":=", str(profile.upload_limit)),
        )

        # 5. Data Limit (MikroTik Total Limit)
        if profile.max_data_mb:
            limit_bytes = profile.max_data_mb * 1024 * 1024
            attributes.append(("Mikrotik-Total-Limit", ":=", str(limit_bytes)))

        # 6. Global Observability: Interim Interval
        # Default to 60s (1 min) for a rigid real-time NOC dashboard feel.
        attributes.append(("Acct-Interim-Interval", ":=", "60"))

        return attributes


qos_service = RadiusQoSService()
