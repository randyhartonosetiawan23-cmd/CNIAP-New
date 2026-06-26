from typing import TYPE_CHECKING

from sqlmodel import select

from app.domains.academic.models.calendar_event import AcademicCalendarEvent, EventType

if TYPE_CHECKING:
    from datetime import date

    from sqlalchemy.ext.asyncio import AsyncSession

    from app.domains.academic.schemas.calendar_schemas import (
        AcademicCalendarEventCreate,
    )


async def _exec_model(session, statement):
    """Return scalar/model results across SQLModel and SQLAlchemy async sessions."""
    if hasattr(session, "exec"):
        return await session.exec(statement)
    import warnings

    with warnings.catch_warnings():
        warnings.filterwarnings(
            "ignore",
            message=r".*session\.exec\(\).*",
            category=DeprecationWarning,
        )
        result = await session.execute(statement)
    return result.scalars()


class CalendarService:
    """Service for managing Academic Calendar Events.
    """

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def create_event(
        self,
        event: AcademicCalendarEventCreate,
    ) -> AcademicCalendarEvent:
        db_event = AcademicCalendarEvent.model_validate(event)
        self.session.add(db_event)
        await self.session.commit()
        await self.session.refresh(db_event)
        return db_event

    async def get_events_by_date_range(
        self,
        start: date,
        end: date,
    ) -> list[AcademicCalendarEvent]:
        statement = select(AcademicCalendarEvent).where(
            AcademicCalendarEvent.start_date <= end,
            AcademicCalendarEvent.end_date >= start,
        )
        result = await self.session.execute(statement)
        return list(result.scalars().all())

    async def get_active_event(self, target_date: date) -> AcademicCalendarEvent | None:
        """Get the specific event happening on a target date.
        Priority: Exam > Holiday > Special > Class
        """
        statement = select(AcademicCalendarEvent).where(
            AcademicCalendarEvent.start_date <= target_date,
            AcademicCalendarEvent.end_date >= target_date,
        )
        result = await _exec_model(self.session, statement)
        events = list(result.all())

        if not events:
            return None

        # Priority Logic
        # Sort by priority (e.g. Exam is highest importance)
        priority_map = {
            EventType.EXAM: 10,
            EventType.HOLIDAY: 9,
            EventType.SPECIAL: 8,
            EventType.BREAK: 5,
            EventType.CLASS: 1,
        }

        # Sort events by priority descending
        events.sort(key=lambda x: priority_map.get(x.event_type, 0), reverse=True)

        return events[0]
