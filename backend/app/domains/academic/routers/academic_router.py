from datetime import datetime
from typing import Any
from uuid import UUID

from app.api import deps
from app.domains.academic.models.academic import (
    AcademicHoliday,
    AcademicYear,
    ExamSchedule,
)
from app.domains.academic.models.graduate_model import GraduateRule, GraduateRuleStatus
from app.domains.academic.schemas import (
    AcademicHolidayCreate,
    AcademicHolidayRead,
    AcademicHolidayUpdate,
    AcademicYearCreate,
    AcademicYearRead,
    ExamModeToggle,
    ExamScheduleCreate,
    ExamScheduleRead,
    SemesterCreate,
    SemesterRead,
)
from app.domains.academic.services.exam_service import ExamService
from app.domains.academic.services.graduate_service import graduate_service
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select

router = APIRouter()


@router.post("/years", response_model=AcademicYearRead)
async def create_academic_year(
    data: AcademicYearCreate,
    session: deps.SessionDep,
    current_user: deps.SuperUserDep,
) -> AcademicYearRead:
    service = ExamService(session)
    # Check duplicate name
    stmt = select(AcademicYear).where(AcademicYear.name == data.name)
    result = await session.execute(stmt)
    if result.scalars().first():
        raise HTTPException(status_code=400, detail="Academic Year name already exists")

    return await service.create_year(data.name, data.start_date, data.end_date)


@router.get("/years", response_model=list[AcademicYearRead])
async def get_academic_years(
    session: deps.SessionDep,
    skip: int = 0,
    limit: int = 100,
) -> list[AcademicYearRead]:
    try:
        stmt = select(AcademicYear).offset(skip).limit(limit)
        result = await session.execute(stmt)
        return result.scalars().all()
    except Exception:
        # [SECURITY] Return empty list instead of 500 error
        return []


@router.post("/semesters", response_model=SemesterRead)
async def create_semester(
    data: SemesterCreate,
    session: deps.SessionDep,
    current_user: deps.SuperUserDep,
) -> SemesterRead:
    service = ExamService(session)
    return await service.create_semester(data.name, data.academic_year_id)


@router.get("/exams", response_model=list[ExamScheduleRead])
async def get_exams(
    session: deps.SessionDep,
    skip: int = 0,
    limit: int = 100,
) -> list[ExamScheduleRead]:
    try:
        stmt = select(ExamSchedule).offset(skip).limit(limit)
        result = await session.execute(stmt)
        return result.scalars().all()
    except Exception:
        # [SECURITY] Return empty list instead of 500 error
        return []


@router.post("/exams")
async def create_exam_schedule(
    data: ExamScheduleCreate,
    session: deps.SessionDep,
    current_user: deps.SuperUserDep,
) -> ExamScheduleRead:
    service = ExamService(session)
    return await service.create_exam_schedule(
        data.name,
        data.semester_id,
        data.start_time,
        data.end_time,
        data.location_ids,
        data.policy_id,
    )


@router.post("/exams/{exam_id}/toggle")
async def toggle_exam_mode(
    exam_id: UUID,
    payload: ExamModeToggle,
    session: deps.SessionDep,
    current_user: deps.SuperUserDep,
) -> bool:
    service = ExamService(session)
    success = await service.toggle_exam_mode(exam_id, payload.enable)
    return success


# ==============================================================================
# ACADEMIC HOLIDAYS
# ==============================================================================
@router.post("/holidays", response_model=AcademicHolidayRead)
async def create_holiday(
    data: AcademicHolidayCreate,
    session: deps.SessionDep,
    current_user: deps.SuperUserDep,
) -> AcademicHoliday:
    """Create a new academic holiday."""
    holiday = AcademicHoliday(
        name=data.name,
        start_date=data.start_date,
        end_date=data.end_date,
        description=data.description,
        is_active=data.is_active,
    )
    session.add(holiday)
    await session.commit()
    await session.refresh(holiday)
    return holiday


@router.get("/holidays", response_model=list[AcademicHolidayRead])
async def list_holidays(
    session: deps.SessionDep,
    skip: int = 0,
    limit: int = 100,
) -> list[AcademicHoliday]:
    """List academic holidays."""
    try:
        stmt = select(AcademicHoliday).offset(skip).limit(limit)
        result = await session.execute(stmt)
        return result.scalars().all()
    except Exception:
        # [SECURITY] Return empty list instead of 500 error
        return []


@router.patch("/holidays/{holiday_id}", response_model=AcademicHolidayRead)
async def update_holiday(
    holiday_id: UUID,
    data: AcademicHolidayUpdate,
    session: deps.SessionDep,
    current_user: deps.SuperUserDep,
) -> AcademicHoliday:
    """Update a holiday."""
    holiday = await session.get(AcademicHoliday, holiday_id)
    if not holiday:
        raise HTTPException(status_code=404, detail="Holiday not found")

    if data.name is not None:
        holiday.name = data.name
    if data.start_date is not None:
        holiday.start_date = data.start_date
    if data.end_date is not None:
        holiday.end_date = data.end_date
    if data.description is not None:
        holiday.description = data.description
    if data.is_active is not None:
        holiday.is_active = data.is_active

    session.add(holiday)
    await session.commit()
    await session.refresh(holiday)
    return holiday


@router.delete("/holidays/{holiday_id}", status_code=204)
async def delete_holiday(
    holiday_id: UUID,
    session: deps.SessionDep,
    current_user: deps.SuperUserDep,
) -> None:
    """Delete a holiday."""
    holiday = await session.get(AcademicHoliday, holiday_id)
    if not holiday:
        raise HTTPException(status_code=404, detail="Holiday not found")

    await session.delete(holiday)
    await session.commit()


# ==============================================================================
# GRADUATE DEACTIVATION
# ==============================================================================


class GraduateRuleCreate(BaseModel):
    name: str = Field(..., max_length=100)
    description: str | None = None
    target_batch_year: int
    scheduled_date: datetime
    is_active: bool = True


class GraduateRuleRead(BaseModel):
    id: UUID
    name: str
    description: str | None
    target_batch_year: int
    scheduled_date: datetime
    is_active: bool
    status: GraduateRuleStatus
    affected_count: int
    executed_at: datetime | None
    created_at: datetime


@router.post("/graduates/rules", response_model=GraduateRuleRead)
async def create_graduate_rule(
    data: GraduateRuleCreate,
    session: deps.SessionDep,
    current_user: deps.SuperUserDep,
) -> GraduateRule:
    """Create a new graduate deactivation rule."""
    rule = GraduateRule(**data.model_dump())
    session.add(rule)
    await session.commit()
    await session.refresh(rule)
    return rule


@router.get("/graduates/rules", response_model=list[GraduateRuleRead])
async def list_graduate_rules(
    session: deps.SessionDep,
    skip: int = 0,
    limit: int = 100,
) -> list[GraduateRule]:
    """List graduate rules."""
    try:
        stmt = select(GraduateRule).offset(skip).limit(limit)
        result = await session.execute(stmt)
        return result.scalars().all()
    except Exception:
        # [SECURITY] Return empty list instead of 500 error
        return []


@router.get("/graduates/rules/{rule_id}/preview")
async def preview_graduate_rule(
    rule_id: UUID,
    session: deps.SessionDep,
    current_user: deps.SuperUserDep,
) -> list[dict[str, Any]]:
    """Preview affected users for a rule."""
    rule = await session.get(GraduateRule, rule_id)
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")

    return await graduate_service.preview_affected_users(
        session, rule.target_batch_year
    )


@router.post("/graduates/rules/{rule_id}/execute")
async def execute_graduate_rule(
    rule_id: UUID,
    session: deps.SessionDep,
    current_user: deps.SuperUserDep,
) -> dict[str, Any]:
    """Execute the deactivation rule (Dry Run or Live)."""
    try:
        return await graduate_service.execute_rule(session, str(rule_id))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
