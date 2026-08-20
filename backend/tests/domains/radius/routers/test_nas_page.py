# [2026-07-27] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Added cursor-based inventory endpoint tests.
# REASON  : New /nas/page endpoint must be validated with keyset pagination.
# IMPACT  : NAS inventory API tests; backend/tests/domains/radius/routers/
# REF     : Phase 3 — Cursor-based Inventory

from unittest.mock import AsyncMock, patch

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

    def test_nas_page_requires_auth(self, client):
        """Unauthenticated request should return 401."""
        response = client.get("/api/v1/radius/nas/page")
        assert response.status_code == 401

    def test_nas_page_response_schema(self, client):
        """Verify response has items + meta structure."""
        from app.api.deps import get_current_user
        from app.domains.identity.models.user_model import AdminRole, AdminUser
        from app.main import app as _app

        def _admin_user():
            return AdminUser(
                id=1, username="admin", email="admin@test.com",
                admin_role=AdminRole.SUPER_ADMIN, is_active=True,
            )

        _app.dependency_overrides[get_current_user] = _admin_user
        try:
            response = client.get("/api/v1/radius/nas/page?limit=5")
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
        finally:
            _app.dependency_overrides.pop(get_current_user, None)

    def test_nas_page_respects_limit(self, client):
        """Limit parameter should be respected."""
        from app.api.deps import get_current_user
        from app.domains.identity.models.user_model import AdminRole, AdminUser
        from app.main import app as _app

        def _admin_user():
            return AdminUser(
                id=1, username="admin", email="admin@test.com",
                admin_role=AdminRole.SUPER_ADMIN, is_active=True,
            )

        _app.dependency_overrides[get_current_user] = _admin_user
        try:
            response = client.get("/api/v1/radius/nas/page?limit=2")
            assert response.status_code == 200
            payload = response.json()
            data = payload.get("data", payload)
            assert len(data["items"]) <= 2
            assert data["meta"]["page_size"] == 2
        finally:
            _app.dependency_overrides.pop(get_current_user, None)

    def test_nas_page_limit_bounds(self, client):
        """Limit must be between 1 and 100."""
        from app.api.deps import get_current_user
        from app.domains.identity.models.user_model import AdminRole, AdminUser
        from app.main import app as _app

        def _admin_user():
            return AdminUser(
                id=1, username="admin", email="admin@test.com",
                admin_role=AdminRole.SUPER_ADMIN, is_active=True,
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