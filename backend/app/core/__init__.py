"""
[AUDIT] Core System Initialization - Role-Based Access Control (RBAC) Setup.

* Purpose:
- Initialize system roles (Super Admin, Network Ops, Viewer)
- Synchronize permissions dengan enum Permission
- Idempotent setup untuk database seeding

[OWASP A01] Broken Access Control Prevention:
- Pre-defined role hierarchy
- Granular permission system
- System role protection (cannot be deleted)

[ZERO-TRUST] Principle of Least Privilege:
- Viewer role: Read-only access
- Net Ops: Operational permissions only
- Super Admin: Full access (audit logged)
"""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select
from structlog import get_logger

from app.domains.identity.models.auth_types_model import Permission
from app.domains.identity.models.role_model import Role

if TYPE_CHECKING:
    pass

logger = get_logger("seed.system_roles")

# ==============================================================================
# SYSTEM ROLES DEFINITION (RBAC Hierarchy)
# ==============================================================================

# [ZERO-TRUST] Principle of Least Privilege
# * Each role has minimal permissions required for their function
# * Permissions are explicitly defined (no wildcards)
# * System roles cannot be deleted by users

SYSTEM_ROLES: list[dict[str, Any]] = [
    {
        "name": "Super Administrator",
        "slug": "super_admin",
        "description": "Full system access - ALL operations permitted",
        # [RISK] Full access: semua permission yang ada di enum
        # * Only for trusted system administrators
        # * All actions audited in security log
        "permissions": [p.value for p in Permission],
        "is_privileged": True,  # Extra audit logging
    },
    {
        "name": "Network Operations",
        "slug": "net_ops",
        "description": "Network management and monitoring - Operational access",
        # [OWASP A01] Limited to network operations only
        # * Can manage devices and view telemetry
        # * Cannot modify IAM or system config
        "permissions": [
            Permission.DEVICE_READ.value,
            Permission.DEVICE_WRITE.value,
            Permission.DEVICE_CONFIG.value,
            Permission.RADIUS_READ.value,
            Permission.TELEMETRY_READ.value,
            Permission.IAM_READ.value,  # View only, no write
        ],
        "is_privileged": False,
    },
    {
        "name": "Viewer / Intern",
        "slug": "viewer",
        "description": "Read-only access - Monitoring and reporting only",
        # [ZERO-TRUST] Minimal permissions
        # * Read-only access to devices and telemetry
        # * No write permissions whatsoever
        # * Ideal untuk intern, auditor, atau monitoring dashboard
        "permissions": [
            Permission.DEVICE_READ.value,
            Permission.TELEMETRY_READ.value,
        ],
        "is_privileged": False,
    },
]


# ==============================================================================
# ROLE INITIALIZATION FUNCTION
# ==============================================================================


async def init_system_roles(
    session: AsyncSession,
    *,
    force_sync_permissions: bool = True,
) -> dict[str, int]:
    """
    [AUDIT] Initialize/synchronize system roles dalam database.

    * Features:
    - Idempotent: Safe to call multiple times
    - Auto-sync permissions jika enum berubah
    - Marks roles as `is_system_role=True` for protection
    - Comprehensive audit logging

    Args:
        session: Database session
        force_sync_permissions: Auto-update permissions if enum changes

    Returns:
        Summary dictionary: {"created": int, "updated": int, "skipped": int}

    Raises:
        SQLAlchemyError: If database operation fails

    Example:
        async with get_session() as session:
            result = await init_system_roles(session)
            logger.info("Roles initialized", **result)
    """
    created_count = 0
    updated_count = 0
    skipped_count = 0

    try:
        for role_def in SYSTEM_ROLES:
            slug = role_def["slug"]

            # [PERF] Check if role already exists
            stmt = select(Role).where(Role.slug == slug)
            result = await session.execute(stmt)
            existing = result.scalar_one_or_none()

            if existing is None:
                # [AUDIT] Create new system role
                role = Role(
                    name=role_def["name"],
                    slug=slug,
                    description=role_def.get("description", ""),
                    permissions=role_def["permissions"],
                    is_system=True,
                )
                session.add(role)
                created_count += 1

                logger.info(
                    "role.seed.created",
                    slug=slug,
                    name=role_def["name"],
                    permissions_count=len(role_def["permissions"]),
                    is_privileged=role_def.get("is_privileged", False),
                )
            else:
                # [AUDIT] Update existing role
                changed = False

                # [SECURITY] Ensure system role flag is preserved
                if not existing.is_system:
                    existing.is_system = True
                    changed = True
                    logger.warning(
                        "role.seed.system_flag_restored",
                        slug=slug,
                        reason="System role flag was missing",
                    )

                # [AUDIT] Sync permissions if requested
                if force_sync_permissions:
                    new_perms = sorted(role_def["permissions"])
                    old_perms = sorted(existing.permissions or [])

                    if new_perms != old_perms:
                        # [SECURITY] Permission enum has changed
                        existing.permissions = role_def["permissions"]
                        changed = True

                        # [AUDIT] Log permission changes
                        added = set(new_perms) - set(old_perms)
                        removed = set(old_perms) - set(new_perms)

                        logger.info(
                            "role.seed.permissions_synced",
                            slug=slug,
                            old_count=len(old_perms),
                            new_count=len(new_perms),
                            added=list(added) if added else [],
                            removed=list(removed) if removed else [],
                        )

                # [PERF] Only update if actually changed
                if changed:
                    session.add(existing)
                    updated_count += 1
                else:  # !! FIX TRY300: Use else block
                    skipped_count += 1
                    logger.debug("role.seed.no_change", slug=slug)

        # [SECURITY] Commit all changes atomically
        await session.commit()

    except SQLAlchemyError as e:
        # [SECURITY] Rollback on any database error
        await session.rollback()

        logger.exception(
            "role.seed.failed",
            error=str(e),
            error_type=type(e).__name__,
        )

        # Re-raise for calling code to handle
        raise
    else:
        # !! FIX TRY300: Return in else block (executes only if no exception)
        # [AUDIT] Summary logging
        logger.info(
            "role.seed.summary",
            created=created_count,
            updated=updated_count,
            skipped=skipped_count,
            total_defined=len(SYSTEM_ROLES),
            status="success",
        )

        return {
            "created": created_count,
            "updated": updated_count,
            "skipped": skipped_count,
        }


# ==============================================================================
# PERMISSION AUDIT UTILITIES
# ==============================================================================


def get_all_permissions() -> list[str]:
    """
    [AUDIT] Get list of all available permissions.

    Returns:
        List of all permission values from enum

    Example:
        perms = get_all_permissions()
        logger.info("Available permissions", count=len(perms), perms=perms)
    """
    return [p.value for p in Permission]


def validate_role_permissions(role_permissions: list[str]) -> dict[str, Any]:
    """
    [SECURITY] Validate role permissions against defined enum.

    Args:
        role_permissions: List of permission strings to validate

    Returns:
        Validation result dictionary with 'valid', 'invalid', 'unknown'

    Example:
        result = validate_role_permissions(["device:read", "invalid:perm"])
        if result["unknown"]:
            logger.warning("Unknown permissions", perms=result["unknown"])
    """
    all_perms = set(get_all_permissions())
    role_perms = set(role_permissions)

    valid = role_perms & all_perms
    unknown = role_perms - all_perms

    return {
        "valid": list(valid),
        "unknown": list(unknown),
        "is_valid": len(unknown) == 0,
        "validation_passed": len(unknown) == 0,
    }


# ==============================================================================
# EXPORTS
# ==============================================================================

__all__ = [
    "SYSTEM_ROLES",
    "get_all_permissions",
    "init_system_roles",
    "validate_role_permissions",
]
