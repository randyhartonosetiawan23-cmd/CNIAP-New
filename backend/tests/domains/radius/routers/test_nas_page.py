# [2026-07-27] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Added cursor-based inventory endpoint tests.
# REASON  : New /nas/page endpoint must be validated with keyset pagination.
# IMPACT  : NAS inventory API tests; backend/tests/domains/radius/routers/
# REF     : Phase 3 — Cursor-based Inventory

from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock

import pytest

# [2026-08-20] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Normalize the standard API envelope in cursor-inventory contract tests.
# REASON  : The application response middleware wraps successful responses under data, while apiFetch unwraps it for the frontend.
# IMPACT  : NAS pagination endpoint regression tests.
# REF     : NAS-CURSOR-INVENTORY-2026-08-20


@pytest.fixture
def client(monkeypatch):
    from app.core.websocket import ws_manager

    ws_manager._active_connections.clear()
    ws_manager._user_connections.clear()
    ws_manager._rooms.clear()
    ws_manager._connection_metadata.clear()

    monkeypatch.setattr("app.core.config.settings.TRUSTED_HOSTS", ["*"])
    monkeypatch.setattr("app.core.config.settings.SECURITY_HEADERS_ENABLED", False)
    monkeypatch.setattr("app.core.config.settings.ENVIRONMENT", "testing")

    from app.core.cache import cache

    monkeypatch.setattr(cache, "get", AsyncMock(return_value=None))
    monkeypatch.setattr(cache, "set", AsyncMock())
    monkeypatch.setattr(cache, "delete", AsyncMock())

    from importlib import reload

    import app.main
    from prometheus_client import REGISTRY

    collectors = list(REGISTRY._collector_to_names.keys())
    for collector in collectors:
        REGISTRY.unregister(collector)
    reload(app.main)
    from app.main import app
    from fastapi.testclient import TestClient

    with TestClient(app, base_url="http://localhost") as client:
        yield client


class TestNasPageEndpoint:
    """Test the new cursor-based /nas/page endpoint."""

    @pytest.fixture(autouse=True)
    def _override_admin(self):
        from app.api.deps import get_current_user
        from app.main import app

        app.dependency_overrides[get_current_user] = _admin_user_factory
        yield
        app.dependency_overrides.pop(get_current_user, None)

    def test_nas_page_requires_auth(self, client):
        """Unauthenticated request should return 401."""
        response = client.get("/api/v1/radius/nas/page")
        assert response.status_code == 401

    # [2026-08-21] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE  : Move schema/limit checks onto the async_client fixture.
    # REASON  : The sync client fixture reloads app.main per test while the
    #           module-level engine singleton survives across event loops;
    #           pooled connections from a closed loop raised
    #           "Event loop is closed" intermittently. The old SSL-disable
    #           workaround merely converted that into a consistent failure.
    # IMPACT  : Legacy NAS page contract tests are now deterministic.
    # REF     : NAS-TEST-SSL-PGBOUNCER-2026-08-21
    @pytest.mark.asyncio
    async def test_nas_page_response_schema(self, async_client):
        """Verify response has items + meta structure."""
        response = await async_client.get("/api/v1/radius/nas/page?limit=5")
        assert response.status_code == 200
        payload = response.json()
        data = payload.get("data", payload)
        assert "items" in data
        assert "meta" in data
        meta = data["meta"]
        assert "next_cursor" in meta
        assert "has_more" in meta
        assert "total" in meta
        assert "page_size" in meta
        assert "snapshot_at" in meta

    @pytest.mark.asyncio
    async def test_nas_page_respects_limit(self, async_client):
        """Limit parameter should be respected."""
        response = await async_client.get("/api/v1/radius/nas/page?limit=2")
        assert response.status_code == 200
        payload = response.json()
        data = payload.get("data", payload)
        assert len(data["items"]) <= 2
        assert data["meta"]["page_size"] == 2

    def test_nas_page_limit_bounds(self, client):
        """Limit must be between 1 and 100."""
        from app.api.deps import get_current_user
        from app.domains.identity.models.user_model import AdminRole, AdminUser
        from app.main import app as _app

        def _admin_user():
            return AdminUser(
                id=1,
                username="admin",
                email="admin@test.com",
                admin_role=AdminRole.SUPER_ADMIN,
                is_active=True,
            )

        _app.dependency_overrides[get_current_user] = _admin_user
        try:
            # Over limit
            response = client.get("/api/v1/radius/nas/page?limit=200")
            assert response.status_code == 422

            # Under limit
            response = client.get("/api/v1/radius/nas/page?limit=0")
            assert response.status_code == 422
        finally:
            _app.dependency_overrides.pop(get_current_user, None)


# ==============================================================================
# [2026-08-21] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Add keyset traversal contract tests for composite cursor correctness.
# REASON  : /nas/page predicates every page on Nas.id > cursor while ordering can
#           be any column/direction, so descending and non-ID sorts skip or
#           duplicate rows at page boundaries. These tests encode the required
#           contract ahead of the Phase 2 inventory read-service fix.
# IMPACT  : NAS inventory pagination regression coverage.
# REF     : NAS-PAGE-COMPOSITE-CURSOR-2026-08-21
# ==============================================================================

import secrets  # noqa: E402

PAGE_URL = "/api/v1/radius/nas/page"


# [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Add regression coverage for age-based NAS page channel states.
# REASON  : A true is_snmp_active flag must not make an old Redis sample healthy;
#           an inactive-but-recent sample must remain visibly degraded.
# IMPACT  : /radius/nas/page telemetry channel response contract.
# REF     : NAS-PAGE-FRESHNESS-CONSISTENCY-2026-08-28
def test_nas_page_derives_channel_state_from_sample_age() -> None:
    from app.domains.radius.router import _build_page_telemetry_channel

    now = datetime.now(UTC)
    stale_channel = _build_page_telemetry_channel(
        active=True,
        observed_at=now - timedelta(seconds=451),
        channel="snmp",
        source="rust_snmp",
        missing_reason="no_snmp_sample",
        inactive_reason="snmp_poll_inactive",
    )
    degraded_channel = _build_page_telemetry_channel(
        active=False,
        observed_at=now - timedelta(seconds=1),
        channel="snmp",
        source="rust_snmp",
        missing_reason="no_snmp_sample",
        inactive_reason="snmp_poll_inactive",
    )

    assert stale_channel.state == "stale"
    assert stale_channel.reason == "stale_sample"
    assert degraded_channel.state == "degraded"
    assert degraded_channel.reason == "snmp_poll_inactive"


# [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Assert that NAS page fallback probes retain their latest observation timestamps.
# REASON  : Boolean presence flags cannot be evaluated by the shared age-based freshness policy and made active flow/DNS channels appear empty.
# IMPACT  : /radius/nas/page flow and DNS fallback freshness regression coverage.
# REF     : CNIAP-0155
@pytest.mark.asyncio
async def test_page_channel_probes_preserve_latest_observation_timestamp() -> None:
    from app.domains.radius.router import _load_recent_page_channel_observations

    class _Result:
        def __init__(self, rows: list[tuple[object, datetime]]) -> None:
            self._rows = rows

        def all(self) -> list[tuple[object, datetime]]:
            return self._rows

    observed_at = datetime.now(UTC)
    session = AsyncMock()
    session.execute.side_effect = [
        _Result([("192.0.2.10", observed_at)]),
        _Result([(7, observed_at)]),
    ]

    dns_seen, flow_seen = await _load_recent_page_channel_observations(
        session,
        nas_names=["192.0.2.10"],
        nas_ids=[7],
        reference_time=observed_at,
    )

    assert dns_seen == {"192.0.2.10": observed_at}
    assert flow_seen == {7: observed_at}
    dns_query = str(session.execute.await_args_list[0].args[0])
    flow_query = str(session.execute.await_args_list[1].args[0])
    assert "MAX(timestamp)" in dns_query
    assert "GROUP BY nas_ip" in dns_query
    assert "MAX(time)" in flow_query
    assert "GROUP BY device_id" in flow_query


def _admin_user_factory():
    from app.domains.identity.models.user_model import AdminRole, AdminUser

    return AdminUser(
        id=1,
        username="admin",
        email="admin@test.com",
        admin_role=AdminRole.SUPER_ADMIN,
        is_active=True,
    )


async def _seed_nas_rows(
    db_session,
    count: int,
    shortname: str,
    *,
    reverse_rank: bool = False,
) -> list[int]:
    """Seed NAS rows scoped by a unique shortname token prefix.

    ``reverse_rank`` assigns shortnames in the opposite order of insertion IDs so
    that sorting by shortname cannot accidentally align with the ID-based cursor
    predicate; this exposes keyset skips deterministically.
    """
    from app.domains.radius.models import Nas

    base = secrets.randbelow(200) + 20
    added: list[Nas] = []
    for i in range(count):
        rank = (count - 1 - i) if reverse_rank else i
        nas = Nas(
            nasname=f"192.0.2.{base}.{i + 1}",
            shortname=f"{shortname}{rank:02d}",
            secret="Secret123A1",
        )
        db_session.add(nas)
        added.append(nas)
    await db_session.commit()
    return [int(n.id) for n in added]


async def _traverse_page(client, token: str, sort: str, direction: str, limit: int = 2):
    """Walk every page of the scoped inventory and collect ids plus page metas."""
    seen_ids: list[int] = []
    metas: list[dict] = []
    cursor = None
    for _ in range(25):
        params: dict[str, object] = {
            "query": token,
            "sort": sort,
            "direction": direction,
            "limit": limit,
        }
        if cursor is not None:
            params["cursor"] = str(cursor)
        response = await client.get(PAGE_URL, params=params)
        assert response.status_code == 200, response.text
        data = response.json().get("data", response.json())
        items = data["items"]
        meta = data["meta"]
        seen_ids.extend(int(item["id"]) for item in items)
        metas.append(meta)
        if not meta["has_more"]:
            break
        assert meta["next_cursor"] is not None
        cursor = meta["next_cursor"]
    else:
        msg = "Pagination did not terminate within the safety bound"
        raise AssertionError(msg)
    return seen_ids, metas


class TestNasPageKeysetContract:
    """Full-inventory traversal contracts for /nas/page keyset pagination."""

    @pytest.fixture(autouse=True)
    def _override_admin(self):
        from app.api.deps import get_current_user
        from app.main import app

        app.dependency_overrides[get_current_user] = _admin_user_factory
        yield
        app.dependency_overrides.pop(get_current_user, None)

    @pytest.mark.asyncio
    async def test_desc_id_traversal_covers_all_once(
        self,
        async_client,
        db_session,
    ):
        """Descending ID navigation must visit every row exactly once in order."""
        token = f"p1desc{secrets.token_hex(4)}"
        seeded = await _seed_nas_rows(db_session, 6, token)

        seen, _metas = await _traverse_page(async_client, token, "id", "desc")

        assert len(seen) == len(set(seen)), f"duplicate rows visited: {seen}"
        assert seen == sorted(seeded, reverse=True)

    @pytest.mark.asyncio
    async def test_asc_shortname_ties_visit_every_row_once(
        self,
        async_client,
        db_session,
    ):
        """Non-ID ascending sorts must not skip rows across page boundaries.

        Shortname ranks are intentionally inverted against insertion IDs so the
        ID-based cursor predicate cannot accidentally align with sort order.
        """
        token = f"p1tie{secrets.token_hex(4)}"
        seeded = await _seed_nas_rows(db_session, 6, token, reverse_rank=True)

        seen, _metas = await _traverse_page(async_client, token, "shortname", "asc")

        assert sorted(seen) == sorted(seeded), (
            f"traversal lost rows: expected {sorted(seeded)}, got {sorted(seen)}"
        )
        assert len(seen) == len(set(seen)), f"duplicate rows visited: {seen}"

    @pytest.mark.asyncio
    async def test_desc_shortname_traversal_covers_all_once(
        self,
        async_client,
        db_session,
    ):
        """Descending non-ID sorts must still cover the full inventory."""
        token = f"p1dsrt{secrets.token_hex(4)}"
        seeded = await _seed_nas_rows(db_session, 6, token)

        seen, _metas = await _traverse_page(async_client, token, "shortname", "desc")

        assert sorted(seen) == sorted(seeded), (
            f"traversal lost rows: expected {sorted(seeded)}, got {sorted(seen)}"
        )
        assert len(seen) == len(set(seen)), f"duplicate rows visited: {seen}"

    @pytest.mark.asyncio
    async def test_meta_totals_and_termination(self, async_client, db_session):
        """First-page totals reflect the filtered inventory and traversal terminates."""
        token = f"p1meta{secrets.token_hex(4)}"
        await _seed_nas_rows(db_session, 5, token)

        first = await async_client.get(PAGE_URL, params={"query": token, "limit": 3})
        assert first.status_code == 200, first.text
        first_data = first.json().get("data", first.json())
        assert first_data["meta"]["total"] == 5
        assert first_data["meta"]["page_size"] == 3
        assert first_data["meta"]["has_more"] is True

        seen, metas = await _traverse_page(async_client, token, "id", "asc", limit=3)

        assert sorted(seen) == sorted(await _scoped_ids(db_session, token))
        assert metas[-1]["has_more"] is False

    @pytest.mark.asyncio
    async def test_unsupported_sort_is_rejected(self, async_client, db_session):
        """Sort fields outside the allowlist must fail with a typed 422."""
        response = await async_client.get(
            PAGE_URL,
            params={"sort": "traffic_in_bps", "direction": "asc"},
        )
        assert response.status_code == 422

    @pytest.mark.asyncio
    async def test_malformed_cursor_is_rejected(self, async_client, db_session):
        """Non-ID sorts require well-formed composite cursors."""
        token = f"p1bad{secrets.token_hex(4)}"
        await _seed_nas_rows(db_session, 2, token)

        response = await async_client.get(
            PAGE_URL,
            params={
                "query": token,
                "sort": "shortname",
                "direction": "asc",
                "cursor": "!!!not-a-cursor!!!",
            },
        )
        assert response.status_code == 422

        legacy_on_id = await async_client.get(
            PAGE_URL,
            params={"sort": "id", "direction": "desc", "cursor": "not-an-int"},
        )
        assert legacy_on_id.status_code == 422


async def _scoped_ids(db_session, token: str) -> list[int]:
    from app.domains.radius.models import Nas
    from sqlmodel import select

    result = await db_session.execute(
        select(Nas.id).where(Nas.shortname.like(f"{token}%")),
    )
    return [int(row[0]) for row in result.all()]


# ==============================================================================
# [2026-08-21] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Contract tests for server-side inventory filters on /nas/page.
# REASON  : Filters must constrain the keyset query itself so results and
#           totals cover the whole inventory, not only the loaded page.
# IMPACT  : NAS inventory filter contract and pagination consumers.
# REF     : NAS-PAGE-SERVER-FILTERS-2026-08-21
# ==============================================================================


class TestNasPageServerFilters:
    @pytest.fixture(autouse=True)
    def _override_admin(self):
        from app.api.deps import get_current_user
        from app.main import app

        app.dependency_overrides[get_current_user] = _admin_user_factory
        yield
        app.dependency_overrides.pop(get_current_user, None)

    @staticmethod
    async def _seed_varied(db_session) -> tuple[str, dict[str, int]]:
        from app.domains.radius.models import Nas

        token = f"p4f{secrets.token_hex(4)}"
        base = secrets.randbelow(200) + 20
        spec = [
            ("a", True, True, ["icmp", "snmp"], "core_nas"),
            ("b", True, False, ["icmp", "radius", "dns"], "access_point"),
            ("c", False, True, ["icmp"], "switch"),
            ("d", False, False, [], None),
        ]
        created: dict[str, Nas] = {}
        for suffix, enabled, monitored, caps, role in spec:
            extra: dict = {"capabilities": caps}
            if role:
                extra["device_role"] = role
            nas = Nas(
                nasname=f"192.0.2.{base}.{len(created) + 1}",
                shortname=f"{token}{suffix}",
                secret="Secret123A1",
                is_enabled=enabled,
                is_monitored=monitored,
                extra_data=extra,
            )
            db_session.add(nas)
            created[suffix] = nas
        await db_session.commit()
        return token, {k: int(v.id) for k, v in created.items()}

    @staticmethod
    async def _filtered_ids(client, **params) -> list[int]:
        seen: list[int] = []
        cursor = None
        for _ in range(20):
            query = {"limit": 1, "sort": "id", "direction": "asc", **params}
            if cursor is not None:
                query["cursor"] = str(cursor)
            response = await client.get(PAGE_URL, params=query)
            assert response.status_code == 200, response.text
            data = response.json().get("data", response.json())
            seen.extend(int(item["id"]) for item in data["items"])
            if not data["meta"]["has_more"]:
                break
            cursor = data["meta"]["next_cursor"]
        return seen

    @pytest.mark.asyncio
    async def test_is_enabled_filter(self, async_client, db_session):
        token, ids = await self._seed_varied(db_session)
        qs = {"query": token}
        assert set(await self._filtered_ids(async_client, is_enabled=True, **qs)) == {
            ids["a"],
            ids["b"],
        }
        assert set(await self._filtered_ids(async_client, is_enabled=False, **qs)) == {
            ids["c"],
            ids["d"],
        }

    @pytest.mark.asyncio
    async def test_is_monitored_filter(self, async_client, db_session):
        token, ids = await self._seed_varied(db_session)
        got = await self._filtered_ids(
            async_client,
            is_monitored=True,
            query=token,
        )
        assert set(got) == {ids["a"], ids["c"]}

    @pytest.mark.asyncio
    async def test_capability_filter(self, async_client, db_session):
        token, ids = await self._seed_varied(db_session)
        assert set(
            await self._filtered_ids(async_client, capability="snmp", query=token),
        ) == {ids["a"]}
        assert set(
            await self._filtered_ids(async_client, capability="radius", query=token),
        ) == {ids["b"]}

    @pytest.mark.asyncio
    async def test_device_role_filter(self, async_client, db_session):
        token, ids = await self._seed_varied(db_session)
        got = await self._filtered_ids(
            async_client,
            device_role="access_point",
            query=token,
        )
        assert set(got) == {ids["b"]}

    @pytest.mark.asyncio
    async def test_combined_filters_with_cursor_traversal(
        self,
        async_client,
        db_session,
    ):
        """Filters compose with the composite keyset cursor."""
        token, ids = await self._seed_varied(db_session)
        got = await self._filtered_ids(
            async_client,
            is_enabled=False,
            capability="icmp",
            query=token,
        )
        assert set(got) == {ids["c"]}


# ==============================================================================
# [DATE: 2026-08-24] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Lock dynamic storage projection from Rust Redis state into /nas/page.
# REASON  : Redis carried verified FixedDisk percent/bytes, but the endpoint's
#           manual overlay dropped both fields and returned None to the UI.
# IMPACT  : NAS inventory API storage values and metric provenance metadata.
# REF     : NAS-SNMP-MULTIVENDOR-PROFILE-2026-08-24
# ==============================================================================
class TestNasPageStorageOverlay:
    @pytest.fixture(autouse=True)
    def _override_admin(self):
        from app.api.deps import get_current_user
        from app.main import app

        app.dependency_overrides[get_current_user] = _admin_user_factory
        yield
        app.dependency_overrides.pop(get_current_user, None)

    @pytest.mark.asyncio
    async def test_verified_storage_and_provenance_reach_page_contract(
        self,
        async_client,
        db_session,
        monkeypatch,
    ):
        from app.domains.radius.models import Nas
        from app.domains.radius.router import nas_service

        token = f"storage{secrets.token_hex(4)}"
        nas = Nas(
            nasname=f"192.0.2.{secrets.randbelow(200) + 20}.1",
            shortname=token,
            secret="Secret123A1",
        )
        db_session.add(nas)
        await db_session.commit()
        nas_id = int(nas.id)
        monkeypatch.setattr(
            nas_service,
            "_load_snmp_states",
            AsyncMock(
                return_value={
                    nas_id: {
                        "is_online": True,
                        "is_snmp_active": True,
                        "memory_percent": "4.75",
                        "storage_percent": "21.5",
                        "storage_size_bytes": "134217728",
                        "memory_metric_source": "host_resources_discovery",
                        "storage_metric_source": "host_resources_discovery",
                        "storage_semantics": "aggregate_fixed_disk",
                        "snmp_profile_version": "host-resources-v1",
                    },
                },
            ),
        )

        response = await async_client.get(
            PAGE_URL,
            params={"query": token, "limit": 1},
        )

        assert response.status_code == 200, response.text
        payload = response.json()
        item = payload.get("data", payload)["items"][0]
        assert item["memory_percent"] == 4.75
        assert item["storage_percent"] == 21.5
        assert item["storage_size_bytes"] == 134_217_728
        assert item["memory_metric_source"] == "host_resources_discovery"
        assert item["storage_metric_source"] == "host_resources_discovery"
        assert item["storage_semantics"] == "aggregate_fixed_disk"
        assert item["snmp_profile_version"] == "host-resources-v1"

    @pytest.mark.asyncio
    async def test_invalid_storage_values_are_not_exposed(
        self,
        async_client,
        db_session,
        monkeypatch,
    ):
        from app.domains.radius.models import Nas
        from app.domains.radius.router import nas_service

        token = f"invalid-storage{secrets.token_hex(4)}"
        nas = Nas(
            nasname=f"192.0.2.{secrets.randbelow(200) + 20}.2",
            shortname=token,
            secret="Secret123A1",
        )
        db_session.add(nas)
        await db_session.commit()
        nas_id = int(nas.id)
        monkeypatch.setattr(
            nas_service,
            "_load_snmp_states",
            AsyncMock(
                return_value={
                    nas_id: {
                        "is_online": True,
                        "is_snmp_active": True,
                        "storage_percent": "101.0",
                        "storage_size_bytes": "-1",
                        "storage_metric_source": "host_resources_discovery",
                    },
                },
            ),
        )

        response = await async_client.get(
            PAGE_URL,
            params={"query": token, "limit": 1},
        )

        assert response.status_code == 200, response.text
        payload = response.json()
        item = payload.get("data", payload)["items"][0]
        assert item["storage_percent"] is None
        assert item["storage_size_bytes"] is None
        assert item["storage_metric_reason"] == "invalid_storage_percent"

    @pytest.mark.asyncio
    async def test_explicit_null_memory_clears_fresh_device_status_fallback(
        self,
        async_client,
        db_session,
        monkeypatch,
    ):
        from datetime import UTC, datetime

        from app.domains.observability.models.monitoring_model import DeviceStatus
        from app.domains.radius.models import Nas
        from app.domains.radius.router import nas_service

        token = f"memory-null{secrets.token_hex(4)}"
        nas = Nas(
            nasname=f"192.0.2.{secrets.randbelow(200) + 20}.3",
            shortname=token,
            secret="Secret123A1",
        )
        db_session.add(nas)
        await db_session.commit()
        nas_id = int(nas.id)
        db_session.add(
            DeviceStatus(
                nas_id=nas_id,
                memory_percent=88.0,
                last_seen=datetime.now(UTC),
            ),
        )
        await db_session.commit()
        monkeypatch.setattr(
            nas_service,
            "_load_snmp_states",
            AsyncMock(
                return_value={
                    nas_id: {
                        "memory_percent": None,
                        "memory_metric_source": None,
                        "memory_metric_reason": "hr_storage_discovery_failed",
                    },
                },
            ),
        )

        response = await async_client.get(
            PAGE_URL,
            params={"query": token, "limit": 1},
        )

        assert response.status_code == 200, response.text
        payload = response.json()
        item = payload.get("data", payload)["items"][0]
        assert item["memory_percent"] is None
        assert item["memory_metric_source"] is None
        assert item["memory_metric_reason"] == "hr_storage_discovery_failed"


# ============================================================
# CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Add an externally observable stale-SNMP inventory regression.
# REASON      : The page must expose stale channel state even when the producer's
#               last activity flag remains true.
# RISK        : A false healthy badge can mislead operators during outages.
# MITIGATION  : Revert the page freshness projection and restore the prior contract.
# TESTING     : Authenticated /nas/page response assertion with a stale Redis sample.
# APPROVAL    : Pending backend review.
# REF         : NAS-PAGE-FRESHNESS-CONSISTENCY-2026-08-28
# ============================================================
class TestNasPageFreshness:
    @pytest.fixture(autouse=True)
    def _override_admin(self):
        from app.api.deps import get_current_user
        from app.main import app

        app.dependency_overrides[get_current_user] = _admin_user_factory
        yield
        app.dependency_overrides.pop(get_current_user, None)

    @pytest.mark.asyncio
    async def test_stale_snmp_sample_is_not_reported_as_healthy(
        self,
        async_client,
        db_session,
        monkeypatch,
    ):
        from app.domains.radius.models import Nas
        from app.domains.radius.router import nas_service

        token = f"stale-snmp{secrets.token_hex(4)}"
        nas = Nas(
            nasname=f"192.0.2.{secrets.randbelow(200) + 20}.4",
            shortname=token,
            secret="Secret123A1",
        )
        db_session.add(nas)
        await db_session.commit()
        nas_id = int(nas.id)
        stale_seen = datetime.now(UTC) - timedelta(seconds=451)
        monkeypatch.setattr(
            nas_service,
            "_load_snmp_states",
            AsyncMock(
                return_value={
                    nas_id: {
                        "is_snmp_active": True,
                        "last_seen": stale_seen.isoformat(),
                    },
                },
            ),
        )

        response = await async_client.get(
            PAGE_URL,
            params={"query": token, "limit": 1},
        )

        assert response.status_code == 200, response.text
        item = response.json().get("data", response.json())["items"][0]
        assert item["telemetry_channels"]["snmp"]["state"] == "stale"
        assert item["telemetry_channels"]["snmp"]["reason"] == "stale_sample"
        assert item["overall_freshness_state"] == "stale"
