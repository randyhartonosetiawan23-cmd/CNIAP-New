from datetime import date

from app.domains.academic.models.calendar_event import AcademicCalendarEvent, EventType
from app.domains.academic.schemas.calendar_schemas import AcademicCalendarEventCreate
from sqlmodel import Session, select


class CalendarService:
    """
    Service for managing Academic Calendar Events.
    """

    def __init__(self, session: Session):
        self.session = session

    def create_event(self, event: AcademicCalendarEventCreate) -> AcademicCalendarEvent:
        db_event = AcademicCalendarEvent.model_validate(event)
        self.session.add(db_event)
        self.session.commit()
        self.session.refresh(db_event)
        return db_event

    def get_events_by_date_range(
        self, start: date, end: date
    ) -> list[AcademicCalendarEvent]:
        statement = select(AcademicCalendarEvent).where(
            AcademicCalendarEvent.start_date <= end,
            AcademicCalendarEvent.end_date >= start,
        )
        return self.session.exec(statement).all()

    def get_active_event(self, target_date: date) -> AcademicCalendarEvent | None:
        """
        Get the specific event happening on a target date.
        Priority: Exam > Holiday > Special > Class
        """
        statement = select(AcademicCalendarEvent).where(
            AcademicCalendarEvent.start_date <= target_date,
            AcademicCalendarEvent.end_date >= target_date,
        )
        events = self.session.exec(statement).all()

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
