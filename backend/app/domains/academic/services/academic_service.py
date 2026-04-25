"""
Academic Domain Service — CNIAP Enterprise v0.9.

Handles CRUD for academic years, holidays, and graduate rules.
Extracted from academic_router.py to enforce service-layer separation.
"""

import logging
from typing import TYPE_CHECKING

from sqlalchemy import select

from app.domains.academic.models.academic import AcademicHoliday, AcademicYear
from app.domains.academic.models.graduate_model import GraduateRule

if TYPE_CHECKING:
    from datetime import datetime
    from uuid import UUID

    from sqlalchemy.ext.asyncio import AsyncSession

    from app.domains.academic.schemas import (
        AcademicHolidayCreate,
        AcademicHolidayUpdate,
    )

logger = logging.getLogger(__name__)


class AcademicService:
    """Service layer for academic domain CRUD operations."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    # ------------------------------------------------------------------
    # Academic Years
    # ------------------------------------------------------------------

    async def check_year_exists(self, name: str) -> bool:
        """Check if an academic year with the given name already exists."""
        stmt = select(AcademicYear).where(AcademicYear.name == name)
        result = await self.db.execute(stmt)
        return result.scalars().first() is not None

    async def list_years(
        self,
        *,
        skip: int = 0,
        limit: int = 100,
    ) -> list[AcademicYear]:
        """List academic years with pagination."""
        stmt = select(AcademicYear).offset(skip).limit(limit)
        result = await self.db.execute(stmt)
        return list(result.scalars().all())

    # ------------------------------------------------------------------
    # Holidays
    # ------------------------------------------------------------------

    async def create_holiday(self, data: AcademicHolidayCreate) -> AcademicHoliday:
        """Create a new academic holiday."""
        holiday = AcademicHoliday(
            name=data.name,
            start_date=data.start_date,
            end_date=data.end_date,
            description=data.description,
            is_active=data.is_active,
        )
        self.db.add(holiday)
        await self.db.commit()
        await self.db.refresh(holiday)
        return holiday

    async def list_holidays(
        self,
        *,
        skip: int = 0,
        limit: int = 100,
    ) -> list[AcademicHoliday]:
        """List holidays with pagination."""
        stmt = select(AcademicHoliday).offset(skip).limit(limit)
        result = await self.db.execute(stmt)
        return list(result.scalars().all())

    async def get_holiday(self, holiday_id: UUID) -> AcademicHoliday | None:
        """Get a single holiday by ID."""
        return await self.db.get(AcademicHoliday, holiday_id)

    async def update_holiday(
        self,
        holiday_id: UUID,
        data: AcademicHolidayUpdate,
    ) -> AcademicHoliday:
        """Update an existing holiday. Raises ValueError if not found."""
        holiday = await self.db.get(AcademicHoliday, holiday_id)
        if not holiday:
            msg = "Holiday not found"
            raise ValueError(msg)

        update_data = data.model_dump(exclude_unset=True)
        for field, value in update_data.items():
            setattr(holiday, field, value)

        self.db.add(holiday)
        await self.db.commit()
        await self.db.refresh(holiday)
        return holiday

    async def delete_holiday(self, holiday_id: UUID) -> None:
        """Delete a holiday. Raises ValueError if not found."""
        holiday = await self.db.get(AcademicHoliday, holiday_id)
        if not holiday:
            msg = "Holiday not found"
            raise ValueError(msg)

        await self.db.delete(holiday)
        await self.db.commit()

    # ------------------------------------------------------------------
    # Graduate Rules
    # ------------------------------------------------------------------

    async def create_graduate_rule(
        self,
        *,
        name: str,
        description: str | None,
        target_batch_year: int,
        scheduled_date: datetime,
        is_active: bool = True,
    ) -> GraduateRule:
        """Create a graduate deactivation rule."""
        rule = GraduateRule(
            name=name,
            description=description,
            target_batch_year=target_batch_year,
            scheduled_date=scheduled_date,
            is_active=is_active,
        )
        self.db.add(rule)
        await self.db.commit()
        await self.db.refresh(rule)
        return rule

    async def list_graduate_rules(
        self,
        *,
        skip: int = 0,
        limit: int = 100,
    ) -> list[GraduateRule]:
        """List graduate rules with pagination."""
        stmt = select(GraduateRule).offset(skip).limit(limit)
        result = await self.db.execute(stmt)
        return list(result.scalars().all())

    async def get_graduate_rule(self, rule_id: UUID) -> GraduateRule | None:
        """Get a single graduate rule by ID."""
        return await self.db.get(GraduateRule, rule_id)
