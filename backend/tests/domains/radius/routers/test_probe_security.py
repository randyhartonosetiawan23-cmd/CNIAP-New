# [2026-07-27] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Added RADIUS probe permission documentation test.
# REASON  : Probe endpoint uses RADIUS_READ but performs active Disconnect-Request.
#           Documents the permission model for future security hardening.
# IMPACT  : Backend RADIUS probe security documentation; backend/tests/domains/radius/routers/
# REF     : Phase 1 — RADIUS Probe Security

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
    """The RADIUS probe endpoint sends a Disconnect-Request (UDP 3799).
    This is an ACTIVE operation, not read-only.
    Current: uses RADIUS_READ. Required: RADIUS_COA or dedicated diagnostic permission.

    Tests below verify the current permission model and document the security gap.
    """

    def test_viewer_rejected_from_probe(self, client):
        """VIEWER (no RADIUS_READ) is correctly rejected from probe endpoint.
        Returns 403 — permission check works for unauthorized users."""
        from app.api.deps import get_current_user
        from app.domains.identity.models.user_model import AdminRole, AdminUser
        from app.main import app as _app

        def _viewer_user():
            return AdminUser(
                id=10, username="viewer", email="viewer@test.com",
                admin_role=AdminRole.VIEWER, is_active=True,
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

    def test_probe_permission_model_documented(self):
        """Document that probe uses RADIUS_READ permission, not RADIUS_COA.
        This means users with RADIUS_READ can trigger active network probes.
        After fix: should use RADIUS_COA or a dedicated diagnostic permission."""
        from app.domains.identity.models.auth_types_model import Permission

        assert hasattr(Permission, "RADIUS_READ"), "RADIUS_READ permission must exist"
        assert hasattr(Permission, "RADIUS_COA"), "RADIUS_COA permission must exist"
        # The probe endpoint uses RADIUS_READ (documented in source at router.py:703)
        # After fix: should use RADIUS_COA or a dedicated diagnostic permission