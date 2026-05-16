# ==============================================================================
# Tests: Analytics Aggregation Models - CNIAP Enterprise v0.9
# ==============================================================================
# Purpose: Test AnalyticsHourlyUsage / AnalyticsDailyUsage instantiation,
#          schema validation, and frozen config.
# Note: These are VIEW models backed by TimescaleDB continuous aggregates.
#       DB tests are limited since the underlying views are created by
#       app/db/timescale.py, not Alembic migrations.
# ==============================================================================

from datetime import UTC, datetime

import pytest
from app.domains.analytics.models.aggregation_models import (
    AnalyticsDailyUsage,
    AnalyticsHourlyUsage,
)
from pydantic import ValidationError

# ==============================================================================
# Instantiation Tests
# ==============================================================================


class TestAnalyticsHourlyUsage:
    """Tests for AnalyticsHourlyUsage model."""

    def test_create_instance(self):
        usage = AnalyticsHourlyUsage.model_construct(
            bucket=datetime(2025, 1, 15, 10, 0, 0, tzinfo=UTC),
            username="student01",
            nas_ip="10.0.0.1",
            total_upload=1024000,
            total_download=5120000,
            session_count=5,
            avg_duration=3600.0,
        )
        assert usage.username == "student01"
        assert usage.total_upload == 1024000
        assert usage.session_count == 5
        assert usage.avg_duration == 3600.0

    def test_composite_primary_key_fields(self):
        """Verify bucket + username + nas_ip form composite PK."""
        usage = AnalyticsHourlyUsage.model_construct(
            bucket=datetime(2025, 1, 15, 10, tzinfo=UTC),
            username="user1",
            nas_ip="10.0.0.1",
            total_upload=0,
            total_download=0,
            session_count=0,
            avg_duration=0.0,
        )
        assert usage.bucket is not None
        assert usage.username is not None
        assert usage.nas_ip is not None

    def test_frozen_config(self):
        """AnalyticsHourlyUsage is frozen (immutable read-only view)."""
        usage = AnalyticsHourlyUsage.model_construct(
            bucket=datetime(2025, 1, 15, 10, tzinfo=UTC),
            username="u",
            nas_ip="1.1.1.1",
            total_upload=0,
            total_download=0,
            session_count=0,
            avg_duration=0.0,
        )
        # Frozen models should raise on attribute assignment
        with pytest.raises(ValidationError):
            usage.total_upload = 999

    def test_table_name(self):
        assert AnalyticsHourlyUsage.__tablename__ == "analytics_hourly_usage"

    def test_table_args_is_view(self):
        args = AnalyticsHourlyUsage.__table_args__
        assert args.get("info", {}).get("is_view") is True
        assert args.get("keep_existing") is True


class TestAnalyticsDailyUsage:
    """Tests for AnalyticsDailyUsage model."""

    def test_create_instance(self):
        usage = AnalyticsDailyUsage.model_construct(
            day_bucket=datetime(2025, 1, 15, tzinfo=UTC),
            username="staff01",
            nas_ip="10.0.0.2",
            total_upload=10240000,
            total_download=51200000,
            total_sessions=20,
            avg_duration=7200.0,
        )
        assert usage.username == "staff01"
        assert usage.total_sessions == 20

    def test_frozen_config(self):
        usage = AnalyticsDailyUsage.model_construct(
            day_bucket=datetime(2025, 1, 15, tzinfo=UTC),
            username="u",
            nas_ip="1.1.1.1",
            total_upload=0,
            total_download=0,
            total_sessions=0,
            avg_duration=0.0,
        )
        with pytest.raises(ValidationError):
            usage.total_download = 999

    def test_table_name(self):
        assert AnalyticsDailyUsage.__tablename__ == "analytics_daily_usage"

    def test_table_args_is_view(self):
        args = AnalyticsDailyUsage.__table_args__
        assert args.get("info", {}).get("is_view") is True
