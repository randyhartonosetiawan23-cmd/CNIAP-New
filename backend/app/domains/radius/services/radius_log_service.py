from typing import TYPE_CHECKING

from sqlalchemy import func
from sqlalchemy.exc import SQLAlchemyError
from sqlmodel import select

from app.domains.radius.models import RadAcct, RadIPPool, RadPostAuth
from app.domains.radius.schemas.radius_logs import (
    PaginationMeta,
    RadiusAccountingListResponse,
    RadiusAccountingRead,
    RadiusAuthLogListResponse,
    RadiusAuthLogRead,
    RadiusIPLeaseListResponse,
    RadiusIPLeaseRead,
)

if TYPE_CHECKING:
    from datetime import datetime

    from sqlalchemy.ext.asyncio import AsyncSession


class RadiusLogService:
    """
    Service layer for FreeRADIUS logs (radacct, radpostauth, radippool).

    Features:
    - List accounting records (radacct) with filter & pagination.
    - List auth logs (radpostauth) with filter & pagination.
    - List IP leases (radippool) with filter & pagination.

    Notes:
    - All lists use COUNT(*) in DB for total, not python-side count.
    - Limit is normalized to prevent overly large queries.
    """

    DEFAULT_LIMIT: int = 50
    MAX_LIMIT: int = 500

    # ------------------------------------------------------------------
    # Internal helpers
    # ------------------------------------------------------------------

    @classmethod
    def _normalize_pagination(cls, limit: int, offset: int) -> tuple[int, int]:
        if limit <= 0:
            limit = cls.DEFAULT_LIMIT
        limit = min(limit, cls.MAX_LIMIT)
        offset = max(offset, 0)
        return limit, offset

    # ------------------------------------------------------------------

    async def list_accounting(
        self,
        session: AsyncSession,
        *,
        username: str | None = None,
        nas_ip: str | None = None,
        start: datetime | None = None,
        end: datetime | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> RadiusAccountingListResponse:
        """
        List radacct with optional filters:

        - username : filter per user
        - nas_ip   : filter per NAS (nasipaddress)
        - start/end: filter range of acctstarttime (optional)
        """
        limit, offset = self._normalize_pagination(limit, offset)

        base_stmt = select(RadAcct)
        count_stmt = select(func.count()).select_from(RadAcct)

        # Apply same filters to base_stmt & count_stmt
        if username:
            base_stmt = base_stmt.where(RadAcct.username == username)
            count_stmt = count_stmt.where(RadAcct.username == username)

        if nas_ip:
            base_stmt = base_stmt.where(RadAcct.nasipaddress == nas_ip)
            count_stmt = count_stmt.where(RadAcct.nasipaddress == nas_ip)

        if start:
            base_stmt = base_stmt.where(RadAcct.acctstarttime >= start)
            count_stmt = count_stmt.where(RadAcct.acctstarttime >= start)

        if end:
            base_stmt = base_stmt.where(RadAcct.acctstarttime < end)
            count_stmt = count_stmt.where(RadAcct.acctstarttime < end)

        # Ordering: newest first
        base_stmt = base_stmt.order_by(RadAcct.acctstarttime.desc())

        try:
            total = await session.scalar(count_stmt)
            total = int(total or 0)

            stmt_page = base_stmt.offset(offset).limit(limit)
            res = await session.execute(stmt_page)
            rows = res.scalars().all()
        except SQLAlchemyError as e:
            # So top layer has a clean message
            msg = "Failed to read accounting data from database."
            raise RuntimeError(msg) from e

        items = [RadiusAccountingRead.model_validate(r) for r in rows]

        meta = PaginationMeta(
            total=total,
            limit=limit,
            offset=offset,
            has_next=offset + limit < total,
            has_prev=offset > 0,
        )
        return RadiusAccountingListResponse(meta=meta, items=items)

    # ------------------------------------------------------------------
    # AUTH LOGS (radpostauth)
    # ------------------------------------------------------------------

    async def list_auth_logs(
        self,
        session: AsyncSession,
        *,
        username: str | None = None,
        since: datetime | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> RadiusAuthLogListResponse:
        """
        List radpostauth (auth results):

        - username : filter per user
        - since    : only logs after specific time
        """
        limit, offset = self._normalize_pagination(limit, offset)

        base_stmt = select(RadPostAuth)
        count_stmt = select(func.count()).select_from(RadPostAuth)

        if username:
            base_stmt = base_stmt.where(RadPostAuth.username == username)
            count_stmt = count_stmt.where(RadPostAuth.username == username)

        if since:
            base_stmt = base_stmt.where(RadPostAuth.authdate >= since)
            count_stmt = count_stmt.where(RadPostAuth.authdate >= since)

        # Auth logs are best ordered newest first
        base_stmt = base_stmt.order_by(RadPostAuth.authdate.desc())

        try:
            total = await session.scalar(count_stmt)
            total = int(total or 0)

            stmt_page = base_stmt.offset(offset).limit(limit)
            res = await session.execute(stmt_page)
            rows = res.scalars().all()
        except SQLAlchemyError as e:
            msg = "Failed to read auth logs from database."
            raise RuntimeError(msg) from e

        items = [RadiusAuthLogRead.model_validate(r) for r in rows]

        meta = PaginationMeta(
            total=total,
            limit=limit,
            offset=offset,
            has_next=offset + limit < total,
            has_prev=offset > 0,
        )
        return RadiusAuthLogListResponse(meta=meta, items=items)

    # ------------------------------------------------------------------
    # IP LEASES (radippool)
    # ------------------------------------------------------------------

    async def list_ip_leases(
        self,
        session: AsyncSession,
        *,
        username: str | None = None,
        pool_name: str | None = None,
        active_only: bool = False,
        limit: int = 50,
        offset: int = 0,
    ) -> RadiusIPLeaseListResponse:
        """
        List radippool entries (IP lease).

        Filter:
        - username    : IPs ever used by this user
        - pool_name   : only from specific pool
        - active_only : only unexpired leases (expiry_time >= now())
        """
        limit, offset = self._normalize_pagination(limit, offset)

        base_stmt = select(RadIPPool)
        count_stmt = select(func.count()).select_from(RadIPPool)

        if username:
            base_stmt = base_stmt.where(RadIPPool.username == username)
            count_stmt = count_stmt.where(RadIPPool.username == username)

        if pool_name:
            base_stmt = base_stmt.where(RadIPPool.pool_name == pool_name)
            count_stmt = count_stmt.where(RadIPPool.pool_name == pool_name)

        if active_only:
            now_expr = func.now()
            base_stmt = base_stmt.where(
                (RadIPPool.expiry_time.is_(None)) | (RadIPPool.expiry_time >= now_expr),
            )
            count_stmt = count_stmt.where(
                (RadIPPool.expiry_time.is_(None)) | (RadIPPool.expiry_time >= now_expr),
            )

        # Usually best ordered by latest lease first
        base_stmt = base_stmt.order_by(RadIPPool.expiry_time.desc())

        try:
            total = await session.scalar(count_stmt)
            total = int(total or 0)

            stmt_page = base_stmt.offset(offset).limit(limit)
            res = await session.execute(stmt_page)
            rows = res.scalars().all()
        except SQLAlchemyError as e:
            msg = "Failed to read IP lease data from database."
            raise RuntimeError(msg) from e

        items = [RadiusIPLeaseRead.model_validate(r) for r in rows]

        meta = PaginationMeta(
            total=total,
            limit=limit,
            offset=offset,
            has_next=offset + limit < total,
            has_prev=offset > 0,
        )
        return RadiusIPLeaseListResponse(meta=meta, items=items)


radius_log_service = RadiusLogService()
