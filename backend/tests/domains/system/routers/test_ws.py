from unittest.mock import AsyncMock

import jwt
import pytest
from app.core.config import settings


@pytest.fixture
def client(monkeypatch):
    # Mock WebSocket Manager (Best Practice: Use Real Instance with State Cleanup)
    # We import the REAL manager object.
    from app.core.websocket import ws_manager

    # CRITICAL: We DO NOT patch connect/disconnect anymore.
    # The real methods must run to populate _active_connections and _connection_metadata,
    # otherwise endpoints that rely on this state (like subscribe) will fail/error.

    # Ensure clean state before test
    ws_manager._active_connections.clear()
    ws_manager._user_connections.clear()
    ws_manager._rooms.clear()
    ws_manager._connection_metadata.clear()

    # Patch settings
    monkeypatch.setattr("app.core.config.settings.TRUSTED_HOSTS", ["*"])
    monkeypatch.setattr("app.core.config.settings.SECURITY_HEADERS_ENABLED", False)
    monkeypatch.setattr("app.core.config.settings.ENVIRONMENT", "testing")

    # Mock Redis
    from app.core.cache import cache

    monkeypatch.setattr(cache, "get", AsyncMock(return_value=None))
    monkeypatch.setattr(cache, "set", AsyncMock())
    monkeypatch.setattr(cache, "delete", AsyncMock())

    # Import app
    from importlib import reload

    import app.main
    from prometheus_client import REGISTRY

    # CRITICAL: Clear Prometheus registry to prevent "Duplicated timeseries" error
    # when reloading the app (which re-runs Instrumentator).
    # We unregister all collectors to ensure a clean slate.
    collectors = list(REGISTRY._collector_to_names.keys())
    for collector in collectors:
        REGISTRY.unregister(collector)

    # CRITICAL: Reload app.main to force recreation of the FastAPI app instance
    # This ensures it picks up the patched settings (TRUSTED_HOSTS, ENVIRONMENT)
    reload(app.main)
    from app.main import app
    from fastapi.testclient import TestClient

    # Use TestClient for WebSocket support (synchronous wrapper)
    with TestClient(app, base_url="http://localhost") as client:
        yield client


def test_websocket_anonymous(client):
    from starlette.websockets import WebSocketDisconnect

    # API now strictly rejects connections without a valid token
    with pytest.raises(WebSocketDisconnect) as exc:
        with client.websocket_connect("/api/v1/ws"):
            pass  # Should raise immediately on connect
    assert exc.value.code == 1008


def test_websocket_auth_success(client):
    # Valid Token
    token = jwt.encode(
        {"sub": "user_123"},
        settings.SECRET_KEY.get_secret_value(),
        algorithm=settings.ALGORITHM,
    )

    with client.websocket_connect(f"/api/v1/ws?token={token}") as websocket:
        data = websocket.receive_json()
        assert data["event"] == "connected"
        assert data["data"]["user_id"] == "user_123"

        # Test Ping/Pong
        websocket.send_json({"type": "ping"})
        data = websocket.receive_json()
        assert data["type"] == "pong"


def test_websocket_auth_invalid(client):
    from starlette.websockets import WebSocketDisconnect

    # Invalid Token -> Rejected
    with pytest.raises(WebSocketDisconnect) as exc:
        with client.websocket_connect("/api/v1/ws?token=invalid"):
            pass
    assert exc.value.code == 1008


def test_websocket_subscription(client):
    # Valid Token
    token = jwt.encode(
        {"sub": "user_123"},
        settings.SECRET_KEY.get_secret_value(),
        algorithm=settings.ALGORITHM,
    )

    with client.websocket_connect(f"/api/v1/ws?token={token}") as websocket:
        websocket.receive_json()  # Welcome

        # Subscribe
        websocket.send_json({"type": "subscribe", "room": "alerts"})
        data = websocket.receive_json()
        assert data["event"] == "subscribed"
        assert data["data"]["room"] == "alerts"

        # Unsubscribe
        websocket.send_json({"type": "unsubscribe", "room": "alerts"})
        data = websocket.receive_json()
        assert data["event"] == "unsubscribed"
        assert data["data"]["room"] == "alerts"


def test_websocket_stats(client):
    from app.api.deps import get_current_user
    from app.domains.identity.models.user_model import AdminRole, AdminUser
    from app.main import app as _app

    def _mock_user():
        return AdminUser(
            id=1,
            username="admin",
            email="admin@test.com",
            admin_role=AdminRole.SUPER_ADMIN,
            is_active=True,
        )

    _app.dependency_overrides[get_current_user] = _mock_user
    try:
        response = client.get("/api/v1/ws/stats")
        assert response.status_code == 200
        assert "total_connections" in response.json()
    finally:
        _app.dependency_overrides.pop(get_current_user, None)
