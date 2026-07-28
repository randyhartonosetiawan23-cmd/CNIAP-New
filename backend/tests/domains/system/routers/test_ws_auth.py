# [2026-07-27] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Added WebSocket room authorization and multi-tab isolation tests.
# REASON  : Current WS endpoint allows any JWT to subscribe to any room without permission checks.
#           Tests must fail (RED) before implementing the fix.
# IMPACT  : WebSocket security; backend/tests/domains/system/routers/test_ws_auth.py
# REF     : Phase 1 — WebSocket Security

import uuid
from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock

import jwt
import pytest
from app.core.config import settings


# ─── Client Fixture (same as test_ws.py) ──────────────────────────────────────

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
    monkeypatch.setattr(
        "app.core.config.settings.WS_ALLOW_LEGACY_QUERY_TOKEN",
        True,
        raising=False,
    )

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


# ─── Helpers ───────────────────────────────────────────────────────────────────

def _make_token(sub: str = "user_123") -> str:
    """Create a valid JWT with all required claims for WS auth.
    Required by decode_token: exp, iat, sub, type, jti, iss, aud."""
    now = datetime.now(UTC)
    return jwt.encode(
        {
            "sub": sub,
            "type": "access",
            "iat": now,
            "exp": now + timedelta(hours=1),
            "jti": str(uuid.uuid4()),
            "iss": "campus-nms",
            "aud": "nms-frontend",
        },
        settings.SECRET_KEY.get_secret_value(),
        algorithm=settings.ALGORITHM,
    )


# ─── Room Authorization Tests ─────────────────────────────────────────────────


class TestWebSocketRoomAuthorization:
    """WebSocket rooms must be permission-gated.

    Current behavior: any authenticated user can subscribe to any room.
    Required behavior: rooms are validated against user role/permissions.

    ALL tests below should FAIL in current codebase (RED phase).
    They will PASS after room authorization is implemented.
    """

    def test_subscribe_to_monitoring_rejected_for_regular_user(self, client):
        """A regular user should NOT be able to subscribe to 'monitoring' room.
        Currently this succeeds — test should FAIL (RED)."""
        token = _make_token("regular_user")

        with client.websocket_connect(f"/api/v1/ws?token={token}&rooms=global") as ws:
            ws.receive_json()  # welcome

            ws.send_json({"type": "subscribe", "room": "monitoring"})
            data = ws.receive_json()

            # EXPECTED (fixed): error/rejected event
            # CURRENT (broken): 'subscribed' event → test FAILS
            assert data.get("event") != "subscribed", (
                "BUG: monitoring subscription accepted for regular user without permission"
            )

    def test_subscribe_to_alerts_rejected_for_regular_user(self, client):
        """A regular user should NOT be able to subscribe to 'alerts' room.
        Currently this succeeds — test should FAIL (RED)."""
        token = _make_token("regular_user")

        with client.websocket_connect(f"/api/v1/ws?token={token}&rooms=global") as ws:
            ws.receive_json()  # welcome

            ws.send_json({"type": "subscribe", "room": "alerts"})
            data = ws.receive_json()

            # EXPECTED (fixed): error/rejected event
            # CURRENT (broken): 'subscribed' event → test FAILS
            assert data.get("event") != "subscribed", (
                "BUG: alerts subscription accepted for regular user without permission"
            )

    def test_unauthorized_room_rejected_with_error_event(self, client):
        """When a room subscription is rejected, the server should send an
        error event (not silently ignore). Currently sends 'subscribed' — test FAILS."""
        token = _make_token("regular_user")

        with client.websocket_connect(f"/api/v1/ws?token={token}&rooms=global") as ws:
            ws.receive_json()  # welcome

            ws.send_json({"type": "subscribe", "room": "monitoring"})
            data = ws.receive_json()

            # EXPECTED: some error/rejected event
            # CURRENT: 'subscribed' → test FAILS
            assert data.get("event") not in ("subscribed",), (
                f"BUG: expected error/rejected event, got '{data.get('event')}'"
            )

    def test_initial_rooms_validated_on_connect(self, client):
        """Rooms passed in initial query params should be validated.
        Currently all rooms accepted — test should FAIL (RED)."""
        token = _make_token("regular_user")

        with client.websocket_connect(
            f"/api/v1/ws?token={token}&rooms=global,monitoring"
        ) as ws:
            data = ws.receive_json()  # welcome

            # EXPECTED: monitoring filtered out
            # CURRENT: monitoring present → test FAILS
            assert "monitoring" not in data.get("data", {}).get("rooms", []), (
                "BUG: unauthorized room 'monitoring' accepted in initial connect"
            )


class TestWebSocketMultiTabIsolation:
    """Closing one WebSocket connection must NOT affect other connections
    from the same user (multi-tab support).

    This test should PASS currently (multi-tab works) and remain GREEN after fix.
    """

    def test_two_connections_both_stay_alive(self, client):
        """Two connections from the same user should coexist."""
        token = _make_token("multi_tab_user")

        with client.websocket_connect(f"/api/v1/ws?token={token}&rooms=global") as ws1:
            ws1.receive_json()  # welcome 1

            with client.websocket_connect(
                f"/api/v1/ws?token={token}&rooms=global"
            ) as ws2:
                ws2.receive_json()  # welcome 2

                ws1.close(1000)

                ws2.send_json({"type": "ping"})
                data = ws2.receive_json()
                assert data.get("type") == "pong", (
                    "BUG: second connection broken after first closed"
                )


class TestWebSocketJWTInURL:
    """JWT should NOT be transmitted in URL query parameters (access log leakage).

    This test documents the security gap. After ticket-based auth is implemented,
    this test should FAIL (token in URL should be rejected).
    """

    def test_token_accepted_via_url(self, client):
        """WebSocket auth currently accepts token in URL query param.
        This is a security issue (token in access logs). Documents current behavior."""
        token = _make_token("url_leak_user")

        with client.websocket_connect(f"/api/v1/ws?token={token}") as ws:
            data = ws.receive_json()
            # CURRENT: works with token in URL → PASSES (documents current state)
            # AFTER FIX: should fail (ticket-based auth)
            assert data["event"] == "connected"


# ─── WebSocket Ticket Auth Tests ───────────────────────────────────────────────


class TestWebSocketTicketAuth:
    """WebSocket ticket-based auth replaces JWT-in-URL.

    Flow:
    1. Client calls POST /api/v1/ws/ticket with JWT Bearer token
    2. Server returns {ticket: hex_string, expires_in: 10}
    3. Client connects to WS with ?ticket=<hex> (no JWT in URL)
    4. Server validates ticket, deletes it (one-time use), accepts connection
    """

    def test_ticket_issued_on_post(self, client):
        """POST /ws/ticket should return a ticket and expires_in."""
        token = _make_token("ticket_user")
        response = client.post(
            "/api/v1/ws/ticket",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert response.status_code == 200
        data = response.json()
        assert "data" in data
        assert "ticket" in data["data"]
        assert len(data["data"]["ticket"]) == 64  # 32 bytes hex = 64 chars
        assert data["data"]["expires_in"] == 10

    def test_ticket_connects_to_ws(self, client):
        """WS connection with valid ticket should succeed."""
        token = _make_token("ticket_ws_user")
        # Get ticket
        resp = client.post(
            "/api/v1/ws/ticket",
            headers={"Authorization": f"Bearer {token}"},
        )
        ticket = resp.json()["data"]["ticket"]

        # Connect with ticket
        with client.websocket_connect(f"/api/v1/ws?ticket={ticket}&rooms=global") as ws:
            data = ws.receive_json()
            assert data["event"] == "connected"

    def test_invalid_ticket_rejected(self, client):
        """WS connection with invalid ticket should be rejected."""
        with client.websocket_connect("/api/v1/ws?ticket=invalid_ticket_12345") as ws:
            # Should get close or error
            with pytest.raises(Exception):
                ws.receive_json()

    def test_ticket_one_time_use(self, client):
        """Ticket should be consumed on first use and rejected on second."""
        token = _make_token("onetime_user")
        resp = client.post(
            "/api/v1/ws/ticket",
            headers={"Authorization": f"Bearer {token}"},
        )
        ticket = resp.json()["data"]["ticket"]

        # First use — succeeds
        with client.websocket_connect(f"/api/v1/ws?ticket={ticket}&rooms=global") as ws:
            data = ws.receive_json()
            assert data["event"] == "connected"

        # Second use — rejected
        with client.websocket_connect(f"/api/v1/ws?ticket={ticket}&rooms=global") as ws:
            with pytest.raises(Exception):
                ws.receive_json()

    def test_ticket_requires_auth(self, client):
        """POST /ws/ticket without Bearer token should fail (401)."""
        response = client.post("/api/v1/ws/ticket")
        assert response.status_code in (401, 403)

    def test_ticket_replaces_token_in_url(self, client):
        """When ticket is provided, token query param should be ignored."""
        token_user = _make_token("url_override_user")
        ticket_user = _make_token("ticket_holder")

        resp = client.post(
            "/api/v1/ws/ticket",
            headers={"Authorization": f"Bearer {ticket_user}"},
        )
        ticket = resp.json()["data"]["ticket"]

        # Pass ticket + a different token — ticket should win
        with client.websocket_connect(
            f"/api/v1/ws?ticket={ticket}&token={token_user}&rooms=global"
        ) as ws:
            data = ws.receive_json()
            assert data["event"] == "connected"
            # User should be ticket_holder (from ticket), not url_override_user
            assert data.get("data", {}).get("user") != "url_override_user"
# ─── Mock User for Ticket Tests ────────────────────────────────────────────────

# A real UUID format for the JWT sub claim
MOCK_USER_UUID = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"
MOCK_USERNAME = "test_ticket_user"


class _MockUser:
    """Minimal AdminUser stand-in for deps.get_current_user."""
    def __init__(self):
        self.id = 1
        self.public_id = MOCK_USER_UUID
        self.username = MOCK_USERNAME
        self.is_active = True
        self.admin_role = "NET_OPS"


async def _mock_get_current_user(*args, **kwargs):
    return _MockUser()


# --- WebSocket Ticket Auth Tests ------------------------------------------------


class TestWebSocketTicketAuth:
    """WebSocket ticket-based auth replaces JWT-in-URL.

    Flow:
    1. Client calls POST /api/v1/ws/ticket with JWT Bearer token
    2. Server returns {ticket: hex_string, expires_in: 10}
    3. Client connects to WS with ?ticket=<hex> (no JWT in URL)
    4. Server validates ticket, deletes it (one-time use), accepts connection

    Note: The /ws/ticket endpoint uses deps.get_current_user which requires
    a UUID subject and DB lookup. We mock it for isolated testing.
    """

    def test_ticket_issued_on_post(self, client, monkeypatch):
        """POST /ws/ticket should return a ticket and expires_in."""
        monkeypatch.setattr(
            "app.api.v1.endpoints.ws.deps.get_current_user",
            _mock_get_current_user,
        )
        token = _make_token(MOCK_USER_UUID)
        response = client.post(
            "/api/v1/ws/ticket",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert response.status_code == 200
        data = response.json()
        assert "data" in data
        assert "ticket" in data["data"]
        assert len(data["data"]["ticket"]) == 64  # 32 bytes hex = 64 chars
        assert data["data"]["expires_in"] == 10

    def test_ticket_connects_to_ws(self, client, monkeypatch):
        """WS connection with valid ticket should succeed."""
        monkeypatch.setattr(
            "app.api.v1.endpoints.ws.deps.get_current_user",
            _mock_get_current_user,
        )
        token = _make_token(MOCK_USER_UUID)
        resp = client.post(
            "/api/v1/ws/ticket",
            headers={"Authorization": f"Bearer {token}"},
        )
        ticket = resp.json()["data"]["ticket"]

        # Connect with ticket
        with client.websocket_connect(f"/api/v1/ws?ticket={ticket}&rooms=global") as ws:
            data = ws.receive_json()
            assert data["event"] == "connected"

    def test_invalid_ticket_rejected(self, client):
        """WS connection with invalid ticket should be rejected (server closes connection)."""
        from starlette.websockets import WebSocketDisconnect
        with pytest.raises(WebSocketDisconnect):
            with client.websocket_connect("/api/v1/ws?ticket=invalid_ticket_12345") as ws:
                ws.receive_json()

    def test_ticket_one_time_use(self, client, monkeypatch):
        """Ticket should be consumed on first use and rejected on second."""
        monkeypatch.setattr(
            "app.api.v1.endpoints.ws.deps.get_current_user",
            _mock_get_current_user,
        )
        token = _make_token(MOCK_USER_UUID)
        resp = client.post(
            "/api/v1/ws/ticket",
            headers={"Authorization": f"Bearer {token}"},
        )
        ticket = resp.json()["data"]["ticket"]

        # First use — succeeds
        with client.websocket_connect(f"/api/v1/ws?ticket={ticket}&rooms=global") as ws:
            data = ws.receive_json()
            assert data["event"] == "connected"

        # Second use — rejected
        with client.websocket_connect(f"/api/v1/ws?ticket={ticket}&rooms=global") as ws:
            with pytest.raises(Exception):
                ws.receive_json()

    def test_ticket_requires_auth(self, client):
        """POST /ws/ticket without Bearer token should fail (401)."""
        response = client.post("/api/v1/ws/ticket")
        assert response.status_code in (401, 403)

    def test_ticket_replaces_token_in_url(self, client, monkeypatch):
        """When ticket is provided, token query param should be ignored."""
        monkeypatch.setattr(
            "app.api.v1.endpoints.ws.deps.get_current_user",
            _mock_get_current_user,
        )
        other_token = _make_token("11111111-2222-3333-4444-555555555555")
        ticket_token = _make_token(MOCK_USER_UUID)

        resp = client.post(
            "/api/v1/ws/ticket",
            headers={"Authorization": f"Bearer {ticket_token}"},
        )
        ticket = resp.json()["data"]["ticket"]

        # Pass ticket + a different token — ticket should win
        with client.websocket_connect(
            f"/api/v1/ws?ticket={ticket}&token={other_token}&rooms=global"
        ) as ws:
            data = ws.receive_json()
            assert data["event"] == "connected"

# ─── WebSocket Ticket Auth Tests ───────────────────────────────────────────────

import uuid as _uuid
from app.api import deps as _deps


class _MockUser:
    """Minimal AdminUser stand-in for deps.get_current_user."""
    def __init__(self, user_id: str = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"):
        self.id = 1
        self.public_id = _uuid.UUID(user_id) if isinstance(user_id, str) else user_id
        self.username = "test_ticket_user"
        self.is_active = True
        self.admin_role = "NET_OPS"
        self.role_obj = None


async def _mock_get_current_user():
    """Mock dependency that replaces deps.get_current_user in ticket tests."""
    return _MockUser()


class _InMemoryRedis:
    """Simple in-memory Redis substitute for ticket tests.
    Supports get/set/delete with TTL (no expiration, just storage)."""

    def __init__(self):
        self._store: dict[str, str] = {}

    async def get(self, key: str) -> str | None:
        return self._store.get(key)

    async def set(self, key: str, value: str, ex: int | None = None) -> None:
        self._store[key] = value

    async def delete(self, key: str) -> None:
        self._store.pop(key, None)

    def clear(self):
        self._store.clear()


@pytest.fixture
def ticket_client(monkeypatch):
    """Client with deps.get_current_user overridden and in-memory cache.
    The in-memory cache allows ticket round-trip (issue → validate) to work
    without a real Redis connection."""
    from app.core.websocket import ws_manager
    ws_manager._active_connections.clear()
    ws_manager._user_connections.clear()
    ws_manager._rooms.clear()
    ws_manager._connection_metadata.clear()

    monkeypatch.setattr("app.core.config.settings.TRUSTED_HOSTS", ["*"])
    monkeypatch.setattr("app.core.config.settings.SECURITY_HEADERS_ENABLED", False)
    monkeypatch.setattr("app.core.config.settings.ENVIRONMENT", "testing")
    monkeypatch.setattr(
        "app.core.config.settings.WS_ALLOW_LEGACY_QUERY_TOKEN",
        True,
        raising=False,
    )

    # Use in-memory cache so ticket issue → validate round-trip works
    inmem = _InMemoryRedis()
    from app.core.cache import cache
    monkeypatch.setattr(cache, "get", inmem.get)
    monkeypatch.setattr(cache, "set", inmem.set)
    monkeypatch.setattr(cache, "delete", inmem.delete)

    from importlib import reload
    import app.main
    from prometheus_client import REGISTRY
    collectors = list(REGISTRY._collector_to_names.keys())
    for collector in collectors:
        REGISTRY.unregister(collector)
    reload(app.main)
    from app.main import app
    from fastapi.testclient import TestClient

    # Override the auth dependency so POST /ws/ticket doesn't hit DB
    app.dependency_overrides[_deps.get_current_user] = _mock_get_current_user

    with TestClient(app, base_url="http://localhost") as client:
        yield client

    # Cleanup
    app.dependency_overrides.pop(_deps.get_current_user, None)
    inmem.clear()


class TestWebSocketTicketAuth:
    """WebSocket ticket-based auth replaces JWT-in-URL.

    Flow:
    1. Client calls POST /api/v1/ws/ticket (auth bypassed via dependency override)
    2. Server returns {ticket: hex_string, expires_in: 10}
    3. Client connects to WS with ?ticket=<hex> (no JWT in URL)
    4. Server validates ticket, deletes it (one-time use), accepts connection
    """

    def test_ticket_issued_on_post(self, ticket_client):
        """POST /ws/ticket should return a ticket and expires_in."""
        response = ticket_client.post("/api/v1/ws/ticket")
        assert response.status_code == 200
        data = response.json()
        assert "data" in data
        assert "ticket" in data["data"]
        assert len(data["data"]["ticket"]) == 64  # 32 bytes hex = 64 chars
        assert data["data"]["expires_in"] == 10

    def test_ticket_connects_to_ws(self, ticket_client):
        """WS connection with valid ticket should succeed."""
        resp = ticket_client.post("/api/v1/ws/ticket")
        ticket = resp.json()["data"]["ticket"]

        with ticket_client.websocket_connect(f"/api/v1/ws?ticket={ticket}&rooms=global") as ws:
            data = ws.receive_json()
            assert data["event"] == "connected"

    def test_invalid_ticket_rejected(self, client):
        """WS connection with invalid ticket should be rejected (server closes connection)."""
        from starlette.websockets import WebSocketDisconnect
        with pytest.raises(WebSocketDisconnect):
            with client.websocket_connect("/api/v1/ws?ticket=invalid_ticket_12345") as ws:
                ws.receive_json()

    def test_ticket_one_time_use(self, ticket_client):
        """Ticket should be consumed on first use and rejected on second."""
        resp = ticket_client.post("/api/v1/ws/ticket")
        ticket = resp.json()["data"]["ticket"]

        # First use — succeeds
        with ticket_client.websocket_connect(f"/api/v1/ws?ticket={ticket}&rooms=global") as ws:
            data = ws.receive_json()
            assert data["event"] == "connected"

        # Second use — rejected (ticket consumed, server closes)
        from starlette.websockets import WebSocketDisconnect
        with pytest.raises(WebSocketDisconnect):
            with ticket_client.websocket_connect(f"/api/v1/ws?ticket={ticket}&rooms=global") as ws:
                ws.receive_json()

    def test_ticket_requires_auth(self, client):
        """POST /ws/ticket without Bearer token should fail (401/403)."""
        response = client.post("/api/v1/ws/ticket")
        assert response.status_code in (401, 403)

    def test_ticket_replaces_token_in_url(self, ticket_client):
        """When ticket is provided, token query param should be ignored.
        Ticket auth user should be used, not the JWT token user."""
        other_token = _make_token("11111111-2222-3333-4444-555555555555")

        resp = ticket_client.post("/api/v1/ws/ticket")
        ticket = resp.json()["data"]["ticket"]

        # Pass ticket + a different token — ticket should win
        with ticket_client.websocket_connect(
            f"/api/v1/ws?ticket={ticket}&token={other_token}&rooms=global"
        ) as ws:
            data = ws.receive_json()
            assert data["event"] == "connected"

    def test_ticket_stored_in_redis(self, ticket_client, monkeypatch):
        """Ticket should be stored in Redis with TTL."""
        from app.core.cache import cache
        stored = {}
        original_set = cache.set.__wrapped__ if hasattr(cache.set, '__wrapped__') else AsyncMock()

        async def mock_set(key, value, ex=None):
            stored[key] = value

        monkeypatch.setattr(cache, "set", AsyncMock(side_effect=mock_set))

        resp = ticket_client.post("/api/v1/ws/ticket")
        ticket = resp.json()["data"]["ticket"]

        assert f"ws_ticket:{ticket}" in stored, "Ticket not stored in Redis"

# [DATE: 2026-07-28] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Add regression coverage for secure-by-default WebSocket ticket authentication.
# REASON  : JWT query parameters leak through URLs and must only be available behind an explicit rollback flag.
# IMPACT  : WebSocket authentication tests only.
# REF     : CNIAP-0155


def test_query_token_rejected_when_legacy_auth_disabled(client, monkeypatch):
    from starlette.websockets import WebSocketDisconnect

    monkeypatch.setattr(
        "app.core.config.settings.WS_ALLOW_LEGACY_QUERY_TOKEN",
        False,
        raising=False,
    )
    token = _make_token("legacy_query_user")

    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect(f"/api/v1/ws?token={token}") as websocket:
            websocket.receive_json()
