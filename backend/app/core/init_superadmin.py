"""Auto-create Super Admin on First Startup.

[SECURITY - CRITICAL]
This module ensures a super admin exists when the app starts FIRST TIME ONLY.
Security controls:
1. ONLY runs if ZERO admin users exist in database
2. Can be disabled via DISABLE_AUTO_SUPERADMIN=true environment variable
3. Audit logs every attempt (success, skip, or failure)
4. New admin MUST change password on first login
5. Password is generated securely if not provided in environment

This is the HIGHEST privilege operation - handle with extreme caution.
"""

import os
import secrets
import string
import sys
from uuid import uuid4

# [PATCH] Python 3.14 Compatibility
try:
    from app import patch_314
except ImportError:
    # If not in path, try to find backend root
    from pathlib import Path
    sys.path.append(str(Path(__file__).resolve().parent.parent.parent))
    try:
        from app import patch_314  # noqa: F401
    except ImportError:
        pass

import structlog
from sqlmodel import func, select

from app.core.datetime_utils import utcnow
from app.db.session import async_session_factory
from app.domains.identity.models.user_model import AdminUser
from app.security.manager import get_password_hash

logger = structlog.get_logger(__name__)


def generate_secure_password(length: int = 24) -> str:
    """Generate a cryptographically secure random password."""
    alphabet = string.ascii_letters + string.digits + "!@#$%^&*"
    return "".join(secrets.choice(alphabet) for _ in range(length))


async def ensure_superadmin_exists() -> bool:
    """[SECURITY - CRITICAL] Create default super admin ONLY if no admin users exist.

    Security Controls:
    1. Environment variable DISABLE_AUTO_SUPERADMIN=true prevents execution
    2. Only creates if COUNT(admin_users) == 0 (absolute zero)
    3. Forces password change on first login
    4. Full audit logging
    5. [2026] Hardened: try/except wraps all operations to prevent silent startup crash.

    Returns:
        bool: True if a new super admin was created, False if skipped or failed.

    """
    try:
        return await _ensure_superadmin_exists_internal()
    except Exception:
        logger.exception(
            "superadmin.init.failed",
            reason="Unexpected exception during superadmin initialization",
            action="Check model configuration and database connectivity",
        )
        return False


async def _ensure_superadmin_exists_internal() -> bool:
    """Internal implementation — called by ensure_superadmin_exists()."""
    # [SECURITY] Environment kill switch - allows disabling after first run
    if os.getenv("DISABLE_AUTO_SUPERADMIN", "").lower() in ("true", "1", "yes"):
        logger.info(
            "superadmin.auto_create.disabled",
            reason="DISABLE_AUTO_SUPERADMIN environment variable is set",
        )
        return False

    async with async_session_factory() as session:
        # [SECURITY] Count ALL admin users - must be exactly ZERO
        count_result = await session.execute(
            select(func.count()).select_from(AdminUser),
        )
        total_admins = count_result.scalar() or 0

        if total_admins > 0:
            logger.debug(
                "superadmin.auto_create.skipped",
                reason="Admin users already exist",
                existing_count=total_admins,
            )
            return False

        # [CRITICAL] No admins exist - create the first super admin
        # [SECURITY] Get credentials from environment - NO hardcoded fallbacks
        username = os.getenv("FIRST_SUPERUSER_USERNAME")
        email = os.getenv("FIRST_SUPERUSER_EMAIL")

        # [SECURITY] Validate required credentials are provided
        if not username or not email:
            missing = []
            if not username:
                missing.append("FIRST_SUPERUSER_USERNAME")
            if not email:
                missing.append("FIRST_SUPERUSER_EMAIL")
            logger.error(
                "superadmin.auto_create.failed",
                reason="Missing required environment variables",
                missing_vars=missing,
                action="Set these in deployment/environments/dev/backend.env",
            )
            return False

        # [SECURITY] Use provided password or generate a secure one
        password = os.getenv("FIRST_SUPERUSER_PASSWORD")
        source_type = "environment"

        if not password:
            password = generate_secure_password()
            source_type = "auto_generated"
            # Log the generated password ONCE for initial setup
            # In production, this should go to a secure secrets manager
            logger.critical(
                "superadmin.password.generated",
                message="AUTO-GENERATED PASSWORD - SAVE THIS SECURELY",
                username=username,
                password=password,  # Only logged once during initial setup
                warning="This password will NOT be shown again!",
            )

        hashed = get_password_hash(password)

        admin = AdminUser(
            public_id=uuid4(),
            username=username,
            email=email,
            hashed_password=hashed,
            full_name="Super Administrator",
            admin_role="super_admin",
            is_active=True,
            is_deleted=False,
            must_rotate_password=True,  # FORCE password change on first login
            require_password_change=True,  # [FIX] Ensure consistent flag for Frontend
            created_at=utcnow(),
        )

        session.add(admin)
        await session.commit()

        # [AUDIT] Log successful creation
        logger.warning(
            "superadmin.created",
            username=username,
            email=email,
            password_source=source_type,
            must_rotate_password=True,
            security_note="Password change required on first login",
            action="SET DISABLE_AUTO_SUPERADMIN=true AFTER INITIAL SETUP",
        )

        return True
