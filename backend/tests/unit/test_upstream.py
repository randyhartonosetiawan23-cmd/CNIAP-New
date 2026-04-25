"""Unit tests for app.core.upstream."""

from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import HTTPException

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _make_response(status_code: int) -> MagicMock:
    resp = MagicMock()
    resp.status_code = status_code
    return resp


# ---------------------------------------------------------------------------
# check_rust_engine
# ---------------------------------------------------------------------------


async def test_check_rust_engine_returns_true_on_200():
    from app.core.upstream import check_rust_engine

    mock_resp = _make_response(200)
    mock_client = AsyncMock()
    mock_client.get = AsyncMock(return_value=mock_resp)
    mock_ctx = MagicMock()
    mock_ctx.__aenter__ = AsyncMock(return_value=mock_client)
    mock_ctx.__aexit__ = AsyncMock(return_value=False)

    with patch("httpx.AsyncClient", return_value=mock_ctx):
        result = await check_rust_engine()

    assert result is True


async def test_check_rust_engine_returns_false_on_non_200():
    from app.core.upstream import check_rust_engine

    mock_resp = _make_response(503)
    mock_client = AsyncMock()
    mock_client.get = AsyncMock(return_value=mock_resp)
    mock_ctx = MagicMock()
    mock_ctx.__aenter__ = AsyncMock(return_value=mock_client)
    mock_ctx.__aexit__ = AsyncMock(return_value=False)

    with patch("httpx.AsyncClient", return_value=mock_ctx):
        result = await check_rust_engine()

    assert result is False


async def test_check_rust_engine_returns_false_on_timeout():
    import httpx
    from app.core.upstream import check_rust_engine

    mock_client = AsyncMock()
    mock_client.get = AsyncMock(side_effect=httpx.TimeoutException("timed out"))
    mock_ctx = MagicMock()
    mock_ctx.__aenter__ = AsyncMock(return_value=mock_client)
    mock_ctx.__aexit__ = AsyncMock(return_value=False)

    with patch("httpx.AsyncClient", return_value=mock_ctx):
        result = await check_rust_engine()

    assert result is False


async def test_check_rust_engine_returns_false_on_connect_error():
    import httpx
    from app.core.upstream import check_rust_engine

    mock_client = AsyncMock()
    mock_client.get = AsyncMock(side_effect=httpx.ConnectError("refused"))
    mock_ctx = MagicMock()
    mock_ctx.__aenter__ = AsyncMock(return_value=mock_client)
    mock_ctx.__aexit__ = AsyncMock(return_value=False)

    with patch("httpx.AsyncClient", return_value=mock_ctx):
        result = await check_rust_engine()

    assert result is False


# ---------------------------------------------------------------------------
# check_go_engine
# ---------------------------------------------------------------------------


async def test_check_go_engine_returns_true_on_200():
    from app.core.upstream import check_go_engine

    mock_resp = _make_response(200)
    mock_client = AsyncMock()
    mock_client.get = AsyncMock(return_value=mock_resp)
    mock_ctx = MagicMock()
    mock_ctx.__aenter__ = AsyncMock(return_value=mock_client)
    mock_ctx.__aexit__ = AsyncMock(return_value=False)

    with patch("httpx.AsyncClient", return_value=mock_ctx):
        result = await check_go_engine()

    assert result is True


async def test_check_go_engine_returns_false_on_non_200():
    from app.core.upstream import check_go_engine

    mock_resp = _make_response(404)
    mock_client = AsyncMock()
    mock_client.get = AsyncMock(return_value=mock_resp)
    mock_ctx = MagicMock()
    mock_ctx.__aenter__ = AsyncMock(return_value=mock_client)
    mock_ctx.__aexit__ = AsyncMock(return_value=False)

    with patch("httpx.AsyncClient", return_value=mock_ctx):
        result = await check_go_engine()

    assert result is False


async def test_check_go_engine_returns_false_on_timeout():
    import httpx
    from app.core.upstream import check_go_engine

    mock_client = AsyncMock()
    mock_client.get = AsyncMock(side_effect=httpx.TimeoutException("timed out"))
    mock_ctx = MagicMock()
    mock_ctx.__aenter__ = AsyncMock(return_value=mock_client)
    mock_ctx.__aexit__ = AsyncMock(return_value=False)

    with patch("httpx.AsyncClient", return_value=mock_ctx):
        result = await check_go_engine()

    assert result is False


async def test_check_go_engine_returns_false_on_connect_error():
    import httpx
    from app.core.upstream import check_go_engine

    mock_client = AsyncMock()
    mock_client.get = AsyncMock(side_effect=httpx.ConnectError("refused"))
    mock_ctx = MagicMock()
    mock_ctx.__aenter__ = AsyncMock(return_value=mock_client)
    mock_ctx.__aexit__ = AsyncMock(return_value=False)

    with patch("httpx.AsyncClient", return_value=mock_ctx):
        result = await check_go_engine()

    assert result is False


# ---------------------------------------------------------------------------
# check_zabbix
# ---------------------------------------------------------------------------


async def test_check_zabbix_returns_true_when_alive():
    """check_zabbix() returns True when health_check() reports connected=True."""
    from app.core.upstream import check_zabbix

    mock_client = AsyncMock()
    mock_client.health_check = AsyncMock(
        return_value={"connected": True, "version": "7.0.0"},
    )

    with patch(
        "app.domains.observability.services.zabbix_service.zabbix_client",
        mock_client,
    ):
        result = await check_zabbix()

    assert result is True


async def test_check_zabbix_returns_false_when_not_alive():
    """check_zabbix() returns False when health_check() reports connected=False."""
    from app.core.upstream import check_zabbix

    mock_client = AsyncMock()
    mock_client.health_check = AsyncMock(
        return_value={"connected": False, "error": "timeout"},
    )

    with patch(
        "app.domains.observability.services.zabbix_service.zabbix_client",
        mock_client,
    ):
        result = await check_zabbix()

    assert result is False


async def test_check_zabbix_returns_false_on_exception():
    """check_zabbix() swallows exceptions and returns False (never raises)."""
    from app.core.upstream import check_zabbix

    mock_client = AsyncMock()
    mock_client.health_check = AsyncMock(side_effect=RuntimeError("connection lost"))

    with patch(
        "app.domains.observability.services.zabbix_service.zabbix_client",
        mock_client,
    ):
        result = await check_zabbix()

    assert result is False


# ---------------------------------------------------------------------------
# check_redis
# ---------------------------------------------------------------------------


async def test_check_redis_returns_true_on_successful_ping():
    from app.core.upstream import check_redis

    mock_redis = AsyncMock()
    mock_redis.ping = AsyncMock(return_value=True)
    mock_cache = MagicMock()
    mock_cache.redis = mock_redis

    with patch("app.core.cache.cache", mock_cache):
        result = await check_redis()

    assert result is True


async def test_check_redis_returns_false_when_redis_none():
    from app.core.upstream import check_redis

    mock_cache = MagicMock()
    mock_cache.redis = None

    with patch("app.core.cache.cache", mock_cache):
        result = await check_redis()

    assert result is False


async def test_check_redis_returns_false_on_ping_failure():
    from app.core.upstream import check_redis

    mock_redis = AsyncMock()
    mock_redis.ping = AsyncMock(side_effect=ConnectionError("refused"))
    mock_cache = MagicMock()
    mock_cache.redis = mock_redis

    with patch("app.core.cache.cache", mock_cache):
        result = await check_redis()

    assert result is False


# ---------------------------------------------------------------------------
# check_rabbitmq
# ---------------------------------------------------------------------------


async def test_check_rabbitmq_returns_true_when_broker_exists():
    from app.core.upstream import check_rabbitmq

    mock_broker = MagicMock()

    with patch("app.core.taskiq_broker.broker", mock_broker):
        result = await check_rabbitmq()

    assert result is True


async def test_check_rabbitmq_returns_false_when_broker_none():
    from app.core.upstream import check_rabbitmq

    with patch("app.core.taskiq_broker.broker", None):
        result = await check_rabbitmq()

    assert result is False


# ---------------------------------------------------------------------------
# require_service
# ---------------------------------------------------------------------------


async def test_require_service_raises_503_when_unavailable():
    from app.core.upstream import require_service

    with patch(
        "app.core.upstream._CHECKERS",
        {"zabbix": AsyncMock(return_value=False)},
    ), pytest.raises(HTTPException) as exc_info:
        await require_service("zabbix")

    assert exc_info.value.status_code == 503
    assert exc_info.value.detail["service"] == "zabbix"
    assert exc_info.value.detail["error"] == "upstream_unavailable"


async def test_require_service_does_not_raise_when_available():
    from app.core.upstream import require_service

    with patch("app.core.upstream._CHECKERS", {"redis": AsyncMock(return_value=True)}):
        # Should complete without raising
        await require_service("redis")


async def test_require_service_unknown_service_does_not_raise():
    """Unknown service names are treated as available (fail-open)."""
    from app.core.upstream import require_service

    # Empty _CHECKERS means every name is "unknown" — require_service returns early
    with patch("app.core.upstream._CHECKERS", {}):
        await require_service("zabbix")  # type: ignore[arg-type]


# ---------------------------------------------------------------------------
# get_services_status
# ---------------------------------------------------------------------------


async def test_get_services_status_returns_all_expected_keys():
    from app.core.upstream import get_services_status

    checkers = {
        "zabbix": AsyncMock(return_value=True),
        "redis": AsyncMock(return_value=True),
        "rabbitmq": AsyncMock(return_value=False),
        "rust_engine": AsyncMock(return_value=True),
        "go_engine": AsyncMock(return_value=True),
    }
    with patch("app.core.upstream._CHECKERS", checkers):
        status = await get_services_status()

    assert set(status.keys()) == {
        "zabbix",
        "redis",
        "rabbitmq",
        "rust_engine",
        "go_engine",
    }
    assert status["zabbix"] is True
    assert status["rabbitmq"] is False


async def test_get_services_status_handles_exceptions_gracefully():
    """Exceptions from checkers should result in False, not crash."""
    from app.core.upstream import get_services_status

    async def _raise():
        msg = "boom"
        raise RuntimeError(msg)

    checkers = {
        "zabbix": _raise,
        "redis": AsyncMock(return_value=True),
        "rabbitmq": AsyncMock(return_value=True),
        "rust_engine": AsyncMock(return_value=True),
        "go_engine": AsyncMock(return_value=True),
    }
    with patch("app.core.upstream._CHECKERS", checkers):
        status = await get_services_status()

    # RuntimeError is captured as an exception object (not a bool) → False
    assert status["zabbix"] is False
    assert status["redis"] is True


# ---------------------------------------------------------------------------
# UpstreamUnavailable exception shape
# ---------------------------------------------------------------------------


def test_upstream_unavailable_has_correct_structure():
    from app.core.upstream import UpstreamUnavailable

    exc = UpstreamUnavailable("go_engine")

    assert exc.status_code == 503
    assert exc.detail["service"] == "go_engine"
    assert exc.detail["error"] == "upstream_unavailable"
    assert "Go SNMP Engine" in exc.detail["message"]
    assert exc.headers == {"Retry-After": "30"}


def test_upstream_unavailable_custom_detail():
    from app.core.upstream import UpstreamUnavailable

    exc = UpstreamUnavailable("rust_engine", detail="Custom message")

    assert exc.status_code == 503
    assert exc.detail["message"] == "Custom message"
    assert exc.detail["service"] == "rust_engine"
