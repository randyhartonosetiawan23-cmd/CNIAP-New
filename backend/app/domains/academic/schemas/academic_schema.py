# [DATE: 2026-07-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Resolve academic schema field types at runtime.
# REASON  : Pydantic 2.13 requires schema field types while generating OpenAPI.
# IMPACT  : Academic OpenAPI metadata; academic JSON contracts unchanged.
# REF     : none

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field


class AcademicYearBase(BaseModel):
    academic_year: str = Field(..., description="e.g. 2026/2027")
    start_date: datetime
    end_date: datetime


class AcademicYearCreate(AcademicYearBase):
    pass


class AcademicYearRead(AcademicYearBase):
    id: UUID
    is_active: bool
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class SemesterBase(BaseModel):
    name: str  # Gasal/Genap


class SemesterCreate(SemesterBase):
    academic_year_id: UUID


class SemesterRead(SemesterBase):
    id: UUID
    academic_year_id: UUID
    is_active: bool
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ExamScheduleBase(BaseModel):
    name: str
    start_time: datetime
    end_time: datetime
    location_ids: list[UUID]
    policy_id: UUID | None


class ExamScheduleCreate(ExamScheduleBase):
    semester_id: UUID


class ExamScheduleRead(ExamScheduleBase):
    id: UUID
    semester_id: UUID | None
    is_active: bool
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ExamModeToggle(BaseModel):
    enable: bool


class AcademicHolidayBase(BaseModel):
    name: str
    start_date: datetime
    end_date: datetime
    description: str | None = None
    is_active: bool = True


class AcademicHolidayCreate(AcademicHolidayBase):
    pass


class AcademicHolidayUpdate(BaseModel):
    name: str | None = None
    start_date: datetime | None = None
    end_date: datetime | None = None
    description: str | None = None
    is_active: bool | None = None


class AcademicHolidayRead(AcademicHolidayBase):
    id: UUID
    created_at: datetime
    updated_at: datetime | None

    model_config = {"from_attributes": True}
