# [DATE: 2026-07-28] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Add regression coverage for single-owner NAS RADIUS telemetry projection.
# REASON  : Brace and plain Redis keys plus multiple counter writers caused split state and double increments.
# IMPACT  : Backend RADIUS accounting consumer tests only.
# REF     : CNIAP-0155

from unittest.mock import AsyncMock, patch

import pytest

from app.domains.radius.services.radius_accounting_consumer import RadiusAccountingConsumer


@pytest.mark.asyncio
async def test_accounting_consumer_writes_canonical_plain_radius_key(monkeypatch):
    from app.domains.radius.services import radius_accounting_consumer as module

    redis = AsyncMock()
    redis.get.return_value = "42"
    monkeypatch.setattr(module.cache, "redis", redis)
    monkeypatch.setattr(module.cache, "hset", AsyncMock())

    with patch.object(module, "broadcast_event", new=AsyncMock()):
        await RadiusAccountingConsumer()._update_nas_session_count(
            "192.0.2.42",
            "accounting.start",
            {"session_count": 3},
        )

    module.cache.hset.assert_awaited_once()
    assert module.cache.hset.await_args.args[0] == "cniap:nas:42:radius"
