"""
Tests for radius_qos.py — RadiusBandwidthProfile model.
Covers get_mikrotik_rate_limit_string() in simple and advanced modes.
"""

import pytest
from app.domains.radius.models.radius_qos import RadiusBandwidthProfile


class TestRadiusBandwidthProfileBasic:
    """Tests for basic (no burst) rate limit string generation."""

    def test_simple_rate_limit_megabit(self):
        """Test that 1Mbps renders as '1M/1M'."""
        profile = RadiusBandwidthProfile(
            name="basic-1m",
            upload_limit=1_000_000,
            download_limit=1_000_000,
        )
        result = profile.get_mikrotik_rate_limit_string()
        assert result == "1M/1M"

    def test_simple_rate_limit_kilobit(self):
        """Test that 512kbps renders as '512k/512k'."""
        profile = RadiusBandwidthProfile(
            name="basic-512k",
            upload_limit=512_000,
            download_limit=512_000,
        )
        result = profile.get_mikrotik_rate_limit_string()
        assert result == "512k/512k"

    def test_simple_rate_limit_raw_bps(self):
        """Test raw bps value (not divisible by 1000)."""
        profile = RadiusBandwidthProfile(
            name="basic-raw",
            upload_limit=999,
            download_limit=1234,
        )
        result = profile.get_mikrotik_rate_limit_string()
        assert result == "999/1234"

    def test_asymmetric_limits(self):
        """Test asymmetric upload/download (e.g. 2M up / 10M down)."""
        profile = RadiusBandwidthProfile(
            name="asymmetric",
            upload_limit=2_000_000,
            download_limit=10_000_000,
        )
        result = profile.get_mikrotik_rate_limit_string()
        assert result == "2M/10M"


class TestRadiusBandwidthProfileAdvanced:
    """Tests for full advanced rate limit string with burst params."""

    def test_full_advanced_rate_limit(self):
        """Test full Mikrotik rate string with all parameters."""
        profile = RadiusBandwidthProfile(
            name="advanced",
            upload_limit=2_000_000,
            download_limit=10_000_000,
            upload_burst_limit=4_000_000,
            download_burst_limit=20_000_000,
            upload_burst_threshold=1_000_000,
            download_burst_threshold=5_000_000,
            upload_burst_time=10,
            download_burst_time=10,
            priority=4,
            upload_min_limit=500_000,
            download_min_limit=2_000_000,
        )
        result = profile.get_mikrotik_rate_limit_string()
        # Should be space-separated format
        parts = result.split(" ")
        assert len(parts) == 6
        assert parts[0] == "2M/10M"   # base
        assert parts[1] == "4M/20M"   # burst
        assert parts[2] == "1M/5M"    # threshold
        assert parts[3] == "10/10"    # time
        assert parts[4] == "4"        # priority
        assert parts[5] == "500k/2M"  # min limit

    def test_priority_triggers_advanced_mode(self):
        """Non-default priority alone should trigger advanced format."""
        profile = RadiusBandwidthProfile(
            name="prio-only",
            upload_limit=1_000_000,
            download_limit=1_000_000,
            priority=1,
        )
        result = profile.get_mikrotik_rate_limit_string()
        parts = result.split(" ")
        assert len(parts) == 6
        assert parts[4] == "1"

    def test_burst_without_threshold_uses_base(self):
        """When burst threshold is None, it should default to base rate."""
        profile = RadiusBandwidthProfile(
            name="burst-no-threshold",
            upload_limit=2_000_000,
            download_limit=10_000_000,
            upload_burst_limit=4_000_000,
            download_burst_limit=20_000_000,
        )
        result = profile.get_mikrotik_rate_limit_string()
        parts = result.split(" ")
        # threshold falls back to base rate
        assert parts[2] == "2M/10M"

    def test_min_limit_zero_fallback(self):
        """When min limits are None, they should show as 0/0."""
        profile = RadiusBandwidthProfile(
            name="no-min",
            upload_limit=1_000_000,
            download_limit=1_000_000,
            priority=2,  # triggers advanced mode
        )
        result = profile.get_mikrotik_rate_limit_string()
        parts = result.split(" ")
        assert parts[5] == "0/0"


class TestRadiusBandwidthProfileFields:
    """Tests for model field defaults and constraints."""

    def test_default_priority_is_8(self):
        profile = RadiusBandwidthProfile(
            name="default-prio",
            upload_limit=1_000_000,
            download_limit=1_000_000,
        )
        assert profile.priority == 8

    def test_optional_fields_default_to_none(self):
        profile = RadiusBandwidthProfile(
            name="minimal",
            upload_limit=1_000_000,
            download_limit=1_000_000,
        )
        assert profile.upload_burst_limit is None
        assert profile.download_burst_limit is None
        assert profile.upload_burst_threshold is None
        assert profile.created_by is None
