from typing import TYPE_CHECKING

from pydantic import BaseModel, ConfigDict

if TYPE_CHECKING:
    import uuid
    from datetime import date

    from app.domains.academic.models.calendar_event import EventType


class AcademicCalendarEventBase(BaseModel):
    name: str
    description: str | None = None
    event_type: EventType
    start_date: date
    end_date: date
    is_working_day: bool = True


class AcademicCalendarEventCreate(AcademicCalendarEventBase):
    pass


class AcademicCalendarEventRead(AcademicCalendarEventBase):
    id: uuid.UUID
    model_config = ConfigDict(from_attributes=True)


class TimeContext(BaseModel):
    timestamp: str  # ISO Format
    is_working_hours: bool
    is_night_shift: bool
    is_weekend: bool
    active_event: AcademicCalendarEventRead | None = None
    day_type: str  # "Normal", "Holiday", "Exam", "Weekend"
