from __future__ import annotations

from datetime import UTC, datetime
from typing import TYPE_CHECKING, Any, TypeVar

from fastapi.encoders import jsonable_encoder
from pydantic import BaseModel
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm.attributes import flag_modified
from sqlalchemy.sql import func
from sqlmodel import SQLModel, select
from structlog import get_logger

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

# Generic Type Variables
ModelType = TypeVar("ModelType", bound=SQLModel)
CreateSchemaType = TypeVar("CreateSchemaType", bound=BaseModel)
UpdateSchemaType = TypeVar("UpdateSchemaType", bound=BaseModel)

logger = get_logger("service.base")

# Field yang dianggap "dilindungi" dan tidak boleh di-update via generic CRUD
_PROTECTED_FIELDS: set[str] = {
    "id",
    "created_at",
    "created_by",
    "updated_at",
}


class CRUDBase[
    ModelType: SQLModel,
    CreateSchemaType: BaseModel,
    UpdateSchemaType: BaseModel,
]:
    """CRUD object with default methods for Create, Read, Update, Delete.

    Secure SDLC Notes:
    - Does not update sensitive fields (id, created_at, created_by, updated_at).
    - Handles IntegrityError: detailed logging, generic message to caller.
    - Light audit trail: `created_by`, `updated_by`, `updated_at` if columns exist.
    """

    def __init__(self, model: type[ModelType]) -> None:
        # SQLModel / declarative model class
        self.model = model

    # ------------------------------------------------------------------
    # READ
    # ------------------------------------------------------------------

    async def get(self, session: AsyncSession, id: Any) -> ModelType | None:
        """Retrieve a single record by primary key.
        """
        return await session.get(self.model, id)

    async def get_multi(
        self,
        session: AsyncSession,
        *,
        skip: int = 0,
        limit: int = 100,
    ) -> list[ModelType]:
        """Retrieve multiple records with simple offset/limit pagination.
        Suitable for internal use / dropdowns / lightweight listings.
        """
        stmt = select(self.model)

        # [SECURE SDLC] Default hide soft-deleted items
        if hasattr(self.model, "is_deleted"):
            stmt = stmt.where(self.model.is_deleted.is_(False))

        stmt = stmt.offset(skip).limit(limit)
        result = await session.execute(stmt)
        return list(result.scalars().all())

    async def get_multi_with_total(
        self,
        session: AsyncSession,
        *,
        skip: int = 0,
        limit: int = 100,
        filter_soft_deleted: bool = True,
    ) -> tuple[list[ModelType], int]:
        """Versi dengan total count (untuk pagination di UI).
        Optimized dengan COUNT(*) dan dukungan Soft Delete.

        Return: (items, total)
        """
        # Build Base Query
        stmt_base = select(self.model)

        # [SECURE SDLC] Default hide soft-deleted items
        if filter_soft_deleted and hasattr(self.model, "is_deleted"):
            stmt_base = stmt_base.where(self.model.is_deleted.is_(False))

        # 1. Query Total (Count Optimized)
        stmt_count = select(func.count()).select_from(stmt_base.subquery())
        result_count = await session.execute(stmt_count)
        total = result_count.scalar_one()

        # 2. Query Items (Paged)
        stmt_items = stmt_base.offset(skip).limit(limit)
        result_items = await session.execute(stmt_items)
        items = result_items.scalars().all()

        return items, total

    # ------------------------------------------------------------------
    # CREATE
    # ------------------------------------------------------------------

    async def create(
        self,
        session: AsyncSession,
        *,
        obj_in: CreateSchemaType,
        created_by: str | None = None,
    ) -> ModelType:
        """Create data dengan proteksi Audit & Error Handling.

        - Mengisi `created_by` jika kolom tersedia di model.
        - Commit & refresh otomatis.
        - Menangani IntegrityError dan menulis log dengan structlog.
        """
        obj_in_data = obj_in if isinstance(obj_in, dict) else obj_in.model_dump()

        # [SECURITY] Handle SecretStr and other pydantic objects for SQLAlchemy
        for field, value in obj_in_data.items():
            if hasattr(value, "get_secret_value"):
                obj_in_data[field] = value.get_secret_value()

        db_obj = self.model(**obj_in_data)  # type: ignore[call-arg]

        # [AUDIT TRAIL] Inject creator username jika ada kolom created_by
        if created_by and hasattr(db_obj, "created_by"):
            db_obj.created_by = created_by

        session.add(db_obj)

        try:
            await session.commit()
            await session.refresh(db_obj)
            return db_obj
        except IntegrityError as e:
            await session.rollback()
            logger.exception(
                "db.create.integrity_error",
                model=getattr(self.model, "__tablename__", self.model.__name__),
                error=str(e.orig),
            )
            # Bungkus pesan agar tidak terlalu bocor ke client
            msg = "Constraint violation (duplicate key / referensi tidak valid)."
            raise ValueError(
                msg,
            ) from e
        except Exception as e:  # pragma: no cover - generic safety net
            await session.rollback()
            logger.exception(
                "db.create.failed",
                model=getattr(self.model, "__tablename__", self.model.__name__),
                error=str(e),
            )
            raise

    # ------------------------------------------------------------------
    # UPDATE
    # ------------------------------------------------------------------

    async def update(
        self,
        session: AsyncSession,
        *,
        db_obj: ModelType,
        obj_in: UpdateSchemaType | dict[str, Any],
        updated_by: str | None = None,
    ) -> ModelType:
        """Update partial untuk sebuah object.

        - Mengabaikan field yang tidak ada di model.
        - Tidak menyentuh field sensitif (_PROTECTED_FIELDS).
        - Mengisi `updated_at` (UTC) dan `updated_by` jika tersedia.
        """
        obj_data = jsonable_encoder(db_obj)

        if isinstance(obj_in, dict):
            update_data = obj_in
        else:
            update_data = obj_in.model_dump(exclude_unset=True)

        for field, value in update_data.items():
            if field in _PROTECTED_FIELDS:
                # Lindungi field yang tidak boleh di-update lewat CRUD generic
                continue
            if field not in obj_data:
                # Field tak dikenal di model → lewati
                continue

            # [SECURITY] Handle SecretStr and other pydantic objects for SQLAlchemy
            if hasattr(value, "get_secret_value"):
                value = value.get_secret_value()  # noqa: PLW2901

            # [2026-05-13] Antigravity
            # CHANGE  : Enforce explicit flag_modified on mutable JSON/array attributes during CRUD update.
            # REASON  : SQLAlchemy/SQLModel unit-of-work fails to detect inline modifications or dictionary reassignments on JSONB columns natively without manual dirty marking.
            # IMPACT  : database_persistence, nas_interface_info, jsonb_columns
            # REF     : TELEMETRY-WAN-PERSISTENCE
            setattr(db_obj, field, value)
            if isinstance(value, (dict, list)):
                try:
                    flag_modified(db_obj, field)
                except Exception:  # noqa: S110
                    pass

        # Audit ringan: updated_at & updated_by (kalau ada di model)
        if hasattr(db_obj, "updated_at"):
            db_obj.updated_at = datetime.now(UTC)

        if updated_by and hasattr(db_obj, "updated_by"):
            db_obj.updated_by = updated_by

        session.add(db_obj)

        try:
            await session.commit()
            await session.refresh(db_obj)
            return db_obj
        except IntegrityError as e:
            await session.rollback()
            logger.exception(
                "db.update.integrity_error",
                model=getattr(self.model, "__tablename__", self.model.__name__),
                error=str(e.orig),
            )
            msg = "Constraint violation saat update data."
            raise ValueError(msg) from e
        except Exception as e:  # pragma: no cover
            await session.rollback()
            logger.exception(
                "db.update.failed",
                model=getattr(self.model, "__tablename__", self.model.__name__),
                error=str(e),
            )
            raise

    # ------------------------------------------------------------------
    # DELETE (Hard Delete)
    # ------------------------------------------------------------------

    async def remove(
        self,
        session: AsyncSession,
        *,
        id: Any,
        hard_delete: bool = False,
    ) -> ModelType | None:
        """Delete record.
        Default: Soft Delete (jika model mendukung `is_deleted`).
        Force: Hard Delete (jika `hard_delete=True` atau model tidak support soft delete).
        """
        obj = await session.get(self.model, id)
        if obj is None:
            return None

        try:
            # [SECURE SDLC] Prefer Soft Delete untuk Audit Trail
            if not hard_delete and hasattr(obj, "is_deleted"):
                obj.is_deleted = True

                # Set deleted_at timestamp if exists
                if hasattr(obj, "deleted_at"):
                    obj.deleted_at = datetime.now(UTC)

                # NOTE: Context passing via updated_by parameter in update() method
                # For delete, use remove(..., deleted_by=username) if model supports it
                session.add(obj)
            else:
                # Hard Delete (Purge)
                await session.delete(obj)

            await session.commit()
            return obj
        except IntegrityError as e:
            await session.rollback()
            logger.exception(
                "db.delete.integrity_error",
                model=getattr(self.model, "__tablename__", self.model.__name__),
                error=str(e.orig),
            )
            msg = "Tidak bisa menghapus data karena masih direferensikan (constraint)."
            raise ValueError(
                msg,
            ) from e
        except Exception as e:  # pragma: no cover
            await session.rollback()
            logger.exception(
                "db.delete.failed",
                model=getattr(self.model, "__tablename__", self.model.__name__),
                error=str(e),
            )
            raise
