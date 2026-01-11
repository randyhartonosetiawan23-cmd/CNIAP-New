"""
Time-Based Access Policy Models.

Defines policies for time-restricted network access.
E.g., Working hours only, Weekend blocks, etc.
"""

# NOTE: strictly no 'from __future__ import annotations' for SQLModel compatibility

from datetime import UTC, datetime, time
from enum import Enum
from typing import TYPE_CHECKING

from sqlalchemy import Column, DateTime, Time, text
from sqlalchemy import String as SaString
from sqlalchemy.dialects.postgresql import ARRAY
from sqlmodel import Field, SQLModel

if TYPE_CHECKING:
    pass


def utcnow() -> datetime:
    return datetime.now(UTC)


class DayOfWeek(str, Enum):
    """Days of week for scheduling."""

    MONDAY = "monday"
    TUESDAY = "tuesday"
    WEDNESDAY = "wednesday"
    THURSDAY = "thursday"
    FRIDAY = "friday"
    SATURDAY = "saturday"
    SUNDAY = "sunday"


class PolicyAction(str, Enum):
    """What happens when policy matches."""

    ALLOW = "allow"  # Allow access during time window
    DENY = "deny"  # Deny access during time window
    LIMIT = "limit"  # Apply bandwidth limit during time window


class TimeBasedPolicy(SQLModel, table=True):
    """
    Time-based access restriction policy.

    Applies to users/groups during specified time windows.
    """

    __tablename__ = "time_based_policies"

    id: int | None = Field(default=None, primary_key=True)

    name: str = Field(
        max_length=100,
        unique=True,
        index=True,
        description="Policy name, e.g., 'Office Hours Only'",
    )

    description: str | None = Field(default=None, max_length=500)

    # Time window
    start_time: time = Field(
        sa_column=Column(Time, nullable=False),
        description="Start time (HH:MM)",
    )
    end_time: time = Field(
        sa_column=Column(Time, nullable=False),
        description="End time (HH:MM)",
    )

    # Days of week (stored as array of day names)
    days_of_week: list[str] = Field(
        default_factory=lambda: [
            "monday",
            "tuesday",
            "wednesday",
            "thursday",
            "friday",
        ],
        sa_column=Column(ARRAY(SaString), server_default=text("'{}'::text[]")),
        description="Days when policy is active",
    )

    # What to do
    action: PolicyAction = Field(
        default=PolicyAction.ALLOW,
        description="Action to take during time window",
    )

    # Optional bandwidth limit (for LIMIT action)
    limit_upload_kbps: int | None = Field(
        default=None,
        ge=0,
        description="Bandwidth limit during window (kbps)",
    )
    limit_download_kbps: int | None = Field(
        default=None,
        ge=0,
        description="Bandwidth limit during window (kbps)",
    )

    # Targets (who this applies to)
    target_groups: list[str] = Field(
        default_factory=list,
        sa_column=Column(ARRAY(SaString), server_default=text("'{}'::text[]")),
        description="RADIUS groups this policy applies to",
    )

    target_users: list[str] = Field(
        default_factory=list,
        sa_column=Column(ARRAY(SaString), server_default=text("'{}'::text[]")),
        description="Specific usernames (if empty, applies to groups)",
    )

    # Priority (lower = higher priority)
    priority: int = Field(
        default=100,
        ge=1,
        description="Priority order (1=highest)",
    )

    # Status
    is_active: bool = Field(default=True, index=True)

    # Audit
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()")),
    )
    updated_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), onupdate=text("now()")),
    )
    created_by: str | None = Field(default=None, max_length=64)

    def is_currently_active(self) -> bool:
        """Check if policy is active at current time."""
        now = datetime.now(UTC)
        current_time = now.time()
        current_day = now.strftime("%A").lower()

        # Check day
        if current_day not in self.days_of_week:
            return False

        # Check time window
        if self.start_time <= self.end_time:
            # Normal window (e.g., 09:00 - 17:00)
            return self.start_time <= current_time <= self.end_time
        else:
            # Overnight window (e.g., 22:00 - 06:00)
            return current_time >= self.start_time or current_time <= self.end_time


class PolicySchedule(SQLModel, table=True):
    """
    Pre-defined schedule templates.

    Common schedules like "Business Hours", "After Hours", etc.
    """

    __tablename__ = "policy_schedules"

    id: int | None = Field(default=None, primary_key=True)

    name: str = Field(max_length=50, unique=True, index=True)
    description: str | None = Field(default=None, max_length=200)

    # Schedule definition (cron-like)
    start_time: time = Field(sa_column=Column(Time, nullable=False))
    end_time: time = Field(sa_column=Column(Time, nullable=False))
    days_of_week: list[str] = Field(
        default_factory=list,
        sa_column=Column(ARRAY(SaString), server_default=text("'{}'::text[]")),
    )

    # Built-in templates
    is_system: bool = Field(default=False, description="System-provided template")

    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()")),
    )
