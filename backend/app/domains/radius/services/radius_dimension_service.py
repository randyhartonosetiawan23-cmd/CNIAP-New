
from datetime import datetime, timedelta
from typing import TYPE_CHECKING, Any

from sqlalchemy import Select, func, select
from sqlalchemy.exc import SQLAlchemyError as SAError
from structlog import get_logger

from app.domains.radius.models import Nas, RadAcct
from app.domains.radius.schemas.radius_usage_dimension import (
    DimensionType,
    DimensionUsageBucket,
    Granularity,
)
from app.domains.topology.models.topology import Rack, Room, Site

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.radius_dimension")


class RadiusDimensionUsageService:
    """
    Service untuk agregasi pemakaian RADIUS per DIMENSI:
    - NAS  : per perangkat (nasipaddress / nasname)
    - SITE : per gedung
    - ROOM : per ruangan

    Output utama:
    - list[DimensionUsageBucket] → langsung siap dipakai di grafik / tabel.

    Catatan:
    - Sumber data utama: radacct (acctinputoctets/acctoutputoctets, username)
    - Join ke Nas/Site/Room hanya untuk ambil metadata (id, code, name).
    """

    # ------------------------------------------------------------------
    # Helper internal
    # ------------------------------------------------------------------
    @staticmethod
    def _compute_period_end(start: datetime, granularity: Granularity) -> datetime:
        """
        Hitung period_end berdasarkan granularity.

        Asumsi:
        - bucket_start hasil DATE_TRUNC di Postgres, sehingga:
          - 'hour'  → menit/detik = 00
          - 'day'   → jam = 00:00
          - 'week'  → awal minggu sesuai setting Postgres
          - 'month' → hari pertama bulan
        """
        if granularity == "hour":
            return start + timedelta(hours=1)
        if granularity == "day":
            return start + timedelta(days=1)
        if granularity == "week":
            return start + timedelta(weeks=1)
        if granularity == "month":
            year = start.year
            month = start.month
            if month == 12:
                # Naik ke Januari tahun berikutnya
                return start.replace(year=year + 1, month=1)
            # Tetap tanggal yang sama; aman karena DATE_TRUNC('month') → day=1
            return start.replace(month=month + 1)

        # "custom" memang tidak didukung di service ini
        msg = (
            "Granularity 'custom' tidak didukung di RadiusDimensionUsageService. "
            "Gunakan salah satu dari: hour / day / week / month."
        )
        raise ValueError(
            msg,
        )

    @staticmethod
    def _base_filters(start: datetime, end: datetime) -> tuple:
        """
        Filter dasar untuk semua query radacct: rentang waktu [start, end).
        """
        return (
            RadAcct.acctstarttime >= start,
            RadAcct.acctstarttime < end,
        )

    # ------------------------------------------------------------------
    # Entry point generic
    # ------------------------------------------------------------------
    async def get_dimension_usage(
        self,
        session: AsyncSession,
        *,
        dimension: DimensionType,
        start: datetime,
        end: datetime,
        granularity: Granularity = "day",
    ) -> list[DimensionUsageBucket]:
        """
        Ambil usage agregat per DIMENSI (NAS / SITE / ROOM) dalam rentang waktu.

        Parameter:
        - dimension   : "nas" | "site" | "room"
        - start, end  : rentang waktu (biasanya UTC, [start, end))
        - granularity : "hour" | "day" | "week" | "month"

        Output:
        - list[DimensionUsageBucket]
        """
        if start >= end:
            msg = "Parameter 'start' harus lebih kecil dari 'end'."
            raise ValueError(msg)

        if granularity == "custom":
            # Biar eksplisit: custom window diserahkan ke service lain
            msg = "Granularity 'custom' tidak didukung di method ini. Gunakan hour/day/week/month."
            raise ValueError(
                msg,
            )

        logger.info(
            "radius.dimension_usage.start",
            dimension=dimension,
            start=str(start),
            end=str(end),
            granularity=granularity,
        )

        bucket_expr = func.date_trunc(
            granularity,
            RadAcct.acctstarttime,
        ).label("period_start")

        # Pilih query builder sesuai dimension_type
        if dimension == "nas":
            stmt = self._build_query_nas(bucket_expr, start, end)
        elif dimension == "site":
            stmt = self._build_query_site(bucket_expr, start, end)
        elif dimension == "room":
            stmt = self._build_query_room(bucket_expr, start, end)
        else:  # pragma: no cover (harusnya ketangkap oleh typing Literal)
            msg = f"Dimension '{dimension}' tidak dikenal."
            raise ValueError(msg)

        try:
            res = await session.execute(stmt)
            rows = res.all()
        except SAError as e:
            logger.exception(
                "radius.dimension_usage.db_error",
                dimension=dimension,
                error=str(e),
            )
            msg = "Gagal membaca data accounting dari database."
            raise RuntimeError(msg) from e

        buckets: list[DimensionUsageBucket] = []

        for row in rows:
            (
                period_start,
                dimension_id,
                dimension_key,
                dimension_label,
                bytes_in,
                bytes_out,
                session_count,
                unique_users,
            ) = row

            # Normalisasi key/label kalau NULL (mis. NAS belum di-map ke Site/Room)
            if not dimension_key:
                if dimension == "nas":
                    dimension_key = "UNASSIGNED_NAS"
                    dimension_label = dimension_label or "Unassigned NAS"
                elif dimension == "site":
                    dimension_key = "UNASSIGNED_SITE"
                    dimension_label = dimension_label or "Unassigned Site"
                else:
                    dimension_key = "UNASSIGNED_ROOM"
                    dimension_label = dimension_label or "Unassigned Room"

            period_end = self._compute_period_end(period_start, granularity)

            bucket = DimensionUsageBucket(
                granularity=granularity,
                period_start=period_start,
                period_end=period_end,
                dimension_type=dimension,
                dimension_id=dimension_id,
                dimension_key=str(dimension_key),
                dimension_label=str(dimension_label),
                bytes_in=int(bytes_in or 0),
                bytes_out=int(bytes_out or 0),
                session_count=int(session_count or 0),
                unique_users=int(unique_users or 0),
            )
            buckets.append(bucket)

        logger.info(
            "radius.dimension_usage.success",
            dimension=dimension,
            bucket_count=len(buckets),
        )
        return buckets

    # ------------------------------------------------------------------
    # Wrapper convenience per dimensi
    # ------------------------------------------------------------------
    async def get_nas_usage(
        self,
        session: AsyncSession,
        *,
        start: datetime,
        end: datetime,
        granularity: Granularity = "day",
    ) -> list[DimensionUsageBucket]:
        return await self.get_dimension_usage(
            session=session,
            dimension="nas",
            start=start,
            end=end,
            granularity=granularity,
        )

    async def get_site_usage(
        self,
        session: AsyncSession,
        *,
        start: datetime,
        end: datetime,
        granularity: Granularity = "day",
    ) -> list[DimensionUsageBucket]:
        return await self.get_dimension_usage(
            session=session,
            dimension="site",
            start=start,
            end=end,
            granularity=granularity,
        )

    async def get_room_usage(
        self,
        session: AsyncSession,
        *,
        start: datetime,
        end: datetime,
        granularity: Granularity = "day",
    ) -> list[DimensionUsageBucket]:
        return await self.get_dimension_usage(
            session=session,
            dimension="room",
            start=start,
            end=end,
            granularity=granularity,
        )

    async def get_top_users_usage(
        self,
        session: AsyncSession,
        *,
        start: datetime,
        end: datetime,
        limit: int = 10,
    ) -> list[dict]:
        """
        Ambil Top N User berdasarkan total traffic (bytes_in + bytes_out).
        """
        filters = self._base_filters(start, end)

        # Total bytes expression
        total_bytes_expr = func.coalesce(
            func.sum(RadAcct.acctinputoctets),
            0,
        ) + func.coalesce(func.sum(RadAcct.acctoutputoctets), 0)

        stmt = (
            select(
                RadAcct.username,
                func.coalesce(func.sum(RadAcct.acctinputoctets), 0).label("bytes_in"),
                func.coalesce(func.sum(RadAcct.acctoutputoctets), 0).label("bytes_out"),
                total_bytes_expr.label("total_bytes"),
                func.count().label("session_count"),
            )
            .where(*filters)  # type: ignore
            .where(RadAcct.username.is_not(None))  # type: ignore
            .group_by(RadAcct.username)
            .order_by(total_bytes_expr.desc())
            .limit(limit)
        )

        try:
            res = await session.execute(stmt)
            rows = res.all()
        except SAError as e:
            logger.exception("radius.top_users.db_error", error=str(e))
            msg = "Gagal mengambil data top users."
            raise RuntimeError(msg) from e

        results = []
        for row in rows:
            username, bytes_in, bytes_out, total_bytes, session_count = row
            results.append(
                {
                    "username": username,
                    "bytes_in": int(bytes_in),
                    "bytes_out": int(bytes_out),
                    "total_bytes": int(total_bytes),
                    "session_count": int(session_count),
                    "total_mib": round(int(total_bytes) / (1024 * 1024), 2),
                },
            )

        return results

    # ------------------------------------------------------------------
    # Query builders per DIMENSI
    # ------------------------------------------------------------------
    def _build_query_nas(
        self,
        bucket_expr: Any,
        start: datetime,
        end: datetime,
    ) -> Select[Any]:
        """
        Agregasi per NAS (berdasarkan nasipaddress di radacct).

        Join:
        - radacct.nasipaddress → nas.nasname
        """
        filters = self._base_filters(start, end)

        return (
            select(
                bucket_expr,
                Nas.id.label("dimension_id"),  # type: ignore
                RadAcct.nasipaddress.label("dimension_key"),
                func.coalesce(Nas.shortname, RadAcct.nasipaddress).label(
                    "dimension_label",
                ),
                func.coalesce(func.sum(RadAcct.acctinputoctets), 0).label("bytes_in"),
                func.coalesce(func.sum(RadAcct.acctoutputoctets), 0).label("bytes_out"),
                func.count().label("session_count"),  # type: ignore
                func.count(func.distinct(RadAcct.username)).label("unique_users"),  # type: ignore
            )
            .select_from(RadAcct)
            .join(Nas, Nas.nasname == RadAcct.nasipaddress, isouter=True)  # type: ignore
            .where(*filters)  # type: ignore
            .group_by(
                bucket_expr,
                Nas.id,  # type: ignore
                RadAcct.nasipaddress,
                Nas.shortname,
            )
            .order_by(
                bucket_expr,
                func.coalesce(Nas.shortname, RadAcct.nasipaddress),
            )
        )

    def _build_query_site(
        self,
        bucket_expr: Any,
        start: datetime,
        end: datetime,
    ) -> Select[Any]:
        """
        Agregasi per SITE (gedung).

        Rantai join:
        - radacct → nas (via nasipaddress)
        - nas → site (via nas.site_id)
        """
        filters = self._base_filters(start, end)

        return (
            select(
                bucket_expr,
                Site.id.label("dimension_id"),  # type: ignore
                Site.code.label("dimension_key"),
                Site.name.label("dimension_label"),
                func.coalesce(func.sum(RadAcct.acctinputoctets), 0).label("bytes_in"),
                func.coalesce(func.sum(RadAcct.acctoutputoctets), 0).label("bytes_out"),
                func.count().label("session_count"),  # type: ignore
                func.count(func.distinct(RadAcct.username)).label("unique_users"),  # type: ignore
            )
            .select_from(RadAcct)
            .join(Nas, Nas.nasname == RadAcct.nasipaddress, isouter=True)  # type: ignore
            .join(Site, Site.id == Nas.site_id, isouter=True)  # type: ignore
            .where(*filters)  # type: ignore
            .group_by(
                bucket_expr,
                Site.id,  # type: ignore
                Site.code,
                Site.name,
            )
            .order_by(
                bucket_expr,
                Site.name,
            )
        )

    def _build_query_room(
        self,
        bucket_expr: Any,
        start: datetime,
        end: datetime,
    ) -> Select[Any]:
        """
        Agregasi per ROOM (ruangan).

        Rantai join:
        - radacct → nas (via nasipaddress)
        - nas → rack (via nas.rack_id)
        - rack → room (via rack.room_id)
        """
        filters = self._base_filters(start, end)

        return (
            select(
                bucket_expr,
                Room.id.label("dimension_id"),  # type: ignore
                Room.name.label("dimension_key"),
                Room.name.label("dimension_label"),
                func.coalesce(func.sum(RadAcct.acctinputoctets), 0).label("bytes_in"),
                func.coalesce(func.sum(RadAcct.acctoutputoctets), 0).label("bytes_out"),
                func.count().label("session_count"),  # type: ignore
                func.count(func.distinct(RadAcct.username)).label("unique_users"),  # type: ignore
            )
            .select_from(RadAcct)
            .join(Nas, Nas.nasname == RadAcct.nasipaddress, isouter=True)  # type: ignore
            .join(Rack, Rack.id == Nas.rack_id, isouter=True)  # type: ignore
            .join(Room, Room.id == Rack.room_id, isouter=True)  # type: ignore
            .where(*filters)  # type: ignore
            .group_by(
                bucket_expr,
                Room.id,  # type: ignore
                Room.name,
            )
            .order_by(
                bucket_expr,
                Room.name,
            )
        )


# Singleton instance
radius_dimension_usage_service = RadiusDimensionUsageService()
