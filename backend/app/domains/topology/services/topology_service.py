
from typing import TYPE_CHECKING

from sqlalchemy import func
from sqlalchemy.exc import SQLAlchemyError as SAError
from sqlmodel import select
from structlog import get_logger

from app.domains.radius.models import Nas, NetworkEndpoint
from app.domains.topology.models.topology import Rack, Room, Site
from app.domains.topology.schemas.rack import RackCreate, RackUpdate
from app.domains.topology.schemas.room import RoomCreate, RoomUpdate
from app.domains.topology.schemas.site import SiteCreate, SiteUpdate
from app.services.base import CRUDBase

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.topology")


# ==========================================================================
# SITE SERVICE
# ==========================================================================


class SiteService(CRUDBase[Site, SiteCreate, SiteUpdate]):
    """
    Service for Site entities (Buildings / Campus Areas).

    Additions to CRUDBase:
    - get_by_code: fast lookup by site code.
    - remove override: safe delete (prevent deleting Sites still in use).
    """

    async def get_by_code(
        self,
        session: AsyncSession,
        code: str,
    ) -> Site | None:
        stmt = select(Site).where(Site.code == code)
        result = await session.execute(stmt)
        return result.scalars().first()

    async def remove(  # type: ignore[override]
        self,
        session: AsyncSession,
        *,
        id: int,
    ) -> Site | None:
        """
        Safe delete Site.

        Guard:
        - Reject if there are Rooms in this site.
        - Reject if there are Nas / NetworkEndpoints referring to this site.

        Purpose:
        - Prevent 'ghost buildings' where devices are still linked to a deleted site.
        """
        try:
            room_count = await session.scalar(
                select(func.count()).select_from(Room).where(Room.site_id == id),
            )
            nas_count = await session.scalar(
                select(func.count()).select_from(Nas).where(Nas.site_id == id),
            )
            endpoint_count = await session.scalar(
                select(func.count())
                .select_from(NetworkEndpoint)
                .where(NetworkEndpoint.site_id == id),
            )
        except SAError as e:
            logger.exception("site.delete.dependency_query_error", site_id=id)
            msg = "Failed to read Site dependencies from database."
            raise RuntimeError(msg) from e

        if (room_count or 0) > 0 or (nas_count or 0) > 0 or (endpoint_count or 0) > 0:
            logger.warning(
                "site.delete.blocked_dependencies",
                site_id=id,
                room_count=room_count,
                nas_count=nas_count,
                endpoint_count=endpoint_count,
            )
            msg = (
                "Site cannot be deleted because it still has associated rooms/devices."
            )
            raise ValueError(
                msg,
            )

        logger.info("site.delete.ok", site_id=id)

        try:
            return await super().remove(session, id=id)
        except SAError as e:
            logger.exception("site.delete.db_error", site_id=id)
            msg = "Failed to delete Site from database."
            raise RuntimeError(msg) from e


# ==========================================================================
# ROOM SERVICE
# ==========================================================================


class RoomService(CRUDBase[Room, RoomCreate, RoomUpdate]):
    """
    Service for Room (Rooms per Site).

    Additions:
    - list_by_site: get all rooms in a site.
    - remove override: safe delete, prevent deleting Room that still has Racks.
    """

    async def list_by_site(
        self,
        session: AsyncSession,
        site_id: int,
    ) -> list[Room]:
        """
        Get all rooms in a Site, sorted by floor then name.
        """
        stmt = (
            select(Room)
            .where(Room.site_id == site_id)
            .order_by(Room.floor_number, Room.name)
        )
        result = await session.execute(stmt)
        return list(result.scalars().all())

    async def remove(  # type: ignore[override]
        self,
        session: AsyncSession,
        *,
        id: int,
    ) -> Room | None:
        """
        Safe delete Room.

        Guard:
        - Reject if there are Racks in this room.
        """
        try:
            rack_count = await session.scalar(
                select(func.count()).select_from(Rack).where(Rack.room_id == id),
            )
        except SAError as e:
            logger.exception("room.delete.dependency_query_error", room_id=id)
            msg = "Failed to read Room dependencies from database."
            raise RuntimeError(msg) from e

        if (rack_count or 0) > 0:
            logger.warning(
                "room.delete.blocked_dependencies",
                room_id=id,
                rack_count=rack_count,
            )
            msg = "Room cannot be deleted because it still has associated racks."
            raise ValueError(
                msg,
            )

        logger.info("room.delete.ok", room_id=id)

        try:
            return await super().remove(session, id=id)
        except SAError as e:
            logger.exception("room.delete.db_error", room_id=id)
            msg = "Failed to delete Room from database."
            raise RuntimeError(msg) from e


# ==========================================================================
# RACK SERVICE
# ==========================================================================


class RackService(CRUDBase[Rack, RackCreate, RackUpdate]):
    """
    Service for Rack (Server cabinets / wallmounts).

    Additions:
    - list_by_room: get all racks in a room.
    - remove override: safe delete, prevent deleting Rack that still contains NAS.
    """

    async def list_by_room(
        self,
        session: AsyncSession,
        room_id: int,
    ) -> list[Rack]:
        """
        Get all racks in a room, sorted by name.
        """
        stmt = select(Rack).where(Rack.room_id == room_id).order_by(Rack.name)
        result = await session.execute(stmt)
        return list(result.scalars().all())

    async def remove(  # type: ignore[override]
        self,
        session: AsyncSession,
        *,
        id: int,
    ) -> Rack | None:
        """
        Safe delete Rack.

        Guard:
        - Reject if there are NAS referring to this rack.
        """
        try:
            nas_count = await session.scalar(
                select(func.count()).select_from(Nas).where(Nas.rack_id == id),
            )
        except SAError as e:
            logger.exception("rack.delete.dependency_query_error", rack_id=id)
            msg = "Failed to read Rack dependencies from database."
            raise RuntimeError(msg) from e

        if (nas_count or 0) > 0:
            logger.warning(
                "rack.delete.blocked_dependencies",
                rack_id=id,
                nas_count=nas_count,
            )
            msg = "Rack cannot be deleted because it still has associated NAS devices."
            raise ValueError(
                msg,
            )

        logger.info("rack.delete.ok", rack_id=id)

        try:
            return await super().remove(session, id=id)
        except SAError as e:
            logger.exception("rack.delete.db_error", rack_id=id)
            msg = "Failed to delete Rack from database."
            raise RuntimeError(msg) from e


# Singleton instances
site_service = SiteService(Site)
room_service = RoomService(Room)
rack_service = RackService(Rack)
