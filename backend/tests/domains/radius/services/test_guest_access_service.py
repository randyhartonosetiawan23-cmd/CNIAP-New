# [DATE: 2026-07-27] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Add regression coverage for global, per-NAS fallback, and inactive guest profiles.
# REASON  : Guest onboarding must resolve one active RadiusProfile or fail closed.
# IMPACT  : GuestAccessService policy precedence and serialization contract.
# REF     : GUEST-POLICY-PER-NAS-2026-07-27

from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from app.domains.hotspot.router import _require_guest_policy_admin
from app.domains.identity.models.role_model import AdminRole
from app.domains.radius.services.guest_access_service import guest_access_service
from fastapi import HTTPException


@pytest.mark.asyncio
async def test_resolve_global_active_profile() -> None:
    profile = SimpleNamespace(id=11, name="Guest", is_active=True)
    session = AsyncMock()
    session.get.return_value = profile

    policy = await guest_access_service.resolve_guest_profile(
        session,
        guest_policy_mode="global",
        global_profile_id=11,
    )

    assert policy.is_configured is True
    assert policy.source == "global"
    assert policy.effective_group == "Guest"


@pytest.mark.asyncio
async def test_per_nas_without_assignment_falls_back_to_global() -> None:
    nas = SimpleNamespace(
        id=7,
        nasname="192.0.2.7",
        is_deleted=False,
        guest_radius_profile_id=None,
    )
    profile = SimpleNamespace(id=11, name="Guest", is_active=True)
    session = AsyncMock()
    session.get.side_effect = [nas, profile]

    policy = await guest_access_service.resolve_guest_profile(
        session,
        guest_policy_mode="per_nas",
        global_profile_id=11,
        nas_id=7,
    )

    assert policy.is_configured is True
    assert policy.source == "global"
    assert "using global default" in (policy.warning or "")


@pytest.mark.asyncio
async def test_inactive_global_profile_fails_closed() -> None:
    profile = SimpleNamespace(id=12, name="Disabled Guest", is_active=False)
    session = AsyncMock()
    session.get.return_value = profile

    policy = await guest_access_service.resolve_guest_profile(
        session,
        guest_policy_mode="global",
        global_profile_id=12,
    )

    assert policy.is_configured is False
    assert policy.is_active is False
    assert policy.to_dict()["effective_group"] == "Disabled Guest"


def test_guest_policy_inventory_rejects_viewer() -> None:
    current_user = SimpleNamespace(admin_role=AdminRole.VIEWER)

    with pytest.raises(HTTPException) as exc_info:
        _require_guest_policy_admin(current_user)

    assert exc_info.value.status_code == 403


def test_guest_policy_inventory_allows_network_operator() -> None:
    current_user = SimpleNamespace(admin_role=AdminRole.NET_OPS)

    _require_guest_policy_admin(current_user)
