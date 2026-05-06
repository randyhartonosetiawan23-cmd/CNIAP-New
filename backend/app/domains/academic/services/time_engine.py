from datetime import UTC, datetime, time
from typing import TYPE_CHECKING
from zoneinfo import ZoneInfo

from app.domains.academic.schemas.calendar_schemas import (
    AcademicCalendarEventRead,
    TimeContext,
)
from app.domains.academic.services.calendar_service import CalendarService

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

# Campus Logic Configuration
CAMPUS_TIMEZONE = "Asia/Jakarta"
WORKING_HOURS_START = time(8, 0)
WORKING_HOURS_END = time(16, 0)
NIGHT_SHIFT_START = time(22, 0)
NIGHT_SHIFT_END = time(5, 0)


class TimeEngine:
    """The 'Clock of the Campus'.
    Provides contextual time awareness for AI and Policies.
    """

    def __init__(self, session: AsyncSession) -> None:
        self.calendar_service = CalendarService(session)
        self.tz = ZoneInfo(CAMPUS_TIMEZONE)

    async def get_context(self, timestamp: datetime | None = None) -> TimeContext:
        """Get the rich time context for a given timestamp (or now).
        """
        if timestamp is None:
            # Use current time in Campus Timezone
            timestamp = datetime.now(self.tz)
        elif timestamp.tzinfo is None:
            # Assume naive timestamp is UTC, convert to Campus TZ
            timestamp = timestamp.replace(tzinfo=UTC).astimezone(self.tz)
        else:
            timestamp = timestamp.astimezone(self.tz)

        current_time = timestamp.time()
        current_date = timestamp.date()
        weekday = timestamp.weekday()  # 0=Mon, 6=Sun

        # Base Time Logic
        is_weekend = weekday >= 5
        is_working_hours = (
            not is_weekend and WORKING_HOURS_START <= current_time <= WORKING_HOURS_END
        )

        # Night Shift Logic (Handles cross-midnight)
        if NIGHT_SHIFT_START < NIGHT_SHIFT_END:
            is_night_shift = NIGHT_SHIFT_START <= current_time <= NIGHT_SHIFT_END
        else:  # Crosses midnight (e.g. 22:00 to 05:00)
            is_night_shift = (
                current_time >= NIGHT_SHIFT_START or current_time <= NIGHT_SHIFT_END
            )

        # Calendar Context
        active_event_model = await self.calendar_service.get_active_event(current_date)
        active_event = None

        # Determine Day Type
        if active_event_model:
            active_event = AcademicCalendarEventRead.model_validate(active_event_model)
            # [FIX] Robust Enum access: handle both StrEnum object and raw string
            event_type = str(active_event_model.event_type)
            if hasattr(active_event_model.event_type, "value"):
                event_type = active_event_model.event_type.value

            if event_type == "holiday":
                day_type = "Holiday"
                is_working_hours = False  # Override
            elif event_type == "exam":
                day_type = "Exam Day"
            else:
                day_type = active_event_model.name
        elif is_weekend:
            day_type = "Weekend"
        else:
            day_type = "Normal Workday"

        return TimeContext(
            timestamp=timestamp.isoformat(),
            is_working_hours=is_working_hours,
            is_night_shift=is_night_shift,
            is_weekend=is_weekend,
            active_event=active_event,
            day_type=day_type,
        )
