# ============================================================
# CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-09-03] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Add a regression test for the active NAS RADIUS probe permission contract.
# REASON      : The probe sends a synthetic Disconnect-Request over UDP 3799 and must not be available to read-only operators.
# RISK        : A route decorator regression could expose an active control-plane operation to read-only callers.
# MITIGATION  : Inspect both registered slash variants and require Permission.RADIUS_COA.
# TESTING     : Run the focused backend pytest and Ruff checks in the backend container.
# APPROVAL    : Pending repository review.
# REF         : NAS-PROBE-RBAC-2026-09-03
# ============================================================

from app.api import deps
from app.domains.identity.models.auth_types_model import Permission
from app.domains.radius.router import router
from fastapi.routing import APIRoute


def _probe_route_permissions(path: str) -> list[Permission]:
    """Return permissions wired to the selected probe route."""
    for route in router.routes:
        if not isinstance(route, APIRoute):
            continue
        if route.path == path and "POST" in route.methods:
            return [
                dependency.call.required_permission
                for dependency in route.dependant.dependencies
                if isinstance(dependency.call, deps.PermissionChecker)
            ]
    raise AssertionError(f"Probe route was not registered: {path}")


def test_active_probe_requires_coa_permission_on_both_slash_variants() -> None:
    """Read-only RADIUS access must not authorize an active UDP probe."""
    expected = [Permission.RADIUS_COA]

    assert _probe_route_permissions("/nas/{nas_id}/probe-radius") == expected
    assert _probe_route_permissions("/nas/{nas_id}/probe-radius/") == expected
