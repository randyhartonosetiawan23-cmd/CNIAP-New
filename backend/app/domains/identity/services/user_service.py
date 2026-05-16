from typing import TYPE_CHECKING, Any, ClassVar

from sqlalchemy.exc import SQLAlchemyError
from sqlmodel import func, select
from structlog import get_logger

from app.domains.identity.models.role_model import AdminRole
from app.domains.identity.models.user_model import AdminUser
from app.domains.identity.schemas.user_schema import UserCreate, UserUpdate
from app.domains.identity.services.keycloak_service import keycloak_service
from app.security.manager import get_password_hash
from app.services.base import CRUDBase

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.user")


class UserService(CRUDBase[AdminUser, UserCreate, UserUpdate]):
    """Service layer for AdminUser (NMS Admin Accounts).

    Notes:
    - This is *not* for RADIUS accounts, but internal IAM for NMS (RBAC/Zero Trust).
    - All DB operations use AsyncSession and safe commit/rollback patterns.

    """

    # Fields that should NOT be modified via generic update.
    # Modifications to these fields must go through specific methods (e.g. password service).
    PROTECTED_UPDATE_FIELDS: ClassVar[set[str]] = {
        "id",
        "hashed_password",  # Always via raw password -> hash
        "created_at",
        "created_by",
        "mfa_secret",  # [ZERO TRUST] Do not update secret via generic update
        "token_version",  # [ZERO TRUST] Internal versioning
    }

    async def _check_last_superuser_integrity(
        self,
        session: AsyncSession,
        *,
        target_user_id: int,
        is_removal: bool = False,
        new_active_status: bool | None = None,
        new_role: str | None = None,
    ) -> None:
        """[PROTECTION] Ensure we don't end up with ZERO active Super Admins.

        Rules:
        - If the target user is currently a Super Admin:
            - If we are REMOVING them: check if they are the ONLY one.
            - If we are DEACTIVATING them: check if they are the ONLY active one.
            - If we are CHANGING ROLE: check if they are the ONLY one.
        """
        # 1. Get current state of the user
        user = await session.get(AdminUser, target_user_id)
        if not user or user.admin_role != AdminRole.SUPER_ADMIN:
            # If not a super admin, no risk of exhausting super admins
            return

        # 2. Count current active super admins
        stmt = (
            select(func.count())
            .select_from(AdminUser)
            .where(
                AdminUser.admin_role == AdminRole.SUPER_ADMIN,
                AdminUser.is_active,
                AdminUser.is_deleted.is_(False),
            )
        )
        res = await session.execute(stmt)
        active_super_count = res.scalar() or 0

        # 3. Evaluate risk
        is_violating = False
        reason = ""

        if is_removal:
            if active_super_count <= 1:
                is_violating = True
                reason = "Cannot delete the last active Super Administrator."
        # We are updating
        elif new_active_status is False and active_super_count <= 1:
            is_violating = True
            reason = "Cannot deactivate the last active Super Administrator."
        elif new_role and new_role != AdminRole.SUPER_ADMIN and active_super_count <= 1:
            is_violating = True
            reason = "Cannot demote the last active Super Administrator."

        if is_violating:
            logger.error(
                "user.lockout_prevention.triggered",
                user_id=target_user_id,
                reason=reason,
                active_super_count=active_super_count,
            )
            raise ValueError(reason)

    async def get_by_username(
        self,
        session: AsyncSession,
        username: str,
    ) -> AdminUser | None:
        """Find user by username (unique).

        Username is assumed to be validated at schema layer.

        Args:
            session: Database session.
            username: Username to search.

        Returns:
            AdminUser if found, None otherwise.

        """
        # [PERF] Direct DB query - caching disabled because cached Pydantic models
        # lack ORM state needed for verify_password and relationship access
        stmt = select(AdminUser).where(AdminUser.username == username)
        res = await session.execute(stmt)
        user = res.scalars().first()

        logger.debug(
            "user.lookup_by_username",
            username=username,
            found=bool(user),
        )
        return user

    async def get_by_email(
        self,
        session: AsyncSession,
        email: str,
    ) -> AdminUser | None:
        """Find user by email (unique).

        Email should be normalized to lower-case in schema for consistency.

        Args:
            session: Database session.
            email: Email address to search.

        Returns:
            AdminUser if found, None otherwise.

        """
        # [PERF] Direct DB query - caching disabled (see above)
        stmt = select(AdminUser).where(AdminUser.email == email)
        res = await session.execute(stmt)
        user = res.scalars().first()

        logger.debug(
            "user.lookup_by_email",
            email=email,
            found=bool(user),
        )
        return user

    async def create(
        self,
        session: AsyncSession,
        *,
        obj_in: UserCreate,
        created_by: str | None = None,
    ) -> AdminUser:
        """Create a new admin user.

        Process:
        - Extract plaintext password from payload.
        - Hash password -> store in hashed_password.
        - Populate created_by metadata if available.

        Args:
            session: Database session.
            obj_in: User creation schema.
            created_by: ID/Name of the creator (for audit).

        Returns:
            Created AdminUser.

        """
        data = obj_in.model_dump(exclude_unset=True)

        # Ensure password exists in payload (enforced by schema).
        raw_password = data.pop("password")
        # [SECURE SDLC] Hash password before saving
        hashed = get_password_hash(raw_password.get_secret_value())

        db_obj = AdminUser(**data)
        db_obj.hashed_password = hashed

        if created_by and hasattr(db_obj, "created_by"):
            # type: ignore[attr-defined]
            db_obj.created_by = created_by  # type: ignore[attr-defined]

        session.add(db_obj)

        try:
            await session.commit()
        except SQLAlchemyError:
            await session.rollback()
            logger.exception(
                "user.create.failed",
                username=db_obj.username,
            )
            raise

        await session.refresh(db_obj)

        logger.info(
            "user.create.success",
            created_by=created_by,
        )

        # [ENTERPRISE] Sync to Keycloak
        try:
            await keycloak_service.sync_user(db_obj)
        except Exception:
            logger.exception("keycloak.sync.failed", user_id=db_obj.id, action="create")

        return db_obj

    async def update(
        self,
        session: AsyncSession,
        *,
        db_obj: AdminUser,
        obj_in: UserUpdate | dict[str, Any],
        updated_by: str | None = None,
    ) -> AdminUser:
        """Update user fields (partial update).

        Rules:
        - If `password` is present, it is hashed and stored in hashed_password.
        - Token version is rotated on password change (Session Revocation).
        - Protected fields (id, hashed_password, created_at, created_by) are ignored.
        - Only provided fields are updated (exclude_unset=True).

        Args:
            session: Database session.
            db_obj: Existing user object.
            obj_in: Update schema or dict.
            updated_by: ID/Name of the updater.

        Returns:
            Updated AdminUser.

        """
        if isinstance(obj_in, dict):
            data: dict[str, Any] = obj_in
        else:
            data = obj_in.model_dump(exclude_unset=True)

        # Handle password rotate
        if data.get("password"):
            raw_password = data.pop("password")
            db_obj.hashed_password = get_password_hash(raw_password.get_secret_value())
            db_obj.mark_password_changed()
            # [ZERO TRUST] Rotate token version to invalidate old sessions
            db_obj.token_version += 1
            logger.info(
                "user.password_rotated",
                user_id=db_obj.id,
                updated_by=updated_by,
            )

        # Handle MFA Enabled Toggle
        if "mfa_enabled" in data and data["mfa_enabled"] != db_obj.mfa_enabled:
            # Rotate token version if MFA status changes (Security Policy)
            db_obj.token_version += 1
            logger.info(
                "user.mfa_toggled",
                user_id=db_obj.id,
                status=data["mfa_enabled"],
                updated_by=updated_by,
            )

        # [PROTECTION] Prevent Administrative Lockout
        if "is_active" in data or "admin_role" in data:
            await self._check_last_superuser_integrity(
                session,
                target_user_id=db_obj.id,
                new_active_status=data.get("is_active"),
                new_role=data.get("admin_role"),
            )

        # Protect specific fields from mass-assignment
        for field in list(data.keys()):
            if field in self.PROTECTED_UPDATE_FIELDS:
                logger.warning(
                    "user.update.protected_field_ignored",
                    user_id=db_obj.id,
                    field=field,
                )
                data.pop(field, None)

        for field, value in data.items():
            setattr(db_obj, field, value)

        if updated_by and hasattr(db_obj, "updated_by"):
            db_obj.updated_by = updated_by  # type: ignore[attr-defined]

        session.add(db_obj)

        try:
            await session.commit()
        except SQLAlchemyError:
            await session.rollback()
            logger.exception(
                "user.update.failed",
                user_id=db_obj.id,
                username=getattr(db_obj, "username", None),
            )
            raise

        await session.refresh(db_obj)

        # [PERF] Invalidate user cache on update
        from app.core.cache import cache

        if cache.redis:
            await cache.delete(f"user:email:{db_obj.email}")
            await cache.delete(f"user:username:{db_obj.username}")

        logger.info(
            "user.update.success",
            user_id=db_obj.id,
            username=getattr(db_obj, "username", None),
        )

        # [ENTERPRISE] Sync to Keycloak
        try:
            await keycloak_service.sync_user(db_obj)
        except Exception:
            logger.exception("keycloak.sync.failed", user_id=db_obj.id, action="update")

        return db_obj

    async def create_sso_user(
        self,
        session: AsyncSession,
        *,
        email: str,
        username: str,
        first_name: str = "",
        last_name: str = "",
        role_slug: str = "user",
        sso_provider: str = "saml",
        sso_id: str | None = None,
    ) -> AdminUser:
        """Create user from SSO (SAML/OAuth) with JIT Provisioning.

        [ZERO TRUST] SSO users don't have local passwords.
        Authentication is delegated to the IdP.

        Args:
            session: Database session.
            email: User email.
            username: User username.
            first_name: First name.
            last_name: Last name.
            role_slug: Default role slug (default: "user").
            sso_provider: Provider ID (e.g., "google").
            sso_id: Unique ID from provider.

        Returns:
            Created AdminUser.

        """
        from app.domains.identity.services.role_service import role_service

        # Get role by slug
        role = await role_service.get_by_slug(session, slug=role_slug)
        role_id = role.id if role else None

        db_obj = AdminUser(
            email=email,
            username=username,
            full_name=f"{first_name} {last_name}".strip(),
            role_id=role_id,
            is_active=True,
            hashed_password="!",  # nosec B106
            sso_provider=sso_provider,
            sso_id=sso_id,
        )

        session.add(db_obj)

        try:
            await session.commit()
        except SQLAlchemyError:
            await session.rollback()
            logger.exception(
                "user.create_sso.failed",
                email=email,
                sso_provider=sso_provider,
            )
            raise

        await session.refresh(db_obj)

        logger.info(
            "user.create_sso.success",
            user_id=db_obj.id,
            email=email,
            sso_provider=sso_provider,
        )
        return db_obj

    async def rotate_token_version(
        self,
        session: AsyncSession,
        db_obj: AdminUser,
    ) -> AdminUser:
        """Force logout user by incrementing token version.
        Useful for 'Logout All Devices' feature.

        Args:
            session: Database session.
            db_obj: User object to rotate.

        Returns:
            Updated AdminUser with incremented token version.

        """
        db_obj.token_version += 1
        session.add(db_obj)
        await session.commit()
        await session.refresh(db_obj)
        return db_obj

    async def remove(
        self,
        session: AsyncSession,
        *,
        id: Any,
        hard_delete: bool = False,
    ) -> AdminUser | None:
        """Delete record with lockout protection.
        """
        # [PROTECTION] Prevent Administrative Lockout
        await self._check_last_superuser_integrity(
            session,
            target_user_id=id,
            is_removal=True,
        )

        # [ENTERPRISE] Sync delete to Keycloak
        user = await session.get(AdminUser, id)
        if user:
            try:
                await keycloak_service.delete_user(user.username)
            except Exception:
                logger.exception("keycloak.sync.failed", user_id=id, action="delete")

        return await super().remove(session, id=id, hard_delete=hard_delete)


user_service = UserService(AdminUser)
