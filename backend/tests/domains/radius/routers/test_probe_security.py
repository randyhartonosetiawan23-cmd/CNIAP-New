# ============================================================
# CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-09-03] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Update RADIUS probe security regression coverage for the CoA permission contract.
# REASON      : The probe sends an active Disconnect-Request over UDP 3799 and must be separated from read-only access.
# RISK        : Stale documentation tests could conceal a regression in the active control-plane authorization boundary.
# MITIGATION  : Assert viewer rejection and inspect both registered route variants for Permission.RADIUS_COA.
# TESTING     : Focused backend pytest and Ruff checks in the backend container.
# APPROVAL    : Pending repository review.
# REF         : NAS-PROBE-RBAC-2026-09-03
# ============================================================

from unittest.mock import AsyncMock

import pytest

# ─── Client Fixture ────────────────────────────────────────────────────────────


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


# ─── Tests ─────────────────────────────────────────────────────────────────────

PROBE_ENDPOINT = "/api/v1/radius/nas/99999/probe-radius"


class TestRADIUSProbePermission:
    """The RADIUS probe sends an active Disconnect-Request over UDP 3799.

    It requires the dedicated RADIUS_COA permission rather than read-only access.
    """

    def test_viewer_rejected_from_probe(self, client):
        """VIEWER (no RADIUS_READ) is correctly rejected from probe endpoint.
        Returns 403 — permission check works for unauthorized users."""
        from app.api.deps import get_current_user
        from app.domains.identity.models.user_model import AdminRole, AdminUser
        from app.main import app as _app

        def _viewer_user():
            return AdminUser(
                id=10,
                username="viewer",
                email="viewer@test.com",
                admin_role=AdminRole.VIEWER,
                is_active=True,
            )

        _app.dependency_overrides[get_current_user] = _viewer_user
        try:
            response = client.post(PROBE_ENDPOINT)
            # VIEWER has no RADIUS_READ → 403 Forbidden
            assert response.status_code == 403, (
                f"Expected 403 for VIEWER, got {response.status_code}"
            )
        finally:
            _app.dependency_overrides.pop(get_current_user, None)

    def test_probe_permission_model_uses_coa(self):
        """Both registered probe routes require the active-operation permission."""
        from app.api import deps
        from app.domains.identity.models.auth_types_model import Permission
        from app.main import app as _app
        from fastapi.routing import APIRoute

        for path in (
            "/api/v1/radius/nas/{nas_id}/probe-radius",
            "/api/v1/radius/nas/{nas_id}/probe-radius/",
        ):
            route = next(
                route
                for route in _app.routes
                if isinstance(route, APIRoute) and route.path == path
            )
            permissions = [
                dependency.call.required_permission
                for dependency in route.dependant.dependencies
                if isinstance(dependency.call, deps.PermissionChecker)
            ]
            assert permissions == [Permission.RADIUS_COA]
