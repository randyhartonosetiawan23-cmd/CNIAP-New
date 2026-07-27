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