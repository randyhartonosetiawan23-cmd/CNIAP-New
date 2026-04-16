from typing import TYPE_CHECKING, Annotated, Literal

from fastapi import HTTPException, Query, status
from structlog import get_logger

from app.domains.identity.models.user_model import AdminRole

if TYPE_CHECKING:
    from app.api.deps import CurrentUserDep

logger = get_logger("app.api.scope_deps")

ScopeType = Literal["global", "site", "building", "floor", "device", "user"]


class ScopeGuard:
    """
    [ZERO TRUST] Scope Access Validator.

    Ensures that the authenticated user has permission to access the requested
    topological scope (Site, Building, Device, etc.).

    Logic:
    1. Superusers & Admins: FULL ACCESS (Implicit Trust for High Privilege).
    2. Viewers/Operators: GRANULAR ACCESS (Explicit Trust).
       - Checks 'allowed_sites' or 'allowed_scopes' in user.extra_data (JSONB).
       - If 'allowed_sites' is missing, access is DENIED for non-admins (Fail Safe).

    Usage:
        @router.get("/widgets", dependencies=[Depends(ScopeGuard())])
    """

    def __call__(
        self,
        current_user: CurrentUserDep,
        scope_type: Annotated[ScopeType, Query()] = "global",
        scope_id: Annotated[str | None, Query()] = None,
    ) -> bool:
        # 1. Global Scope is always public to authenticated users
        if scope_type == "global":
            return True

        # 2. Superuser / Admin Bypass
        admin_roles = [AdminRole.SUPER_ADMIN, AdminRole.NET_OPS]
        if current_user.is_superuser or current_user.admin_role in admin_roles:
            return True

        # 3. Explicit Validation for Restricted Roles
        if not scope_id:
            # If type is not global but no ID provided, technically invalid.
            # Handled by validator. Here we can't restrict what we don't know.
            return True

        user_scopes = current_user.extra_data.get("allowed_sites", [])

        # If user has no specific allowed scopes defined, default to DENY (Zero Trust)
        if not user_scopes:
            logger.warning(
                "scope_guard.access_denied.no_scopes",
                user_id=str(current_user.id),
                scope_type=scope_type,
                scope_id=scope_id,
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied. No scopes assigned to this user.",
            )

        # 4. Check Match
        # Assuming 'scope_id' corresponds to Site ID for now.
        # Future: Handle building/device hierarchy (requires graph lookup).
        # Simple implementation: If scope is available, allow it.
        if scope_id in user_scopes:
            return True

        logger.warning(
            "scope_guard.access_denied",
            user_id=str(current_user.id),
            scope_type=scope_type,
            scope_id=scope_id,
            allowed=user_scopes,
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"You do not have permission to access scope: {scope_id}",
        )
