"""Smoke tests for anomaly-threshold settings in Settings (Req 8.4).

Each new ANOMALY_* attribute is asserted to exist on the settings object and
to carry its documented default value, matching the Rust ANOMALY_* env table.
"""

import os
from pathlib import Path
from unittest import mock

import pytest
from app.core.config import Settings


@pytest.fixture
def base_env():
    """Minimal required env vars so Settings can be instantiated."""
    # [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE  : Supply explicit RabbitMQ test credentials to the isolated settings fixture.
    # REASON  : CNIAP-0155 intentionally makes broker credentials mandatory in every environment.
    # IMPACT  : Anomaly settings regression tests; production configuration is unaffected.
    # REF     : CNIAP-0155
    return {
        "POSTGRES_SERVER": "localhost",
        "POSTGRES_USER": "testuser",
        "POSTGRES_DB": "testdb",
        "POSTGRES_PASSWORD": "testpassword",
        "REDIS_HOST": "localhost",
        "RABBITMQ_HOST": "localhost",
        "RABBITMQ_USER": "testuser",
        "RABBITMQ_PASS": "testpassword",
        "FIRST_SUPERUSER_USERNAME": "admin",
        "FIRST_SUPERUSER_PASSWORD": "adminpassword",
        "FIRST_SUPERUSER_EMAIL": "admin@example.com",
        "SECRET_KEY": "supersecretkey_must_be_very_long_for_validation_32_chars",
        "RADIUS_SECRET": "radius_secret_must_be_16_chars",
    }


@pytest.fixture(autouse=True)
def patch_env_path():
    """Prevent any .env file from influencing the test run."""
    with mock.patch("app.core.config.ENV_PATH", Path("/nonexistent/.env")):
        yield


def test_anomaly_scan_flow_threshold_default(base_env):
    """ANOMALY_SCAN_FLOW_THRESHOLD defaults to 10000."""
    with mock.patch.dict(os.environ, base_env, clear=True):
        s = Settings(_env_file=None)
        assert hasattr(s, "ANOMALY_SCAN_FLOW_THRESHOLD")
        assert s.ANOMALY_SCAN_FLOW_THRESHOLD == 10000


def test_anomaly_scan_window_secs_default(base_env):
    """ANOMALY_SCAN_WINDOW_SECS defaults to 300."""
    with mock.patch.dict(os.environ, base_env, clear=True):
        s = Settings(_env_file=None)
        assert hasattr(s, "ANOMALY_SCAN_WINDOW_SECS")
        assert s.ANOMALY_SCAN_WINDOW_SECS == 300


def test_anomaly_scan_cooldown_secs_default(base_env):
    """ANOMALY_SCAN_COOLDOWN_SECS defaults to 600."""
    with mock.patch.dict(os.environ, base_env, clear=True):
        s = Settings(_env_file=None)
        assert hasattr(s, "ANOMALY_SCAN_COOLDOWN_SECS")
        assert s.ANOMALY_SCAN_COOLDOWN_SECS == 600


def test_anomaly_scan_safe_ports_default(base_env):
    """ANOMALY_SCAN_SAFE_PORTS defaults to the documented port list."""
    with mock.patch.dict(os.environ, base_env, clear=True):
        s = Settings(_env_file=None)
        assert hasattr(s, "ANOMALY_SCAN_SAFE_PORTS")
        assert s.ANOMALY_SCAN_SAFE_PORTS == "80,443,53,8000,8080,8443"


def test_anomaly_rate_burst_min_bytes_default(base_env):
    """ANOMALY_RATE_BURST_MIN_BYTES defaults to 10000000 (10 MB)."""
    with mock.patch.dict(os.environ, base_env, clear=True):
        s = Settings(_env_file=None)
        assert hasattr(s, "ANOMALY_RATE_BURST_MIN_BYTES")
        assert s.ANOMALY_RATE_BURST_MIN_BYTES == 10000000


def test_anomaly_seasonal_min_bytes_default(base_env):
    """ANOMALY_SEASONAL_MIN_BYTES defaults to 5000000 (5 MB)."""
    with mock.patch.dict(os.environ, base_env, clear=True):
        s = Settings(_env_file=None)
        assert hasattr(s, "ANOMALY_SEASONAL_MIN_BYTES")
        assert s.ANOMALY_SEASONAL_MIN_BYTES == 5000000


def test_anomaly_zscore_threshold_default(base_env):
    """ANOMALY_ZSCORE_THRESHOLD defaults to 3.0."""
    with mock.patch.dict(os.environ, base_env, clear=True):
        s = Settings(_env_file=None)
        assert hasattr(s, "ANOMALY_ZSCORE_THRESHOLD")
        assert s.ANOMALY_ZSCORE_THRESHOLD == 3.0


def test_anomaly_seasonal_deviation_threshold_default(base_env):
    """ANOMALY_SEASONAL_DEVIATION_THRESHOLD defaults to 3.0."""
    with mock.patch.dict(os.environ, base_env, clear=True):
        s = Settings(_env_file=None)
        assert hasattr(s, "ANOMALY_SEASONAL_DEVIATION_THRESHOLD")
        assert s.ANOMALY_SEASONAL_DEVIATION_THRESHOLD == 3.0


def test_anomaly_tracker_ttl_secs_default(base_env):
    """ANOMALY_TRACKER_TTL_SECS defaults to 3600."""
    with mock.patch.dict(os.environ, base_env, clear=True):
        s = Settings(_env_file=None)
        assert hasattr(s, "ANOMALY_TRACKER_TTL_SECS")
        assert s.ANOMALY_TRACKER_TTL_SECS == 3600


def test_anomaly_tracker_max_entries_default(base_env):
    """ANOMALY_TRACKER_MAX_ENTRIES defaults to 50000."""
    with mock.patch.dict(os.environ, base_env, clear=True):
        s = Settings(_env_file=None)
        assert hasattr(s, "ANOMALY_TRACKER_MAX_ENTRIES")
        assert s.ANOMALY_TRACKER_MAX_ENTRIES == 50000


def test_anomaly_prune_interval_flows_default(base_env):
    """ANOMALY_PRUNE_INTERVAL_FLOWS defaults to 10000."""
    with mock.patch.dict(os.environ, base_env, clear=True):
        s = Settings(_env_file=None)
        assert hasattr(s, "ANOMALY_PRUNE_INTERVAL_FLOWS")
        assert s.ANOMALY_PRUNE_INTERVAL_FLOWS == 10000


def test_anomaly_severity_scale_base_default(base_env):
    """ANOMALY_SEVERITY_SCALE_BASE defaults to 1.0."""
    with mock.patch.dict(os.environ, base_env, clear=True):
        s = Settings(_env_file=None)
        assert hasattr(s, "ANOMALY_SEVERITY_SCALE_BASE")
        assert s.ANOMALY_SEVERITY_SCALE_BASE == 1.0


def test_anomaly_severity_scale_step_default(base_env):
    """ANOMALY_SEVERITY_SCALE_STEP defaults to 2.0."""
    with mock.patch.dict(os.environ, base_env, clear=True):
        s = Settings(_env_file=None)
        assert hasattr(s, "ANOMALY_SEVERITY_SCALE_STEP")
        assert s.ANOMALY_SEVERITY_SCALE_STEP == 2.0


def test_anomaly_dedup_window_secs_default(base_env):
    """ANOMALY_DEDUP_WINDOW_SECS defaults to 300."""
    with mock.patch.dict(os.environ, base_env, clear=True):
        s = Settings(_env_file=None)
        assert hasattr(s, "ANOMALY_DEDUP_WINDOW_SECS")
        assert s.ANOMALY_DEDUP_WINDOW_SECS == 300


def test_all_anomaly_threshold_defaults_in_one_pass(base_env):
    """All 14 anomaly-threshold attributes exist with documented defaults."""
    with mock.patch.dict(os.environ, base_env, clear=True):
        s = Settings(_env_file=None)

    expected = {
        "ANOMALY_SCAN_FLOW_THRESHOLD": 10000,
        "ANOMALY_SCAN_WINDOW_SECS": 300,
        "ANOMALY_SCAN_COOLDOWN_SECS": 600,
        "ANOMALY_SCAN_SAFE_PORTS": "80,443,53,8000,8080,8443",
        "ANOMALY_RATE_BURST_MIN_BYTES": 10000000,
        "ANOMALY_SEASONAL_MIN_BYTES": 5000000,
        "ANOMALY_ZSCORE_THRESHOLD": 3.0,
        "ANOMALY_SEASONAL_DEVIATION_THRESHOLD": 3.0,
        "ANOMALY_TRACKER_TTL_SECS": 3600,
        "ANOMALY_TRACKER_MAX_ENTRIES": 50000,
        "ANOMALY_PRUNE_INTERVAL_FLOWS": 10000,
        "ANOMALY_SEVERITY_SCALE_BASE": 1.0,
        "ANOMALY_SEVERITY_SCALE_STEP": 2.0,
        "ANOMALY_DEDUP_WINDOW_SECS": 300,
    }

    for attr, default_value in expected.items():
        assert hasattr(s, attr), f"Settings is missing attribute {attr!r}"
        actual = getattr(s, attr)
        assert actual == default_value, (
            f"{attr}: expected default {default_value!r}, got {actual!r}"
        )


def test_anomaly_thresholds_overridable_via_env(base_env):
    """Anomaly threshold settings can be overridden by environment variables."""
    override_env = base_env.copy()
    override_env["ANOMALY_SCAN_FLOW_THRESHOLD"] = "20000"
    override_env["ANOMALY_ZSCORE_THRESHOLD"] = "2.5"
    override_env["ANOMALY_SCAN_SAFE_PORTS"] = "80,443"

    with mock.patch.dict(os.environ, override_env, clear=True):
        s = Settings(_env_file=None)

    assert s.ANOMALY_SCAN_FLOW_THRESHOLD == 20000
    assert s.ANOMALY_ZSCORE_THRESHOLD == 2.5
    assert s.ANOMALY_SCAN_SAFE_PORTS == "80,443"
