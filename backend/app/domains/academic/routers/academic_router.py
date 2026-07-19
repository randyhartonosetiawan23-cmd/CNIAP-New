# [DATE: 2026-07-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Resolve graduate-rule Pydantic field types at runtime.
# REASON  : Pydantic 2.13 requires schema field types while generating OpenAPI.
# IMPACT  : Academic OpenAPI metadata; graduate-rule JSON contracts unchanged.
# REF     : none

from datetime import datetime
from typing import Any
from uuid import UUID

from app.api import deps
from app.domains.academic.models.academic import AcademicHoliday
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
from app.domains.academic.services.academic_service import AcademicService
from app.domains.academic.services.exam_service import ExamService
from app.domains.academic.services.graduate_service import graduate_service
from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field

router = APIRouter()


@router.post("/years", status_code=status.HTTP_201_CREATED)
async def create_academic_year(
    data: AcademicYearCreate,
    session: deps.SessionDep,
    current_user: deps.SuperUserDep,
) -> AcademicYearRead:
    svc = AcademicService(session)
    if await svc.check_year_exists(data.name):
        raise HTTPException(status_code=400, detail="Academic Year name already exists")

    exam_svc = ExamService(session)
    return await exam_svc.create_year(data.name, data.start_date, data.end_date)


@router.get("/years")
async def get_academic_years(
    session: deps.SessionDep,
    skip: int = 0,
    limit: int = 100,
) -> list[AcademicYearRead]:
    svc = AcademicService(session)
    return await svc.list_years(skip=skip, limit=limit)


@router.post("/semesters", status_code=status.HTTP_201_CREATED)
async def create_semester(
    data: SemesterCreate,
    session: deps.SessionDep,
    current_user: deps.SuperUserDep,
) -> SemesterRead:
    service = ExamService(session)
    return await service.create_semester(data.name, data.academic_year_id)


@router.get("/semesters")
async def get_semesters(
    session: deps.SessionDep,
    year_id: UUID | None = None,
    skip: int = 0,
    limit: int = 100,
) -> list[SemesterRead]:
    service = ExamService(session)
    return await service.list_semesters(year_id=year_id, skip=skip, limit=limit)


@router.get("/exams")
async def get_exams(
    session: deps.SessionDep,
    skip: int = 0,
    limit: int = 100,
) -> list[ExamScheduleRead]:
    svc = ExamService(session)
    return await svc.list_schedules(skip=skip, limit=limit)


@router.post("/exams", status_code=status.HTTP_201_CREATED)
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
    return await service.toggle_exam_mode(exam_id, payload.enable)


# ==============================================================================
# ACADEMIC HOLIDAYS
# ==============================================================================
@router.post(
    "/holidays",
    response_model=AcademicHolidayRead,
    status_code=status.HTTP_201_CREATED,
)
async def create_holiday(
    data: AcademicHolidayCreate,
    session: deps.SessionDep,
    current_user: deps.SuperUserDep,
) -> AcademicHoliday:
    """Create a new academic holiday."""
    svc = AcademicService(session)
    return await svc.create_holiday(data)


@router.get("/holidays", response_model=list[AcademicHolidayRead])
async def list_holidays(
    session: deps.SessionDep,
    skip: int = 0,
    limit: int = 100,
) -> list[AcademicHoliday]:
    """List academic holidays."""
    svc = AcademicService(session)
    return await svc.list_holidays(skip=skip, limit=limit)


@router.patch("/holidays/{holiday_id}", response_model=AcademicHolidayRead)
async def update_holiday(
    holiday_id: UUID,
    data: AcademicHolidayUpdate,
    session: deps.SessionDep,
    current_user: deps.SuperUserDep,
) -> AcademicHoliday:
    """Update a holiday."""
    svc = AcademicService(session)
    try:
        return await svc.update_holiday(holiday_id, data)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e


@router.delete("/holidays/{holiday_id}", status_code=204)
async def delete_holiday(
    holiday_id: UUID,
    session: deps.SessionDep,
    current_user: deps.SuperUserDep,
) -> None:
    """Delete a holiday."""
    svc = AcademicService(session)
    try:
        await svc.delete_holiday(holiday_id)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e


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


@router.post(
    "/graduates/rules",
    response_model=GraduateRuleRead,
    status_code=status.HTTP_201_CREATED,
)
async def create_graduate_rule(
    data: GraduateRuleCreate,
    session: deps.SessionDep,
    current_user: deps.SuperUserDep,
) -> GraduateRule:
    """Create a new graduate deactivation rule."""
    svc = AcademicService(session)
    return await svc.create_graduate_rule(
        name=data.name,
        description=data.description,
        target_batch_year=data.target_batch_year,
        scheduled_date=data.scheduled_date,
        is_active=data.is_active,
    )


@router.get("/graduates/rules", response_model=list[GraduateRuleRead])
async def list_graduate_rules(
    session: deps.SessionDep,
    skip: int = 0,
    limit: int = 100,
) -> list[GraduateRule]:
    """List graduate rules."""
    svc = AcademicService(session)
    return await svc.list_graduate_rules(skip=skip, limit=limit)


@router.get("/graduates/rules/{rule_id}/preview")
async def preview_graduate_rule(
    rule_id: UUID,
    session: deps.SessionDep,
    current_user: deps.SuperUserDep,
) -> list[dict[str, Any]]:
    """Preview affected users for a rule."""
    svc = AcademicService(session)
    rule = await svc.get_graduate_rule(rule_id)
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")

    return await graduate_service.preview_affected_users(
        session,
        rule.target_batch_year,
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
