from typing import TYPE_CHECKING

from sqlalchemy import select

from app.domains.academic.models.organization import Department, Faculty
from app.domains.academic.schemas.organization_schema import (
    DepartmentCreate,
    DepartmentUpdate,
    FacultyCreate,
    FacultyUpdate,
)
from app.services.base import CRUDBase

if TYPE_CHECKING:
    import uuid

    from sqlalchemy.ext.asyncio import AsyncSession


class FacultyService(CRUDBase[Faculty, FacultyCreate, FacultyUpdate]):
    async def get_by_code(self, session: AsyncSession, code: str) -> Faculty | None:
        stmt = select(Faculty).where(Faculty.code == code)
        result = await session.execute(stmt)
        return result.scalars().first()


class DepartmentService(CRUDBase[Department, DepartmentCreate, DepartmentUpdate]):
    async def get_by_code(self, session: AsyncSession, code: str) -> Department | None:
        stmt = select(Department).where(Department.code == code)
        result = await session.execute(stmt)
        return result.scalars().first()

    async def get_by_faculty(
        self,
        session: AsyncSession,
        faculty_id: uuid.UUID,
    ) -> list[Department]:
        stmt = select(Department).where(Department.faculty_id == faculty_id)
        result = await session.execute(stmt)
        return list(result.scalars().all())


faculty_service = FacultyService(Faculty)
department_service = DepartmentService(Department)
