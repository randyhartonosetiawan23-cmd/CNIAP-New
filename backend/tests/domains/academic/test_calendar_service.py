from datetime import UTC, datetime, timedelta

import pytest
from app.domains.academic.models.calendar_event import AcademicCalendarEvent, EventType
from app.domains.academic.schemas.calendar_schemas import AcademicCalendarEventCreate
from app.domains.academic.services.calendar_service import CalendarService


@pytest.mark.asyncio
async def test_calendar_priority_logic(db_session):
    """
    Test that get_active_event respects priority: EXAM > HOLIDAY > SPECIAL > BREAK > CLASS
    """
    service = CalendarService(db_session)
    today = datetime.now(UTC).date()

    # 1. Create a Low Priority Event (Class)
    class_event = AcademicCalendarEvent(
        name="Regular Logic Class",
        start_date=today,
        end_date=today,
        event_type=EventType.CLASS,
        is_holiday=False,
    )
    db_session.add(class_event)

    # 2. Create a High Priority Event (Exam) on the same day
    exam_event = AcademicCalendarEvent(
        name="Final Exam",
        start_date=today,
        end_date=today,
        event_type=EventType.EXAM,
        is_holiday=False,
    )
    db_session.add(exam_event)

    db_session.commit()

    # 3. Query Active Event
    active_event = service.get_active_event(today)

    # 4. Assert Exam is returned (Higher Priority)
    assert active_event is not None
    assert active_event.event_type == EventType.EXAM
    assert active_event.name == "Final Exam"


@pytest.mark.asyncio
async def test_calendar_no_event(db_session):
    service = CalendarService(db_session)
    tomorrow = datetime.now(UTC).date() + timedelta(days=1)

    # Ensure DB is empty for tomorrow (our conflicting events were today)
    # Actually db_session is usually isolated or rolled back, but let's be safe.

    result = service.get_active_event(tomorrow)
    assert result is None


@pytest.mark.asyncio
async def test_create_and_retrieve_event(db_session):
    service = CalendarService(db_session)
    start = datetime.now(UTC).date()
    end = datetime.now(UTC).date() + timedelta(days=5)

    payload = AcademicCalendarEventCreate(
        name="Semester Break",
        start_date=start,
        end_date=end,
        event_type=EventType.BREAK,
        description="Relaxing time",
    )

    # Test Create
    event = service.create_event(payload)
    assert event.id is not None
    assert event.name == "Semester Break"

    # Test Retrieve Range
    events = service.get_events_by_date_range(start, end)
    assert len(events) >= 1
    found = next((e for e in events if e.id == event.id), None)
    assert found is not None
