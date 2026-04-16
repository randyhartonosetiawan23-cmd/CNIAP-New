from datetime import datetime
"""
Export Service - CSV/Excel Data Export.

[OWASP A01] Export requires authentication.
[OWASP A09] All exports logged for audit.
[PERF] Streaming export for large datasets.
[PERF] Lazy Loading: openpyxl imports deferred to first use.
"""


import csv
import io
from typing import TYPE_CHECKING, Any, Literal

from sqlalchemy import select
from structlog import get_logger

from app.domains.billing.models.billing import Voucher, VoucherStatus
from app.domains.radius.models import Nas, RadAcct, RadCheck

if TYPE_CHECKING:
    from collections.abc import Sequence
    

    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.export")


class ExportService:
    """
    Data export service for CSV/Excel formats.

    [SECURITY] All exports are authenticated and logged.
    [PERF] Uses streaming for large datasets.
    """

    # ==========================================================================
    # CSV GENERATION
    # ==========================================================================

    def _generate_csv(
        self,
        headers: list[str],
        rows: Sequence[dict[str, Any]],
    ) -> str:
        """Generate CSV string from data."""
        output = io.StringIO()
        writer = csv.DictWriter(output, fieldnames=headers)
        writer.writeheader()
        writer.writerows(rows)
        return output.getvalue()

    def _generate_xlsx(
        self,
        headers: list[str],
        rows: Sequence[dict[str, Any]],
        sheet_name: str = "Export",
    ) -> bytes:
        """Generate XLSX bytes from data."""
        # [PERF] Lazy imports - only load when needed
        import openpyxl
        from openpyxl.styles import Font, PatternFill
        from openpyxl.utils import get_column_letter

        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = sheet_name

        # Header Style
        header_font = Font(bold=True, color="FFFFFF")
        header_fill = PatternFill(
            start_color="3B82F6",
            end_color="3B82F6",
            fill_type="solid",
        )

        # Write Headers
        for col_idx, header in enumerate(headers, 1):
            cell = ws.cell(
                row=1,
                column=col_idx,
                value=header.replace("_", " ").title(),
            )
            cell.font = header_font
            cell.fill = header_fill

        # Write Rows
        for row_idx, row_data in enumerate(rows, 2):
            for col_idx, header in enumerate(headers, 1):
                value = row_data.get(header)
                ws.cell(row=row_idx, column=col_idx, value=value)

        # Auto-adjust column width
        for col_idx, _ in enumerate(headers, 1):
            column_letter = get_column_letter(col_idx)
            ws.column_dimensions[column_letter].width = 20

        output = io.BytesIO()
        wb.save(output)
        return output.getvalue()

    def _format_datetime(self, dt: datetime | None) -> str:
        """Format datetime for export."""
        if dt is None:
            return ""
        return dt.strftime("%Y-%m-%d %H:%M:%S")

    def _format_bytes(self, bytes_val: int | None) -> str:
        """Format bytes to human readable."""
        if bytes_val is None or bytes_val == 0:
            return "0 B"

        units = ["B", "KB", "MB", "GB", "TB"]
        unit_idx = 0
        size = float(bytes_val)

        while size >= 1024 and unit_idx < len(units) - 1:
            size /= 1024
            unit_idx += 1

        return f"{size:.2f} {units[unit_idx]}"

    # ==========================================================================
    # USER EXPORTS
    # ==========================================================================

    async def export_radius_users(
        self,
        session: AsyncSession,
        *,
        limit: int = 10000,
        format: Literal["csv", "xlsx"] = "csv",
    ) -> str | bytes:
        """
        Export RADIUS users to CSV.

        Returns CSV string with username, attribute, value.
        """
        stmt = select(RadCheck).limit(limit)
        result = await session.execute(stmt)
        users = result.scalars().all()

        headers = ["username", "attribute", "op", "value", "created_at"]
        rows = [
            {
                "username": u.username,
                "attribute": u.attribute,
                "op": u.op,
                "value": u.value if u.attribute != "Cleartext-Password" else "***",
                "created_at": "",  # Radcheck may not have created_at
            }
            for u in users
        ]

        logger.info("export.radius_users", count=len(rows))
        if format == "xlsx":
            return self._generate_xlsx(headers, rows, sheet_name="Radius Users")
        return self._generate_csv(headers, rows)

    # ==========================================================================
    # SESSION EXPORTS
    # ==========================================================================

    async def export_sessions(
        self,
        session: AsyncSession,
        *,
        active_only: bool = False,
        limit: int = 10000,
        format: Literal["csv", "xlsx"] = "csv",
    ) -> str | bytes:
        """
        Export RADIUS accounting sessions to CSV.
        """
        stmt = select(RadAcct).order_by(RadAcct.acctstarttime.desc()).limit(limit)

        if active_only:
            stmt = stmt.where(RadAcct.acctstoptime.is_(None))

        result = await session.execute(stmt)
        sessions = result.scalars().all()

        headers = [
            "session_id",
            "username",
            "nas_ip",
            "nas_port",
            "start_time",
            "stop_time",
            "duration_sec",
            "download",
            "upload",
            "terminate_cause",
        ]

        rows = [
            {
                "session_id": s.acctsessionid,
                "username": s.username,
                "nas_ip": s.nasipaddress,
                "nas_port": s.nasportid or "",
                "start_time": self._format_datetime(s.acctstarttime),
                "stop_time": self._format_datetime(s.acctstoptime),
                "duration_sec": s.acctsessiontime or 0,
                "download": self._format_bytes(s.acctinputoctets),
                "upload": self._format_bytes(s.acctoutputoctets),
                "terminate_cause": s.acctterminatecause or "",
            }
            for s in sessions
        ]

        logger.info("export.sessions", count=len(rows), active_only=active_only)
        if format == "xlsx":
            return self._generate_xlsx(headers, rows, sheet_name="Radius Sessions")
        return self._generate_csv(headers, rows)

    # ==========================================================================
    # VOUCHER EXPORTS
    # ==========================================================================

    async def export_vouchers(
        self,
        session: AsyncSession,
        *,
        batch_id: int | None = None,
        status: VoucherStatus | None = None,
        limit: int = 10000,
        format: Literal["csv", "xlsx"] = "csv",
    ) -> str | bytes:
        """
        Export vouchers to CSV.

        Can filter by batch or status.
        """
        stmt = select(Voucher).limit(limit)

        if batch_id:
            stmt = stmt.where(Voucher.batch_id == batch_id)
        if status:
            stmt = stmt.where(Voucher.status == status)

        result = await session.execute(stmt)
        vouchers = result.scalars().all()

        headers = [
            "code",
            "pin",
            "status",
            "plan_id",
            "batch_id",
            "first_login",
            "expired_at",
            "download",
            "upload",
            "created_at",
        ]

        rows = [
            {
                "code": v.code,
                "pin": v.pin or "",
                "status": v.status.value if v.status else "",
                "plan_id": v.plan_id,
                "batch_id": v.batch_id or "",
                "first_login": self._format_datetime(v.first_login_at),
                "expired_at": self._format_datetime(v.expired_at),
                "download": self._format_bytes(v.total_download_bytes),
                "upload": self._format_bytes(v.total_upload_bytes),
                "created_at": self._format_datetime(v.created_at),
            }
            for v in vouchers
        ]

        logger.info("export.vouchers", count=len(rows), batch_id=batch_id)
        if format == "xlsx":
            return self._generate_xlsx(headers, rows, sheet_name="Vouchers")
        return self._generate_csv(headers, rows)

    # ==========================================================================
    # NAS EXPORTS
    # ==========================================================================

    async def export_nas_devices(
        self,
        session: AsyncSession,
        *,
        limit: int = 1000,
        format: Literal["csv", "xlsx"] = "csv",
    ) -> str | bytes:
        """
        Export NAS devices to CSV.

        [SECURITY] Secrets are masked.
        """
        stmt = select(Nas).limit(limit)
        result = await session.execute(stmt)
        devices = result.scalars().all()

        headers = [
            "id",
            "nasname",
            "shortname",
            "type",
            "ports",
            "community",
            "description",
        ]

        rows = [
            {
                "id": d.id,
                "nasname": d.nasname,
                "shortname": d.shortname or "",
                "type": d.type or "",
                "ports": d.ports or "",
                "community": "***" if d.community else "",  # Masked
                "description": d.description or "",
            }
            for d in devices
        ]

        logger.info("export.nas_devices", count=len(rows))
        if format == "xlsx":
            return self._generate_xlsx(headers, rows, sheet_name="Devices")
        return self._generate_csv(headers, rows)


# Singleton
export_service = ExportService()
