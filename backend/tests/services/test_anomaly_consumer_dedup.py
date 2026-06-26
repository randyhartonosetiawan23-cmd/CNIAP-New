# backend/tests/services/test_anomaly_consumer_dedup.py
"""Property 13: Pipeline fingerprint dedup
For any sequence of ingested anomaly messages containing K distinct fingerprints
within the deduplication window, the AI_Pipeline persists exactly K unresolved
AnomalyEvent rows, regardless of how many duplicates arrive.

**Validates: Requirements 10.4, 11.2, 11.3**
"""
from __future__ import annotations

import asyncio
import importlib
import json
import os
import pathlib
import ssl
import string
import sys
import types
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from unittest.mock import AsyncMock, MagicMock, patch

from hypothesis import given, settings
from hypothesis import strategies as st

# ---------------------------------------------------------------------------
# Pre-import bootstrap: must happen before any `app.*` import.
# ---------------------------------------------------------------------------

# 1. Stub ssl.create_default_context so db/session.py doesn't raise on
#    missing cert files (no cert files available outside Docker).
_real_ssl = ssl.create_default_context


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
#    references (e.g. Nas → Site) before any mapper is configured.
#    This mirrors the conftest.py preload_models() function.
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

# ---------------------------------------------------------------------------
# Now safe to import the consumer
# ---------------------------------------------------------------------------
from app.domains.ai.services.anomaly_consumer import (
    AnomalyConsumer,
    flush_anomaly_batch,
    _anomaly_batch,
)  # noqa: E402

# Restore real ssl after all imports
ssl.create_default_context = _real_ssl


# ---------------------------------------------------------------------------
# Strategies
# ---------------------------------------------------------------------------

_fp_strategy = st.text(
    min_size=8,
    max_size=64,
    alphabet=string.ascii_letters + string.digits,
)

_fingerprints_strategy = st.lists(
    _fp_strategy,
    min_size=1,
    max_size=10,
    unique=True,
)

# Extra duplicate copies per fingerprint (0 = only the first, no extra dups)
_extra_copies_strategy = st.lists(
    st.integers(min_value=0, max_value=4),
    min_size=1,
    max_size=10,
)


def _build_payloads(fingerprints: list[str], extra_copies: list[int]) -> list[dict]:
    """Build a flat list of message payloads.

    Each fingerprint appears (1 + extra_copies[i]) times. Ordering interleaves
    originals then duplicates so the dedup window is exercised.
    """
    payloads: list[dict] = []
    for i, fp in enumerate(fingerprints):
        n_extra = extra_copies[i] if i < len(extra_copies) else 0
        for _ in range(1 + n_extra):
            payloads.append(
                {
                    "fingerprint": fp,
                    "anomaly_type": "ScanPattern",
                    "src_ip": "10.0.0.1",
                    "description": "test anomaly",
                    "severity": 3,
                    "bytes": 1_024,
                    "event_id": f"evt-{fp[:8]}",
                }
            )
    return payloads


# ---------------------------------------------------------------------------
# Mock session factory
# ---------------------------------------------------------------------------


def _make_mock_session(fingerprints: list[str]) -> MagicMock:
    """Return a mock async session that simulates the dedup SELECT query.

    The dedup query in _process_message is:
        select(AnomalyEvent).where(
            AnomalyEvent.fingerprint == fp, ...
        )
    Its compiled params contain {'fingerprint_1': <fp_value>, ...}.

    * First call for a fingerprint  → scalar_one_or_none() = None  → INSERT
    * Subsequent calls              → scalar_one_or_none() = truthy → SKIP
    """
    seen: set[str] = set()

    def _execute_side_effect(stmt):
        # Extract fingerprint from the compiled query parameters
        try:
            params = stmt.compile().params
            matched_fp: str | None = params.get("fingerprint_1")
        except Exception:
            # Fallback: stringify and scan for known fingerprints
            stmt_str = str(stmt)
            matched_fp = next((fp for fp in fingerprints if fp in stmt_str), None)

        mock_result = MagicMock()
        if matched_fp is None or matched_fp not in seen:
            mock_result.scalar_one_or_none.return_value = None
            if matched_fp is not None:
                seen.add(matched_fp)
        else:
            mock_result.scalar_one_or_none.return_value = MagicMock()

        return AsyncMock(return_value=mock_result)()

    session = MagicMock()
    session.execute = MagicMock(side_effect=_execute_side_effect)
    session.add = MagicMock()
    session.commit = AsyncMock()
    session.rollback = AsyncMock()
    return session


# ---------------------------------------------------------------------------
# Property test
# ---------------------------------------------------------------------------


@given(
    fingerprints=_fingerprints_strategy,
    extra_copies=_extra_copies_strategy,
)
@settings(max_examples=100, deadline=None, database=None)
def test_fingerprint_dedup_persists_exactly_k_rows(
    fingerprints: list[str],
    extra_copies: list[int],
) -> None:
    """Property 13: Pipeline fingerprint dedup.

    For any sequence of anomaly messages containing K distinct fingerprints,
    session.add() is called exactly K times — one persist per unique fingerprint.

    **Validates: Requirements 10.4, 11.2, 11.3**
    """
    _anomaly_batch.clear()
    k = len(fingerprints)
    payloads = _build_payloads(fingerprints, extra_copies)

    mock_session = _make_mock_session(fingerprints)

    # Mock report returned by the forensic engine
    mock_report = MagicMock()
    mock_report.incident_id = "test-incident-id"
    mock_report.timestamp = datetime.now(UTC)
    mock_report.severity.level.value = "medium"
    mock_report.severity.confidence = 0.8
    mock_report.summary = "test summary"
    mock_report.narrative = "test narrative"
    mock_report.actions = []

    mock_forensic_engine = MagicMock()
    mock_forensic_engine.analyze.return_value = mock_report

    mock_action_executor = MagicMock()
    mock_action_executor.execute_actions = AsyncMock(return_value=0)

    @asynccontextmanager
    async def _mock_get_async_session():
        yield mock_session

    async def _run_all_messages() -> None:
        consumer = AnomalyConsumer.__new__(AnomalyConsumer)
        consumer.forensic_engine = mock_forensic_engine

        for payload in payloads:
            body = json.dumps(payload).encode()
            await consumer._process_message(body)

    with (
        patch(
            "app.domains.ai.services.anomaly_consumer.get_async_session",
            _mock_get_async_session,
        ),
        patch(
            "app.domains.ai.services.anomaly_consumer.notify_alert",
            new_callable=AsyncMock,
        ),
        # Patch the module-level singleton used inside _process_message's
        # deferred import: `from app.domains.ai.services.action_executor import action_executor`
        patch(
            "app.domains.ai.services.action_executor.action_executor",
            mock_action_executor,
        ),
    ):
        # Also patch at the consumer module level in case it's already imported
        import app.domains.ai.services.action_executor as _ae_mod
        _orig_ae = _ae_mod.action_executor
        _ae_mod.action_executor = mock_action_executor
        try:
            asyncio.run(_run_all_messages())
            asyncio.run(flush_anomaly_batch())
        finally:
            _anomaly_batch.clear()
            _ae_mod.action_executor = _orig_ae

    # Core assertion: exactly K inserts, one per distinct fingerprint
    assert mock_session.add.call_count == k, (
        f"Expected session.add() called {k} times (one per distinct fingerprint), "
        f"but it was called {mock_session.add.call_count} times. "
        f"Fingerprints: {fingerprints}, total payloads sent: {len(payloads)}"
    )
