# backend/tests/domains/observability/services/test_zabbix_alert_consumer.py
"""Regression tests for Zabbix Alert Consumer contract normalization.

Validates that the consumer correctly handles:
1. Go Engine envelope format (payload.alerts with event_id)
2. Bare/legacy payload format (root-level alerts with eventid)
3. Severity as int, string, and enum
4. Deduplication by external_id
5. Empty/malformed messages without crashing
6. WebSocket notification receives correct severity int

Root cause: Go Engine publishes wrapped envelopes:
    {"message_id": ..., "payload": {"alerts": [{"event_id": "12345", ...}]}}
But consumer expected bare:
    {"alerts": [{"eventid": "12345", ...}]}
"""

from __future__ import annotations

import asyncio
import importlib
import json
import os
import pathlib
import ssl
import sys
import types
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

# ---------------------------------------------------------------------------
# Pre-import bootstrap (same pattern as anomaly_consumer_dedup test)
# ---------------------------------------------------------------------------

_real_ssl = ssl.create_default_context


def _stub_ssl(*args, **kwargs):
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    return ctx


ssl.create_default_context = _stub_ssl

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

if "aiosmtplib" not in sys.modules:
    sys.modules["aiosmtplib"] = MagicMock()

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


def _preload_models() -> None:
    base = pathlib.Path(__file__).resolve().parents[3] / "app" / "domains"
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
                pass


_preload_models()

# ---------------------------------------------------------------------------
# Now safe to import the consumer helpers and model types
# ---------------------------------------------------------------------------
from app.domains.observability.models.monitoring_model import (
    AlertSeverity,
    AlertSource,
    AlertStatus,
)
from app.domains.observability.services.zabbix_alert_consumer import (
    SEVERITY_TO_INT,
    ZABBIX_SEVERITY_MAP,
    _extract_event_id,
    _extract_hostname,
    _extract_description,
    _unwrap_envelope,
)

ssl.create_default_context = _real_ssl


# ---------------------------------------------------------------------------
# Unit tests for normalization helpers
# ---------------------------------------------------------------------------


class TestUnwrapEnvelope:
    """Tests for _unwrap_envelope: correctly unwraps Go Engine envelope."""

    def test_go_engine_envelope(self):
        """Go Engine wraps in {message_id, source, payload: {alerts, timestamp}}."""
        body = {
            "message_id": "msg-123",
            "source": "go_engine",
            "destination": "fastapi",
            "message_type": "ZabbixAlerts",
            "timestamp": "2026-07-11T10:00:00Z",
            "payload": {
                "alerts": [{"event_id": "100", "name": "Test"}],
                "timestamp": "2026-07-11T09:59:00Z",
            },
        }
        inner, ts = _unwrap_envelope(body)
        assert "alerts" in inner
        assert len(inner["alerts"]) == 1
        assert inner["alerts"][0]["event_id"] == "100"
        # Prefer outer timestamp
        assert ts == "2026-07-11T10:00:00Z"

    def test_bare_payload_no_envelope(self):
        """Legacy format: {alerts: [...], timestamp: ...} at root."""
        body = {
            "alerts": [{"eventid": "200", "name": "Legacy Alert"}],
            "timestamp": "2026-07-11T08:00:00Z",
        }
        inner, ts = _unwrap_envelope(body)
        assert len(inner["alerts"]) == 1
        assert inner["alerts"][0]["eventid"] == "200"
        assert ts == "2026-07-11T08:00:00Z"

    def test_empty_payload(self):
        """No alerts key at all."""
        inner, ts = _unwrap_envelope({"message_id": "abc"})
        assert inner.get("alerts", []) == []

    def test_envelope_without_inner_timestamp(self):
        """Envelope with no inner timestamp falls back to outer."""
        body = {
            "message_id": "x",
            "timestamp": "2026-01-01T00:00:00Z",
            "payload": {"alerts": []},
        }
        inner, ts = _unwrap_envelope(body)
        assert ts == "2026-01-01T00:00:00Z"


class TestExtractEventId:
    """Tests for _extract_event_id: accepts both event_id and eventid."""

    def test_go_event_id(self):
        assert _extract_event_id({"event_id": "12345"}) == "12345"

    def test_legacy_eventid(self):
        assert _extract_event_id({"eventid": "67890"}) == "67890"

    def test_both_present_prefers_event_id(self):
        assert _extract_event_id({"event_id": "111", "eventid": "222"}) == "111"

    def test_neither_returns_empty(self):
        assert _extract_event_id({"name": "no id"}) == ""

    def test_numeric_coercion(self):
        assert _extract_event_id({"event_id": 99999}) == "99999"


class TestExtractHostname:
    """Tests for _extract_hostname: accepts host, hostname, name."""

    def test_host_field(self):
        assert _extract_hostname({"host": "NAS-1"}) == "NAS-1"

    def test_hostname_field(self):
        assert _extract_hostname({"hostname": "Switch-2"}) == "Switch-2"

    def test_name_fallback(self):
        assert _extract_hostname({"name": "AP-3"}) == "AP-3"

    def test_unknown_fallback(self):
        assert _extract_hostname({}) == "unknown"


class TestExtractDescription:
    """Tests for _extract_description: accepts name, description."""

    def test_name_field(self):
        assert _extract_description({"name": "High CPU"}) == "High CPU"

    def test_description_field(self):
        assert _extract_description({"description": "Disk full"}) == "Disk full"

    def test_name_preferred(self):
        assert _extract_description({"name": "A", "description": "B"}) == "A"

    def test_default_fallback(self):
        assert _extract_description({}) == "Zabbix Alert"


class TestSeverityMapping:
    """Tests for ZABBIX_SEVERITY_MAP and SEVERITY_TO_INT."""

    def test_numeric_string_severities(self):
        assert ZABBIX_SEVERITY_MAP["0"] == AlertSeverity.INFO
        assert ZABBIX_SEVERITY_MAP["1"] == AlertSeverity.INFO
        assert ZABBIX_SEVERITY_MAP["2"] == AlertSeverity.WARNING
        assert ZABBIX_SEVERITY_MAP["3"] == AlertSeverity.MEDIUM
        assert ZABBIX_SEVERITY_MAP["4"] == AlertSeverity.HIGH
        assert ZABBIX_SEVERITY_MAP["5"] == AlertSeverity.CRITICAL

    def test_string_severities(self):
        assert ZABBIX_SEVERITY_MAP["info"] == AlertSeverity.INFO
        assert ZABBIX_SEVERITY_MAP["warning"] == AlertSeverity.WARNING
        assert ZABBIX_SEVERITY_MAP["high"] == AlertSeverity.HIGH
        assert ZABBIX_SEVERITY_MAP["critical"] == AlertSeverity.CRITICAL

    def test_unknown_severity_defaults_to_info(self):
        assert ZABBIX_SEVERITY_MAP.get("99", AlertSeverity.INFO) == AlertSeverity.INFO

    def test_severity_to_int_roundtrip(self):
        """Severity int values match Zabbix 1-5 scale."""
        assert SEVERITY_TO_INT[AlertSeverity.INFO] == 1
        assert SEVERITY_TO_INT[AlertSeverity.WARNING] == 2
        assert SEVERITY_TO_INT[AlertSeverity.MEDIUM] == 3
        assert SEVERITY_TO_INT[AlertSeverity.HIGH] == 4
        assert SEVERITY_TO_INT[AlertSeverity.CRITICAL] == 5


# ---------------------------------------------------------------------------
# Integration-level tests: _process_message with mocked DB + WS
# ---------------------------------------------------------------------------


def _make_mock_session(existing_external_ids: set[str] | None = None):
    """Create a mock async session for consumer tests.

    The consumer's dedup query is:
        select(MonitoringAlert).where(source == ZABBIX, external_id == event_id)
    When stringified by SQLAlchemy, bound params appear as :external_id_1
    with the value bound separately. We can't reliably parse values from str(stmt).

    Instead, we use a flag-based approach: _found_existing controls the result.
    """
    existing = existing_external_ids or set()
    persisted_records: list = []
    found_external_ids: set[str] = set()

    async def _execute(stmt):
        """Mock async execute for dedup SELECT queries."""
        mock_result = MagicMock()
        # Check if any of the existing external_ids would match
        # Since we can't parse bound params from str(stmt), we use the
        # found_external_ids set which is populated by test setup
        if found_external_ids:
            mock_result.scalars.return_value.first.return_value = MagicMock()
        else:
            mock_result.scalars.return_value.first.return_value = None
        return mock_result

    session = MagicMock()
    session.execute = AsyncMock(side_effect=_execute)
    session.add = MagicMock(side_effect=lambda r: persisted_records.append(r))
    session.commit = AsyncMock()
    session.rollback = AsyncMock()
    session._persisted = persisted_records
    session._found_external_ids = found_external_ids
    return session


@pytest.mark.asyncio
async def test_go_engine_envelope_persists_alert():
    """Full integration: Go envelope -> 1 MonitoringAlert row + WS notify."""
    from app.domains.observability.services.zabbix_alert_consumer import (
        ZabbixAlertConsumer,
    )

    body = json.dumps(
        {
            "message_id": "msg-001",
            "source": "go_engine",
            "destination": "fastapi",
            "message_type": "ZabbixAlerts",
            "timestamp": "2026-07-11T12:00:00Z",
            "payload": {
                "alerts": [
                    {
                        "event_id": "evt-1001",
                        "name": "High CPU utilization",
                        "severity": 4,
                        "clock": 1709312400,
                        "host": "NAS-RADIUS-01",
                        "host_id": "10084",
                        "acknowledged": False,
                    }
                ],
                "timestamp": "2026-07-11T11:59:00Z",
            },
        }
    ).encode()

    mock_session = _make_mock_session()

    @asynccontextmanager
    async def _mock_get_async_session():
        yield mock_session

    consumer = ZabbixAlertConsumer.__new__(ZabbixAlertConsumer)

    with (
        patch(
            "app.domains.observability.services.zabbix_alert_consumer.get_async_session",
            _mock_get_async_session,
        ),
        patch(
            "app.domains.observability.services.zabbix_alert_consumer.notify_zabbix_problem",
            new_callable=AsyncMock,
        ) as mock_ws,
    ):
        await consumer._process_message(body)

    # Exactly 1 record persisted
    assert len(mock_session._persisted) == 1
    record = mock_session._persisted[0]
    assert record.external_id == "evt-1001"
    assert record.host == "NAS-RADIUS-01"
    assert record.severity == AlertSeverity.HIGH
    assert record.status == AlertStatus.ACTIVE
    assert record.source == AlertSource.ZABBIX
    assert record.title == "High CPU utilization"

    # WebSocket called with correct args
    mock_ws.assert_called_once()
    call_kwargs = mock_ws.call_args.kwargs
    assert call_kwargs["problem_id"] == "evt-1001"
    assert call_kwargs["host"] == "NAS-RADIUS-01"
    assert call_kwargs["severity"] == 4  # int, not string


@pytest.mark.asyncio
async def test_legacy_bare_payload_persists_alert():
    """Legacy format (no envelope, root alerts, eventid field) still works."""
    from app.domains.observability.services.zabbix_alert_consumer import (
        ZabbixAlertConsumer,
    )

    body = json.dumps(
        {
            "alerts": [
                {
                    "eventid": "evt-2002",
                    "hostname": "Switch-Core",
                    "description": "Interface down",
                    "severity": "3",
                    "clock": "1709312400",
                }
            ],
            "timestamp": "2026-07-11T12:00:00Z",
        }
    ).encode()

    mock_session = _make_mock_session()

    @asynccontextmanager
    async def _mock_get_async_session():
        yield mock_session

    consumer = ZabbixAlertConsumer.__new__(ZabbixAlertConsumer)

    with (
        patch(
            "app.domains.observability.services.zabbix_alert_consumer.get_async_session",
            _mock_get_async_session,
        ),
        patch(
            "app.domains.observability.services.zabbix_alert_consumer.notify_zabbix_problem",
            new_callable=AsyncMock,
        ) as mock_ws,
    ):
        await consumer._process_message(body)

    assert len(mock_session._persisted) == 1
    record = mock_session._persisted[0]
    assert record.external_id == "evt-2002"
    assert record.host == "Switch-Core"
    assert record.severity == AlertSeverity.MEDIUM
    assert record.title == "Interface down"

    # WS severity is int 3
    mock_ws.assert_called_once()
    assert mock_ws.call_args.kwargs["severity"] == 3


@pytest.mark.asyncio
async def test_dedup_by_external_id():
    """Duplicate event_id is skipped (not persisted again)."""
    from app.domains.observability.services.zabbix_alert_consumer import (
        ZabbixAlertConsumer,
    )

    body = json.dumps(
        {
            "message_id": "msg-dup",
            "source": "go_engine",
            "payload": {
                "alerts": [
                    {
                        "event_id": "evt-dup-001",
                        "name": "Test Dup",
                        "severity": 2,
                        "clock": 1709312400,
                        "host": "NAS-1",
                    }
                ],
            },
        }
    ).encode()

    # Pre-existing record with this external_id
    mock_session = _make_mock_session()
    # Signal that "evt-dup-001" already exists in DB
    mock_session._found_external_ids.add("evt-dup-001")

    @asynccontextmanager
    async def _mock_get_async_session():
        yield mock_session

    consumer = ZabbixAlertConsumer.__new__(ZabbixAlertConsumer)

    with (
        patch(
            "app.domains.observability.services.zabbix_alert_consumer.get_async_session",
            _mock_get_async_session,
        ),
        patch(
            "app.domains.observability.services.zabbix_alert_consumer.notify_zabbix_problem",
            new_callable=AsyncMock,
        ),
    ):
        await consumer._process_message(body)

    # No new MonitoringAlert records created (dedup detected existing)
    # session.add IS called for existing records (to update updated_at),
    # but no new MonitoringAlert() should be constructed
    new_records = [r for r in mock_session._persisted if not isinstance(r, MagicMock)]
    assert len(new_records) == 0, (
        f"Expected 0 new MonitoringAlert records, got {len(new_records)}"
    )


@pytest.mark.asyncio
async def test_empty_alerts_no_op():
    """Empty alerts list produces no DB operations."""
    from app.domains.observability.services.zabbix_alert_consumer import (
        ZabbixAlertConsumer,
    )

    body = json.dumps(
        {
            "message_id": "msg-empty",
            "payload": {"alerts": [], "timestamp": "2026-07-11T12:00:00Z"},
        }
    ).encode()

    mock_session = _make_mock_session()

    @asynccontextmanager
    async def _mock_get_async_session():
        yield mock_session

    consumer = ZabbixAlertConsumer.__new__(ZabbixAlertConsumer)

    with (
        patch(
            "app.domains.observability.services.zabbix_alert_consumer.get_async_session",
            _mock_get_async_session,
        ),
        patch(
            "app.domains.observability.services.zabbix_alert_consumer.notify_zabbix_problem",
            new_callable=AsyncMock,
        ),
    ):
        await consumer._process_message(body)

    assert len(mock_session._persisted) == 0
    mock_session.add.assert_not_called()


@pytest.mark.asyncio
async def test_malformed_json_no_crash():
    """Malfully-formed JSON body does not raise."""
    from app.domains.observability.services.zabbix_alert_consumer import (
        ZabbixAlertConsumer,
    )

    consumer = ZabbixAlertConsumer.__new__(ZabbixAlertConsumer)

    # Should not raise
    await consumer._process_message(b"not valid json {{{")
    await consumer._process_message(b"")
    await consumer._process_message(b"{}")


@pytest.mark.asyncio
async def test_multiple_alerts_in_batch():
    """Go Engine sends multiple alerts in one batch -> all persisted."""
    from app.domains.observability.services.zabbix_alert_consumer import (
        ZabbixAlertConsumer,
    )

    body = json.dumps(
        {
            "message_id": "msg-batch",
            "source": "go_engine",
            "payload": {
                "alerts": [
                    {
                        "event_id": "a1",
                        "name": "Alert 1",
                        "severity": 1,
                        "clock": 1709312400,
                        "host": "H1",
                    },
                    {
                        "event_id": "a2",
                        "name": "Alert 2",
                        "severity": 5,
                        "clock": 1709312500,
                        "host": "H2",
                    },
                    {
                        "event_id": "a3",
                        "name": "Alert 3",
                        "severity": 3,
                        "clock": 1709312600,
                        "host": "H3",
                    },
                ],
            },
        }
    ).encode()

    mock_session = _make_mock_session()

    @asynccontextmanager
    async def _mock_get_async_session():
        yield mock_session

    consumer = ZabbixAlertConsumer.__new__(ZabbixAlertConsumer)

    with (
        patch(
            "app.domains.observability.services.zabbix_alert_consumer.get_async_session",
            _mock_get_async_session,
        ),
        patch(
            "app.domains.observability.services.zabbix_alert_consumer.notify_zabbix_problem",
            new_callable=AsyncMock,
        ),
    ):
        await consumer._process_message(body)

    assert len(mock_session._persisted) == 3
    ids = {r.external_id for r in mock_session._persisted}
    assert ids == {"a1", "a2", "a3"}
