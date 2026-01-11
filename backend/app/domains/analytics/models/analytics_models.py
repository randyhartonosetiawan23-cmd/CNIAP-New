"""
Analytics Models - Campus NMS vNext
-----------------------------------
Purpose: Define Blueprints for TimescaleDB Continuous Aggregates.
         Upholds "Model is Truth" principle.

These models map to the Materialized Views created by app/db/timescale.py.
"""

from datetime import datetime

from sqlalchemy import Column, DateTime
from sqlmodel import Field, SQLModel


class AnalyticsHourlyUsage(SQLModel, table=True):
    """
    [VIEW] Hourly Aggregation of Usage Data (Warm Tier).
    Maps to materialized view: analytics_hourly_usage
    """

    __tablename__ = "analytics_hourly_usage"
    __table_args__ = {
        "info": {"is_view": True}
    }  # Marker for Alembic to ignore creation if needed

    # Calculated bucket time
    bucket: datetime = Field(
        sa_column=Column(DateTime(timezone=True), primary_key=True)
    )

    username: str = Field(primary_key=True)
    nas_ip: str = Field(primary_key=True)

    total_upload: int = Field()
    total_download: int = Field()
    session_count: int = Field()
    avg_duration: float = Field()

    class Config:
        # Immutable view
        frozen = True


class AnalyticsDailyUsage(SQLModel, table=True):
    """
    [VIEW] Daily Aggregation of Usage Data (Cold Tier).
    Maps to materialized view: analytics_daily_usage
    """

    __tablename__ = "analytics_daily_usage"
    __table_args__ = {"info": {"is_view": True}}

    day_bucket: datetime = Field(
        sa_column=Column(DateTime(timezone=True), primary_key=True)
    )

    username: str = Field(primary_key=True)
    nas_ip: str = Field(primary_key=True)

    total_upload: int = Field()
    total_download: int = Field()
    total_sessions: int = Field()
    avg_duration: float = Field()

    class Config:
        frozen = True
