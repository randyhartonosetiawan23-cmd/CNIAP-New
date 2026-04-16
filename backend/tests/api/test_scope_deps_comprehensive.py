"""
Comprehensive tests for app/api/scope_deps.py - ScopeGuard.
"""

from __future__ import annotations

from unittest.mock import MagicMock

import pytest
from app.api.scope_deps import ScopeGuard
from app.domains.identity.models.user_model import AdminRole
from fastapi import HTTPException


def make_user(is_superuser=False, admin_role=AdminRole.VIEWER, extra_data=None):
    user = MagicMock()
    user.id = "user-123"
    user.is_superuser = is_superuser
    user.admin_role = admin_role
    user.extra_data = extra_data or {}
    return user


@pytest.fixture
def guard():
    return ScopeGuard()


class TestScopeGuardGlobalScope:
    def test_global_scope_always_allowed(self, guard):
        user = make_user()
        result = guard(user, scope_type="global", scope_id=None)
        assert result is True

    def test_global_scope_with_scope_id_still_allowed(self, guard):
        user = make_user()
        result = guard(user, scope_type="global", scope_id="site-1")
        assert result is True


class TestScopeGuardSuperuser:
    def test_superuser_bypasses_scope_check(self, guard):
        user = make_user(is_superuser=True)
        result = guard(user, scope_type="site", scope_id="site-99")
        assert result is True

    def test_admin_role_bypasses_scope_check(self, guard):
        user = make_user(is_superuser=False, admin_role=AdminRole.NET_OPS)
        result = guard(user, scope_type="building", scope_id="building-1")
        assert result is True

    def test_super_admin_role_bypasses_scope_check(self, guard):
        user = make_user(is_superuser=False, admin_role=AdminRole.SUPER_ADMIN)
        result = guard(user, scope_type="device", scope_id="device-1")
        assert result is True


class TestScopeGuardNonGlobalNoScopeId:
    def test_no_scope_id_returns_true(self, guard):
        """When scope is not global but no scope_id, return True (can't restrict)."""
        user = make_user(is_superuser=False, admin_role=AdminRole.VIEWER)
        result = guard(user, scope_type="site", scope_id=None)
        assert result is True


class TestScopeGuardAllowedScopes:
    def test_user_with_allowed_scope_passes(self, guard):
        user = make_user(
            is_superuser=False,
            admin_role=AdminRole.VIEWER,
            extra_data={"allowed_sites": ["site-1", "site-2"]},
        )
        result = guard(user, scope_type="site", scope_id="site-1")
        assert result is True

    def test_user_without_allowed_scope_raises_403(self, guard):
        user = make_user(
            is_superuser=False,
            admin_role=AdminRole.VIEWER,
            extra_data={"allowed_sites": ["site-3"]},
        )
        with pytest.raises(HTTPException) as exc:
            guard(user, scope_type="site", scope_id="site-1")
        assert exc.value.status_code == 403

    def test_user_with_no_allowed_sites_raises_403(self, guard):
        """Empty allowed_sites → deny (Zero Trust)."""
        user = make_user(
            is_superuser=False,
            admin_role=AdminRole.VIEWER,
            extra_data={},  # No allowed_sites key
        )
        with pytest.raises(HTTPException) as exc:
            guard(user, scope_type="site", scope_id="site-1")
        assert exc.value.status_code == 403
        assert "No scopes assigned" in exc.value.detail

    def test_user_with_empty_allowed_sites_raises_403(self, guard):
        user = make_user(
            is_superuser=False,
            admin_role=AdminRole.VIEWER,
            extra_data={"allowed_sites": []},
        )
        with pytest.raises(HTTPException) as exc:
            guard(user, scope_type="building", scope_id="b-1")
        assert exc.value.status_code == 403


class TestScopeType:
    def test_all_scope_types_accepted(self, guard):
        """Verify all scope types work without error for superuser."""
        user = make_user(is_superuser=True)
        for scope in ["global", "site", "building", "floor", "device", "user"]:
            result = guard(user, scope_type=scope, scope_id="id-1")
            assert result is True
