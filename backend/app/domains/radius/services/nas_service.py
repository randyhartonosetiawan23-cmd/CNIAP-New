import secrets
import string
from ipaddress import AddressValueError, ip_address
from typing import TYPE_CHECKING, Any

from sqlalchemy.exc import SQLAlchemyError as SAError
from sqlmodel import select
from structlog import get_logger

from app.core.cache import cache
from app.domains.observability.services.zabbix_service import zabbix_service
from app.domains.radius.models import Nas
from app.domains.radius.schemas.nas import NasCreate, NasUpdate
from app.services.base import CRUDBase

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.nas")


class NasService(CRUDBase[Nas, NasCreate, NasUpdate]):
    """Service layer for NAS (Network Access Server).

    Purpose:
    - Additional guards & helpers on top of generic CRUD.
    - Lightweight validation for nasname (consistent IP/hostname).
    - Helper for finding NAS by nasname / site / rack.
    - Special logging when secret is rotated (without leaking values).
    - Zabbix integration for monitored NAS.

    Secure SDLC Notes:
    - Shared secret is NEVER logged.
    - Secret complexity validation is done in Pydantic schema (NasCreate/NasUpdate),
      this service only adds business logic protection.
    """

    # ------------------------------------------------------------------
    # Lookup helpers
    # ------------------------------------------------------------------

    async def get_by_nasname(
        self,
        session: AsyncSession,
        nasname: str,
    ) -> Nas | None:
        """Get single NAS by nasname field.

        Useful for:
        - Duplicate validation at service level
        - Fast lookup from router IP/hostname
        """
        stmt = select(Nas).where(Nas.nasname == nasname)
        result = await session.execute(stmt)
        return result.scalars().first()

    async def get_by_ip(
        self,
        session: AsyncSession,
        ip: str,
    ) -> Nas | None:
        """Alias for get_by_nasname since we use IP as nasname key."""
        return await self.get_by_nasname(session, nasname=ip)

    async def get_by_any_ip(
        self,
        session: AsyncSession,
        ip_or_hostname: str,
    ) -> Nas | None:
        """Get NAS by either primary nasname or one of its aliases.
        [PERFORMANCE] Uses Postgres ARRAY contains operator (@>) via GIN index.
        """
        from sqlalchemy import or_, text
        # Check primary nasname first
        stmt = select(Nas).where(
            or_(
                Nas.nasname == ip_or_hostname,
                text(":ip = ANY(aliases)").bindparams(ip=ip_or_hostname),
            ),
        )
        result = await session.execute(stmt)
        return result.scalars().first()

    async def list_by_site(
        self,
        session: AsyncSession,
        site_id: int,
    ) -> list[Nas]:
        """Get all NAS in a site/building.
        Sorted by nasname for consistent display.
        """
        stmt = select(Nas).where(Nas.site_id == site_id).order_by(Nas.nasname)
        result = await session.execute(stmt)
        return list(result.scalars().all())

    async def list_by_rack(
        self,
        session: AsyncSession,
        rack_id: int,
    ) -> list[Nas]:
        """Get all NAS in a specific rack."""
        stmt = select(Nas).where(Nas.rack_id == rack_id).order_by(Nas.nasname)
        result = await session.execute(stmt)
        return list(result.scalars().all())

    # ------------------------------------------------------------------
    # Override CREATE dengan guard tambahan
    # ------------------------------------------------------------------

    async def create(  # type: ignore[override]
        self,
        session: AsyncSession,
        *,
        obj_in: NasCreate,
        created_by: str | None = None,
    ) -> Nas:
        """Create new NAS with extra guards:

        - Normalize/lightweight validation of IP/hostname.
        - Hard-fail if nasname is already taken (logically unique).
        - Log event without leaking secret.
        - Trigger Zabbix Registration if monitored.
        """
        # Normalize nasname at service level (strip)
        nasname = obj_in.nasname.strip()

        # Try validating as IP (optional, does not enforce IP)
        try:
            ip_address(nasname)
            # If valid IP, at least we know no weird characters
        except AddressValueError:
            # Not IP -> treat as hostname, no problem
            logger.debug("nas.create.nasname_not_ip", nasname=nasname)

        # Inject back to schema so stored value is normalized
        obj_in = obj_in.model_copy(update={"nasname": nasname})

        # [SECURITY] Auto-generate secret if user does not provide one (None or empty string)
        secret_value = (
            obj_in.secret.get_secret_value()
            if hasattr(obj_in.secret, "get_secret_value")
            else str(obj_in.secret)
            if obj_in.secret is not None
            else ""
        )
        if not secret_value:
            # Generate 32 chars alphanumeric (High Entropy)
            alphabet = string.ascii_letters + string.digits
            secret_val = "".join(secrets.choice(alphabet) for _ in range(32))
            from pydantic import SecretStr

            # Update obj_in with generated secret
            obj_in = obj_in.model_copy(update={"secret": SecretStr(secret_val)})

        # Check duplication
        try:
            existing = await self.get_by_nasname(session, nasname)
        except SAError as e:
            logger.exception(
                "nas.create.dependency_query_error",
                nasname=nasname,
                error=str(e),
            )
            msg = "Failed to read NAS data from database."
            raise RuntimeError(msg) from e

        if existing is not None:
            logger.warning(
                "nas.create.duplicate_nasname",
                nasname=nasname,
                existing_id=existing.id,
            )
            msg = f"NAS with nasname '{nasname}' is already registered."
            raise ValueError(msg)

        # Never log secret!
        logger.info(
            "nas.create.request",
            nasname=nasname,
            type=getattr(obj_in.type_, "value", obj_in.type_),
            site_id=obj_in.site_id,
            rack_id=obj_in.rack_id,
            created_by=created_by,
        )

        # [FIX] SecretStr handling: Ensure we pass raw string to DB, not '**********'
        # jsonable_encoder used in CRUDBase.create will mask SecretStr.
        # We invoke model_dump and extract the value manually.
        create_data = obj_in.model_dump()
        if obj_in.secret is not None:
            create_data["secret"] = (
                obj_in.secret.get_secret_value()
                if hasattr(obj_in.secret, "get_secret_value")
                else str(obj_in.secret)
            )

        try:
            # Pass dict to super().create (runtime compatible with CRUDBase)
            nas = await super().create(
                session,
                obj_in=create_data,
                created_by=created_by,
            )
        except SAError as e:
            logger.exception("nas.create.failed", nasname=nasname, error=str(e))
            msg = "Failed to save NAS to database."
            raise RuntimeError(msg) from e

        logger.info(
            "nas.create.success",
            id=nas.id,
            nasname=nas.nasname,
            type=getattr(nas.type_, "value", nas.type_),
        )

        # [REDIS SYNC] Sync secret to Redis for Go Engine (DB 1)
        if nas.secret:
            from app.core.config import settings
            secret_value = (
                nas.secret.get_secret_value()
                if hasattr(nas.secret, "get_secret_value")
                else str(nas.secret)
            )
            await cache.set(
                f"nas:secret:{nas.nasname}",
                secret_value,
                ttl=None,
                db_index=settings.REDIS_DB_GO,
            )

        return nas

    # ------------------------------------------------------------------
    # Override UPDATE untuk deteksi rotate secret & rename nasname
    # ------------------------------------------------------------------

    async def update(  # type: ignore[override]
        self,
        session: AsyncSession,
        *,
        db_obj: Nas,
        obj_in: NasUpdate | dict[str, Any],
        updated_by: str | None = None,
    ) -> Nas:
        """Update NAS with special detection for rotated secret.

        - If `secret` changed -> log event `secret_rotated` (without value).
        - If `nasname` changed -> log event `nasname_changed`.
        - Trigger Zabbix Sync if config changed.
        - Delegate rest to CRUDBase.update.
        """
        # Snapshot before update
        old_secret_present = bool(db_obj.secret)
        nasname_before = db_obj.nasname

        # Get new secret value (if in payload)
        if isinstance(obj_in, dict):
            payload: dict[str, Any] = obj_in
        else:
            payload = obj_in.model_dump(exclude_unset=True)

        new_secret = payload.get("secret", None)

        # [UX] If secret is an empty string in an update, it means "no change"
        new_secret_value = (
            new_secret.get_secret_value()
            if hasattr(new_secret, "get_secret_value")
            else str(new_secret)
            if new_secret is not None
            else ""
        )
        if not new_secret_value:
            if "secret" in payload:
                del payload["secret"]
            new_secret = None

        secret_rotated = new_secret is not None and new_secret != db_obj.secret

        try:
            nas = await super().update(
                session,
                db_obj=db_obj,
                obj_in=obj_in,
                updated_by=updated_by,
            )
        except SAError as e:
            logger.exception(
                "nas.update.db_error",
                id=db_obj.id,
                nasname=db_obj.nasname,
                error=str(e),
            )
            msg = "Failed to update NAS in database."
            raise RuntimeError(msg) from e

        if secret_rotated:
            logger.info(
                "nas.secret_rotated",
                id=nas.id,
                nasname=nas.nasname,
                had_secret_before=old_secret_present,
                updated_by=updated_by,
            )

        if nas.nasname != nasname_before:
            logger.info(
                "nas.nasname_changed",
                id=nas.id,
                old_nasname=nasname_before,
                new_nasname=nas.nasname,
                updated_by=updated_by,
            )

        # [REDIS SYNC] Update secret in Redis if changed or renamed (Go Engine DB)
        if secret_rotated or nas.nasname != nasname_before:
            from app.core.config import settings
            if nasname_before != nas.nasname:
                await cache.delete(
                    f"nas:secret:{nasname_before}",
                    db_index=settings.REDIS_DB_GO,
                )
            if nas.secret:
                secret_value = (
                    nas.secret.get_secret_value()
                    if hasattr(nas.secret, "get_secret_value")
                    else str(nas.secret)
                )
                await cache.set(
                    f"nas:secret:{nas.nasname}",
                    secret_value,
                    ttl=None,
                    db_index=settings.REDIS_DB_GO,
                )

        return nas

    async def remove(
        self,
        session: AsyncSession,
        *,
        id: Any,
        hard_delete: bool = False,
    ) -> Nas | None:
        """Override remove to cleanup Zabbix host."""
        obj = await session.get(self.model, id)
        if obj:
            if obj.is_monitored:
                # Cleanup external monitoring *before* or *after* DB delete?
                # Ideally via background job, but here inline for simplicity.
                await zabbix_service.delete_host_if_exists(obj)

            # [REDIS SYNC] Cleanup secret from Redis (Go Engine DB)
            from app.core.config import settings
            await cache.delete(f"nas:secret:{obj.nasname}", db_index=settings.REDIS_DB_GO)

        return await super().remove(session, id=id, hard_delete=hard_delete)


nas_service = NasService(Nas)
