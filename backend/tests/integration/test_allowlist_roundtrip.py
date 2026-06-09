"""Integration test for the allow-list feedback round trip.

Tests the full path: operator resolves anomaly as false-positive →
feedback is recorded → IP reaches allow-list threshold → IP appears
in allow-list query results.

Validates: Requirements 14.3, 14.4 (Property 16 end-to-end)
"""
from __future__ import annotations

import importlib
import os
import pathlib
import ssl
import sys
import types
from datetime import UTC, datetime
from unittest.mock import AsyncMock, MagicMock

import pytest

# ---------------------------------------------------------------------------
# Pre-import bootstrap (required for --noconftest runs)
# ---------------------------------------------------------------------------

# 1. Stub ssl.create_default_context so db/session.py doesn't raise on
#    missing cert files when not inside Docker.
_real_ssl_create = ssl.create_default_context


def _stub_ssl(*args, **kwargs):
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    return ctx


ssl.create_default_context = _stub_ssl

# 2. Minimal env vars so pydantic-settings can build the Settings object
_ENV: dict[str, str] = {
    "POSTGRES_USER": "test",
    "POSTGRES_PASSWORD": "test",
    "POSTGRES_SERVER": "localhost",
    "POSTGRES_DB": "test_db",
    "POSTGRES_SSL_MODE": "disable",
    "SECRET_KEY": "test_secret_key_for_pytest_only_not_for_production_min_32",
    "JWT_SECRET_KEY": "test_jwt_secret_for_pytest_only_minimum_length_32chars",
    "RADIUS_SECRET": "test_radius_secret_minimum_16_chars",
    "ENCRYPTION_KEY": "c80d519b6fd0cfb18b9285e0caff7d26bfa1f95a665bd84e0fc7378c3bbf0476",
    "AES_KEY_PII": "a8d80513f891d3e553f53e9c2e2f1eb43f03c1dcb24ca0ddf6126a4aa79be80b",
    "PORTAL_HMAC_SECRET": "test_portal_hmac_secret_change_in_prod",
    "FIRST_SUPERUSER_USERNAME": "test_admin",
    "FIRST_SUPERUSER_EMAIL": "test_admin@campus.nms",
    "FIRST_SUPERUSER_PASSWORD": "Test@Admin123!",
    "INTERNAL_API_KEY": "test_internal_api_key",
    "ENVIRONMENT": "testing",
    "REDIS_HOST": "localhost",
    "REDIS_PORT": "6379",
    "REDIS_PASSWORD": "test",
    "REDIS_SSL": "false",
    "REDIS_CERT_DIR": "/tmp",
    "RABBITMQ_HOST": "localhost",
    "RABBITMQ_USER": "test",
    "RABBITMQ_PASS": "test",
    "RABBITMQ_SSL": "false",
    "RABBITMQ_PORT": "5672",
    "BACKEND_CORS_ORIGINS": '["http://localhost:3000"]',
    "TRUSTED_HOSTS": '["localhost","127.0.0.1"]',
    "ALLOWED_IP_RANGES": "[]",
    "BLOCKED_IP_RANGES": "[]",
    "RUST_ENGINE_URL": "http://localhost:8090",
    "GO_ENGINE_URL": "http://localhost:8091",
    "LOG_STRUCTURED": "false",
}
for _k, _v in _ENV.items():
    os.environ.setdefault(_k, _v)

# 3. Stub aiosmtplib (not installed outside Docker)
if "aiosmtplib" not in sys.modules:
    sys.modules["aiosmtplib"] = MagicMock()

# 4. Stub fastapi_limiter
if "fastapi_limiter" not in sys.modules:
    _lm = types.ModuleType("fastapi_limiter")
    _dm = types.ModuleType("fastapi_limiter.depends")

    class _MockRateLimiter:
        def __init__(self, times=1, seconds=1, **kwargs):
            pass

        async def __call__(self):
            return True

    _dm.RateLimiter = _MockRateLimiter
    _lm.depends = _dm
    _lm.FastAPILimiter = MagicMock()
    _lm.FastAPILimiter.redis = AsyncMock()
    sys.modules["fastapi_limiter"] = _lm
    sys.modules["fastapi_limiter.depends"] = _dm

# 5. SQLModel Python-3.14 issubclass safety patch
def _patch_sqlmodel_issubclass() -> None:
    import builtins
    import types as _types
    from typing import ForwardRef

    try:
        import sqlmodel.main

        _orig = builtins.issubclass

        def _safe(cls, classinfo):
            if isinstance(cls, (ForwardRef, _types.UnionType)):
                return False
            try:
                return _orig(cls, classinfo)
            except TypeError:
                return False

        sqlmodel.main.issubclass = _safe
    except Exception:
        pass


_patch_sqlmodel_issubclass()

# 6. Preload ALL domain models so SQLAlchemy can resolve all FK/relationship
#    references before any mapper is configured.
def _preload_models() -> None:
    base = pathlib.Path(__file__).resolve().parents[2] / "app" / "domains"
    if not base.exists():
        return
    for domain in sorted(base.iterdir()):
        if not domain.is_dir():
            continue
        models_dir = domain / "models"
        if not models_dir.exists():
            continue
        for model_file in models_dir.glob("*.py"):
            if model_file.name == "__init__.py":
                continue
            module_name = f"app.domains.{domain.name}.models.{model_file.stem}"
            try:
                importlib.import_module(module_name)
            except Exception:
                pass  # Non-critical; skip unresolvable models silently


_preload_models()

# Restore real ssl after all imports are done
ssl.create_default_context = _real_ssl_create

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _make_feedback_session(feedback_store: dict[str, dict], source_ip: str):
    """Build a mock async SQLAlchemy session backed by an in-memory dict.

    The session simulates:
    - ``execute(SELECT ...)`` → returns the current record (or None)
    - ``add(obj)`` → writes/updates ``feedback_store[source_ip]``

    The *same* MagicMock object is returned for the "existing" record on every
    call to ``scalar_one_or_none``.  This is important because
    ``_record_false_positive_feedback`` mutates the returned object in-place
    (``feedback.false_positive_count += 1``, ``feedback.allow_listed = True``)
    and then calls ``session.add(feedback)`` again.  We therefore hold one
    persistent ``fb_mock`` per IP so in-place mutations are reflected.
    """
    # Hold a single mutable mock representing the persisted ORM row.
    fb_mock: MagicMock | None = None

    async def mock_execute(stmt):  # noqa: ANN001 – test helper
        nonlocal fb_mock
        result = MagicMock()
        existing = feedback_store.get(source_ip)
        if existing is not None:
            # Build (or reuse) a MagicMock that mirrors the current store state.
            if fb_mock is None:
                fb_mock = MagicMock()
            # Keep the mock in sync with the store on every query.
            fb_mock.source_ip = existing["source_ip"]
            fb_mock.false_positive_count = existing["false_positive_count"]
            fb_mock.allow_listed = existing["allow_listed"]
            result.scalar_one_or_none.return_value = fb_mock
        else:
            result.scalar_one_or_none.return_value = None
        return result

    def mock_add(obj):  # noqa: ANN001 – test helper
        nonlocal fb_mock
        # Persist the ORM object's current attribute values into the store.
        feedback_store[source_ip] = {
            "source_ip": obj.source_ip,
            "false_positive_count": obj.false_positive_count,
            "allow_listed": obj.allow_listed,
        }
        # Keep fb_mock pointing at this same object for future mutations.
        if fb_mock is None:
            fb_mock = obj

    mock_session = AsyncMock()
    mock_session.execute = AsyncMock(side_effect=mock_execute)
    mock_session.add = MagicMock(side_effect=mock_add)
    return mock_session


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_allowlist_roundtrip_three_reports():
    """Full round trip: 3 false-positive reports → IP is allow-listed.

    Simulates:
    1. Python writes feedback (3× for same IP via _record_false_positive_feedback)
    2. IP reaches allow-list threshold (count >= 3 → allow_listed=True)
    3. The allow-list query returns the IP

    Validates: Requirements 14.3, 14.4
    """
    from app.domains.ai.router import _record_false_positive_feedback

    source_ip = "10.100.0.251"  # Known false-positive server
    feedback_store: dict[str, dict] = {}
    mock_session = _make_feedback_session(feedback_store, source_ip)

    # Report 1: creates new record
    await _record_false_positive_feedback(mock_session, source_ip)
    assert feedback_store[source_ip]["false_positive_count"] == 1
    assert feedback_store[source_ip]["allow_listed"] is False

    # Report 2: increments count (still below threshold)
    await _record_false_positive_feedback(mock_session, source_ip)
    assert feedback_store[source_ip]["false_positive_count"] == 2
    assert feedback_store[source_ip]["allow_listed"] is False

    # Report 3: reaches threshold → allow_listed = True
    await _record_false_positive_feedback(mock_session, source_ip)
    assert feedback_store[source_ip]["false_positive_count"] == 3
    assert feedback_store[source_ip]["allow_listed"] is True, (
        f"After 3 false-positive reports, {source_ip} must be allow-listed"
    )

    # Step 3: Simulate the allow-list query (what the Rust engine polls).
    # Returns IPs where allow_listed=True.
    allow_listed_ips = [
        ip for ip, data in feedback_store.items() if data["allow_listed"]
    ]

    assert source_ip in allow_listed_ips, (
        f"IP {source_ip} must appear in allow-list query after threshold reached"
    )


@pytest.mark.asyncio
async def test_allowlist_roundtrip_below_threshold():
    """Two reports do NOT trigger allow-listing (threshold is 3).

    Validates: Requirement 14.3 (threshold-based allow-listing)
    """
    from app.domains.ai.router import _record_false_positive_feedback

    source_ip = "10.100.0.252"
    feedback_store: dict[str, dict] = {}
    mock_session = _make_feedback_session(feedback_store, source_ip)

    # Only 2 reports — below the threshold of 3
    await _record_false_positive_feedback(mock_session, source_ip)
    await _record_false_positive_feedback(mock_session, source_ip)

    assert feedback_store[source_ip]["false_positive_count"] == 2
    assert feedback_store[source_ip]["allow_listed"] is False, (
        f"IP {source_ip} must NOT be allow-listed after only 2 reports (threshold is 3)"
    )

    # IP must NOT appear in allow-list query
    allow_listed_ips = [
        ip for ip, data in feedback_store.items() if data["allow_listed"]
    ]
    assert source_ip not in allow_listed_ips


@pytest.mark.asyncio
async def test_allowlist_roundtrip_multiple_ips_independent():
    """Multiple IPs are tracked independently.

    IP A reaches threshold (3 reports) → allow-listed.
    IP B only has 1 report → not allow-listed.

    Validates: Requirements 14.3, 14.4
    """
    from app.domains.ai.router import _record_false_positive_feedback

    ip_a = "10.100.0.10"
    ip_b = "10.100.0.20"

    store_a: dict[str, dict] = {}
    store_b: dict[str, dict] = {}
    session_a = _make_feedback_session(store_a, ip_a)
    session_b = _make_feedback_session(store_b, ip_b)

    # IP A gets 3 reports
    for _ in range(3):
        await _record_false_positive_feedback(session_a, ip_a)

    # IP B gets 1 report
    await _record_false_positive_feedback(session_b, ip_b)

    assert store_a[ip_a]["allow_listed"] is True, (
        f"IP A ({ip_a}) should be allow-listed after 3 reports"
    )
    assert store_b[ip_b]["allow_listed"] is False, (
        f"IP B ({ip_b}) should NOT be allow-listed after only 1 report"
    )

    # Simulate the allow-list endpoint query across both stores
    combined_store = {**store_a, **store_b}
    allow_listed_ips = [ip for ip, data in combined_store.items() if data["allow_listed"]]

    assert ip_a in allow_listed_ips
    assert ip_b not in allow_listed_ips


@pytest.mark.asyncio
async def test_allowlist_roundtrip_exactly_at_threshold():
    """Exactly 3 reports (the threshold value) must set allow_listed=True.

    The threshold check in _record_false_positive_feedback uses >=, so count==3
    must trigger allow-listing.

    Validates: Requirement 14.3
    """
    from app.domains.ai.router import _record_false_positive_feedback

    source_ip = "10.100.0.253"
    feedback_store: dict[str, dict] = {}
    mock_session = _make_feedback_session(feedback_store, source_ip)

    for _ in range(3):
        await _record_false_positive_feedback(mock_session, source_ip)

    assert feedback_store[source_ip]["false_positive_count"] == 3
    assert feedback_store[source_ip]["allow_listed"] is True, (
        "Exactly 3 reports (== threshold) must set allow_listed=True"
    )
