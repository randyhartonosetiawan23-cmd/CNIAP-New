# [DATE: 2026-09-02] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Await the asynchronous CoA disconnect dispatch in the integration
#           flow before asserting its result.
# REASON  : The previous test asserted the coroutine object and never executed
#           the RabbitMQ/CoA path.
# IMPACT  : Integration-test coverage only; production behavior is unchanged.
# REF     : COA-API-IDEMPOTENCY-PUBLISH-FAILURE

from typing import TYPE_CHECKING
from unittest import mock

import pytest
from app.core.cache import cache
from app.domains.radius.services.radius_stats_service import radius_stats_service

if TYPE_CHECKING:
    from httpx import AsyncClient
    from sqlalchemy.ext.asyncio import AsyncSession

# Mark as integration test
pytestmark = pytest.mark.asyncio


async def test_full_user_flow_integration(
    auth_async_client: AsyncClient,
    db_session: AsyncSession,
):
    """[E2E] Full System Flow Verification.

    Validates:
    1. NAS Provisioning
    2. Voucher Template & Generation (uses new DB Index)
    3. RADIUS Stats Caching (uses Redis)
    4. CoA Triggering (uses RabbitMQ/Service)
    """
    # --------------------------------------------------------------------------
    # 1. Device Provisioning (NAS)
    # --------------------------------------------------------------------------
    nas_payload = {
        "nasname": "10.10.10.10",
        "shortname": "router-core",
        "type": "mikrotik",
        "secret": "SecureSecret123",
        "description": "Core Router for Test",
    }

    resp = await auth_async_client.post("/api/v1/radius/nas", json=nas_payload)
    assert resp.status_code in [200, 201], f"Failed to create NAS: {resp.text}"
    nas_data = resp.json()
    assert nas_data["nasname"] == "10.10.10.10"

    # --------------------------------------------------------------------------
    # 2. Hotspot Voucher System
    # --------------------------------------------------------------------------
    # 2.1 Create Template
    template_payload = {
        "name": "Test-30Min",
        "session_timeout_minutes": 30,
        "max_down_kbps": 5000,
        "max_up_kbps": 2000,
        "price": 0,
    }
    resp = await auth_async_client.post(
        "/api/v1/hotspot/templates",
        json=template_payload,
    )
    assert resp.status_code in [200, 201]
    # [FIX] Handle enveloped response
    json_resp = resp.json()
    data = json_resp.get("data", json_resp)
    template_id = data["id"]

    # 2.2 Generate Voucher
    voucher_payload = {
        "template_id": template_id,
        "count": 1,
        "batch_remark": "E2E Test Batch",
    }
    resp = await auth_async_client.post(
        "/api/v1/hotspot/vouchers/generate",
        json=voucher_payload,
    )
    assert resp.status_code in [200, 201]
    batch_id = resp.json().get("data", {}).get("batch_id")

    # Fetch generated vouchers
    resp = await auth_async_client.get(f"/api/v1/hotspot/vouchers?batch_id={batch_id}")
    assert resp.status_code == 200
    generated_vouchers = resp.json().get("data", resp.json())
    assert len(generated_vouchers) == 1
    voucher_code = generated_vouchers[0]["code"]

    # 2.3 Verify Index Usage (Indirectly via high-perf list query)
    # We can't easily check 'EXPLAIN ANALYZE' here without raw SQL,
    # but we can ensure the endpoint works efficiently.
    resp = await auth_async_client.get(
        f"/api/v1/hotspot/vouchers?template_id={template_id}&status=active",
    )
    assert resp.status_code == 200
    items = resp.json().get("data", resp.json())
    assert len(items) >= 1
    assert items[0]["code"] == voucher_code

    # --------------------------------------------------------------------------
    # 3. RADIUS Statistics & Caching
    # --------------------------------------------------------------------------

    # [TEST-FIX] Mock Cache internals because global mocks disable real Redis
    cache_store = {}

    async def fake_set(key, value, ttl=None):
        cache_store[key] = value

    async def fake_get(key):
        return cache_store.get(key)

    async def fake_delete(key):
        cache_store.pop(key, None)

    with (
        mock.patch.object(cache, "set", side_effect=fake_set),
        mock.patch.object(cache, "get", side_effect=fake_get),
        mock.patch.object(cache, "delete", side_effect=fake_delete),
    ):
        # 3.1 Verify Cache Miss first (Ensure cache is clear or we handle it)
        await cache.delete("radius:stats:session_counts")

        stats_miss = await radius_stats_service.get_session_stats(db_session)
        assert "active_sessions" in stats_miss

        # 3.2 Verify Cache Hit (Force set entry to verify service prefers cache)
        # In test env, depending on how `cache` is configured, real Redis is used.
        dummy_stats = {
            "active_sessions": 999,
            "today_sessions": 999,
            "unique_users_today": 999,
        }
        await cache.set("radius:stats:session_counts", dummy_stats, ttl=10)

        stats_hit = await radius_stats_service.get_session_stats(db_session)
        assert stats_hit["active_sessions"] == 999

        # Clean up
        await cache.delete("radius:stats:session_counts")

    # --------------------------------------------------------------------------
    # 4. Change of Authorization (CoA)
    # --------------------------------------------------------------------------
    # We logic and RabbitMQ publishing is verified here.

    from app.domains.radius.services.radius_coa_service import radius_coa_service
    from pydantic import SecretStr

    # Trigger Disconnect
    # This should log success and publish to RabbitMQ
    success = await radius_coa_service.send_disconnect_request(
        nas_ip="10.10.10.10",
        secret=SecretStr("SecureSecret123"),
        username=voucher_code,
        session_id="test-session-123",
    )
    assert success is True
