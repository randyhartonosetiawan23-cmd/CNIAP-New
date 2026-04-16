
from typing import TYPE_CHECKING, Any

from sqlalchemy.exc import SQLAlchemyError
from sqlmodel import select
from structlog import get_logger

from app.domains.identity.models.role_model import Role
from app.domains.identity.schemas.role_schema import RoleCreate, RoleUpdate
from app.services.base import CRUDBase

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.role")


class RoleService(CRUDBase[Role, RoleCreate, RoleUpdate]):
    async def get_by_name(
        self,
        session: AsyncSession,
        name: str,
    ) -> Role | None:
        stmt = select(Role).where(Role.name == name)
        res = await session.execute(stmt)
        return res.scalars().first()

    async def get_by_slug(
        self,
        session: AsyncSession,
        slug: str,
    ) -> Role | None:
        stmt = select(Role).where(Role.slug == slug)
        res = await session.execute(stmt)
        return res.scalars().first()

    async def safe_delete(self, session: AsyncSession, role_id: Any) -> None:
        """
        Delete role with safeguards:
        - Cannot delete system roles.
        - Cannot delete roles currently assigned to users.

        Args:
            session: Database session.
            role_id: ID of the role to delete.

        Raises:
            ValueError: If role is system or in use.
            RuntimeError: If database deletion fails.
        """
        role = await session.get(Role, role_id)
        if role is None:
            return

        if role.is_system:
            msg = "System roles cannot be deleted."
            raise ValueError(msg)

        if role.users:
            msg = "Role is assigned to users and cannot be deleted."
            raise ValueError(msg)

        try:
            await session.delete(role)
            await session.commit()
            logger.info("role.delete.success", role_id=str(role_id))
        except SQLAlchemyError as e:
            await session.rollback()
            logger.exception("role.delete.db_error", error=str(e))
            msg = "Failed to delete role from database."
            raise RuntimeError(msg) from e


role_service = RoleService(Role)
