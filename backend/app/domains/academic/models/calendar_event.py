import uuid
from datetime import date
from enum import Enum

from sqlmodel import Field, SQLModel


class EventType(str, Enum):
    HOLIDAY = "holiday"
    EXAM = "exam"
    BREAK = "break"
    CLASS = "class"
    SPECIAL = "special"


class AcademicCalendarEvent(SQLModel, table=True):
    __tablename__ = "academic_calendar_events"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    name: str = Field(index=True)
    description: str | None = None
    event_type: EventType = Field(default=EventType.SPECIAL)
    start_date: date = Field(index=True)
    end_date: date = Field(index=True)
    is_working_day: bool = Field(default=True)

    # Metadata
    created_at: date = Field(default_factory=date.today)
