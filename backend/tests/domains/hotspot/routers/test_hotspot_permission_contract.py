# ============================================================
# CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Lock explicit RBAC permissions onto hotspot device routes.
# REASON      : The global scope guard authenticates callers but does not enforce
#               the device read/write capability required by registry operations.
# RISK        : Missing route-level RBAC permits read-only operators to mutate MAC
#               authorization state and remove RADIUS entries.
# MITIGATION  : Assert the registered FastAPI dependency metadata for read and write
#               routes before implementation and keep the permission enum centralized.
# TESTING     : Focused pytest is required; this test must fail before implementation.
# APPROVAL    : Pending repository review.
# REF         : RADIUS-SESSION-DEVICE-RBAC-2026-09-19
# ============================================================

from app.api import deps
from app.domains.hotspot.router import router
from app.domains.identity.models.auth_types_model import Permission
from fastapi.routing import APIRoute


def _device_route_permissions(path: str, method: str) -> list[Permission]:
    for route in router.routes:
        if not isinstance(route, APIRoute):
            continue
        if route.path != path or method not in route.methods:
            continue
        return [
            dependency.call.required_permission
            for dependency in route.dependant.dependencies
            if isinstance(dependency.call, deps.PermissionChecker)
        ]
    raise AssertionError(f"Device route was not registered: {method} {path}")


def test_device_read_routes_require_device_read_permission() -> None:
    expected = [Permission.DEVICE_READ]

    assert _device_route_permissions("/devices", "GET") == expected
    assert _device_route_permissions("/devices/by-mac", "GET") == expected


def test_device_mutation_routes_require_device_write_permission() -> None:
    expected = [Permission.DEVICE_WRITE]

    assert _device_route_permissions("/devices/{device_id}", "PATCH") == expected
    assert _device_route_permissions("/devices/{device_id}", "DELETE") == expected
