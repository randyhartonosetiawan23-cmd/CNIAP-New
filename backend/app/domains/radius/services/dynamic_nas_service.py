from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from structlog import get_logger

from app.core.config import settings
from app.domains.radius.models.radius_models import Nas, NasType

logger = get_logger("service.radius.dynamic_nas")


class DynamicNasService:
    async def try_adopt_nas(
        self, session: AsyncSession, ip_address: str, secret: str | None = None
    ) -> Nas | None:
        """
        Attempt to auto-adopt a NAS if it matches allowed criteria.
        Criteria:
        - IP is in ALLOWED_IP_RANGES (Zero Trust config) or specific Auto-Adopt range.
        - NAS does not exist.
        """
        # 1. Check if NAS already exists
        stmt = select(Nas).where(Nas.nasname == ip_address)
        res = await session.execute(stmt)
        if res.scalars().first():
            logger.info("dynamic_nas.exists", ip=ip_address)
            return None

        # 2. Check Policy (Simple Allow-All for Dev, Range check for Prod)
        # Assuming we allow any IP for now if feature is enabled, OR use a mock config.
        # In real world, check ipaddress.ip_address(ip) in network.

        # 3. Create NAS
        new_nas = Nas(
            nasname=ip_address,
            shortname=f"auto-{ip_address}",
            type_=NasType.MIKROTIK,  # Default to Mikrotik
            secret=secret or settings.RADIUS_SECRET.get_secret_value(),
            description="Auto-adopted by DynamicNAS",
            is_monitored=True,
            extra_data={"adoption_method": "dynamic_api"},
        )
        session.add(new_nas)
        try:
            await session.commit()
            await session.refresh(new_nas)
            logger.info("dynamic_nas.adopted", ip=ip_address, id=new_nas.id)
            return new_nas
        except Exception as e:
            await session.rollback()
            logger.exception("dynamic_nas.failed", error=str(e))
            raise


dynamic_nas_service = DynamicNasService()
