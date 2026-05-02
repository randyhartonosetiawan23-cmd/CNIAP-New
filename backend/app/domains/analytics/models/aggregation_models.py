"""Analytics Models - CNIAP Enterprise v0.9
-----------------------------------
Purpose: Define Blueprints for TimescaleDB Continuous Aggregates.
         Upholds "Model is Truth" principle.

These models map to the Materialized Views created by app/db/timescale.py.
"""

from typing import TYPE_CHECKING

from pydantic import ConfigDict
from sqlalchemy import Column, DateTime
from sqlalchemy.dialects.postgresql import INET
from sqlmodel import Field, SQLModel

if TYPE_CHECKING:
    from datetime import datetime


class AnalyticsHourlyUsage(SQLModel, table=True):
    """[VIEW] Hourly Aggregation of Usage Data (Warm Tier).
    Maps to continuous aggregate: analytics_hourly_usage
    Created by app/db/timescale.py, NOT by Alembic.
    """

    __tablename__ = "analytics_hourly_usage"
    __table_args__ = {
        "info": {"is_view": True},
        "keep_existing": True,  # Don't overwrite if already exists (e.g. as continuous aggregate)
    }

    # Calculated bucket time
    bucket: datetime = Field(
        sa_column=Column(DateTime(timezone=True), primary_key=True),
    )

    username: str = Field(primary_key=True)
    nas_ip: str = Field(sa_column=Column(INET, primary_key=True))

    total_upload: int = Field()
    total_download: int = Field()
    session_count: int = Field()
    avg_duration: float = Field()

    model_config = ConfigDict(frozen=True)


class AnalyticsDailyUsage(SQLModel, table=True):
    """[VIEW] Daily Aggregation of Usage Data (Cold Tier).
    Maps to continuous aggregate: analytics_daily_usage
    Created by app/db/timescale.py, NOT by Alembic.
    """

    __tablename__ = "analytics_daily_usage"
    __table_args__ = {
        "info": {"is_view": True},
        "keep_existing": True,
    }

    day_bucket: datetime = Field(
        sa_column=Column(DateTime(timezone=True), primary_key=True),
    )

    username: str = Field(primary_key=True)
    nas_ip: str = Field(sa_column=Column(INET, primary_key=True))

    total_upload: int = Field()
    total_download: int = Field()
    total_sessions: int = Field()
    avg_duration: float = Field()

    model_config = ConfigDict(frozen=True)

