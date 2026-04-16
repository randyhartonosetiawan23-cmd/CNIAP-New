
import csv
import io
import logging
from datetime import UTC, datetime
from typing import TYPE_CHECKING, Any

from jinja2 import Environment, FileSystemLoader
from sqlalchemy import case, func, select

from app.domains.analytics.schemas.report_schema import (
    ReportFormat,
    ReportRequest,
    ReportResult,
    ReportType,
)
from app.domains.billing.models.billing import Voucher, VoucherStatus
from app.domains.radius.models import RadAcct, RadPostAuth

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = logging.getLogger(__name__)

# Basic HTML Template (Inline for now, better in separate file)

# Template constants removed in favor of HTML files in app/templates/reports/


class ReportService:
    def __init__(self) -> None:
        self.env = Environment(
            loader=FileSystemLoader("app/templates"),
            autoescape=True,  # [SEC] S701: Prevent XSS
        )
        # Using inline template for simplicity for now

    async def generate_report(
        self,
        session: AsyncSession,
        request: ReportRequest,
    ) -> ReportResult:
        logger.info("Generating report: %s (%s)", request.report_type, request.format)

        # 2. Select Template
        template_name = "reports/base_report.html"  # Fallback

        if request.report_type == ReportType.SLA:
            data = await self._fetch_sla_data(
                session,
                request.start_date,
                request.end_date,
            )
            template_name = "reports/sla_report.html"

        elif request.report_type == ReportType.SECURITY:
            data = await self._fetch_security_data(
                session,
                request.start_date,
                request.end_date,
            )
            template_name = "reports/security_report.html"

        elif request.report_type == ReportType.VOUCHER:
            data = await self._fetch_voucher_data(
                session,
                request.start_date,
                request.end_date,
            )
            template_name = "reports/voucher_report.html"

        elif request.report_type == ReportType.CAPACITY:
            data = await self._fetch_capacity_data(
                session,
                request.start_date,
                request.end_date,
            )
            template_name = "reports/capacity_report.html"

        else:
            # Default to Usage
            data = await self._fetch_usage_data(
                session,
                request.start_date,
                request.end_date,
            )
            template_name = "reports/usage_report.html"

        # 3. Format Data
        if request.format == ReportFormat.PDF:
            content = self._generate_pdf(data, request, template_name)
            content_type = "application/pdf"
            ext = "pdf"
        elif request.format == ReportFormat.CSV:
            content = self._generate_csv(data)
            content_type = "text/csv"
            ext = "csv"
        else:
            msg = f"Format {request.format} not supported"
            raise ValueError(msg)

        filename = f"report_{request.report_type}_{request.start_date.strftime('%Y%m%d')}.{ext}"

        return ReportResult(
            filename=filename,
            content_type=content_type,
            report_type=request.report_type,
            generated_at=datetime.now(tz=UTC),
            data=content,
        )

    async def _fetch_usage_data(
        self,
        session: AsyncSession,
        start: datetime,
        end: datetime,
    ) -> list[dict[str, Any]]:
        """
        Aggregate usage by user for the given period.
        """
        stmt = (
            select(
                RadAcct.username,
                func.count(RadAcct.radacctid).label("sessions"),
                func.sum(RadAcct.acctsessiontime).label("duration"),
                func.sum(RadAcct.acctinputoctets).label("input"),
                func.sum(RadAcct.acctoutputoctets).label("output"),
            )
            .where(
                RadAcct.acctstarttime >= start,
                RadAcct.acctstarttime <= end,
            )
            .group_by(RadAcct.username)
            .order_by(func.sum(RadAcct.acctinputoctets).desc())
            .limit(100)  # Top 100 users
        )

        res = await session.execute(stmt)
        rows = res.all()

        results = []
        for row in rows:
            username = row.username
            sessions = row.sessions
            duration = row.duration
            input_val = row.input
            output_val = row.output

            input_mb = round((input_val or 0) / (1024 * 1024), 2)
            output_mb = round((output_val or 0) / (1024 * 1024), 2)
            duration_hours = round((duration or 0) / 3600, 2)

            results.append(
                {
                    "username": username,
                    "sessions": sessions,
                    "duration": duration_hours,
                    "download_mb": input_mb,
                    "upload_mb": output_mb,
                    "total_mb": input_mb + output_mb,
                },
            )

        return results

    async def _fetch_sla_data(
        self,
        session: AsyncSession,
        start: datetime,
        end: datetime,
    ) -> dict[str, Any]:
        """
        Fetch SLA data with real Zabbix integration for uptime and latency.
        """
        # Default values in case Zabbix is unavailable
        uptime = 99.99
        avg_latency = 0.0
        total_incidents = 0

        # Try to get real data from Zabbix
        try:
            from app.domains.observability.services.zabbix_service import zabbix_service

            # Calculate period in hours for Zabbix SLA query
            period_hours = max(1, int((end - start).total_seconds() / 3600))

            # Get SLA/availability data from Zabbix
            # Zabbix stores availability in sla.get API or via host availability
            sla_data = await zabbix_service.client.get_sla_report(
                period_hours=period_hours,
            )
            if sla_data and "availability" in sla_data:
                uptime = sla_data["availability"]

            # Get average latency from icmpping items
            latency_data = await zabbix_service.client.get_avg_latency(
                period_hours=period_hours,
                item_key="icmppingsec",
            )
            if latency_data:
                # Convert seconds to ms
                avg_latency = round(latency_data * 1000, 2)

            # Get incident count from Zabbix problems
            problems = await zabbix_service.get_problems(
                severity_min=3,
                limit=1000,  # Warning and above
            )
            # Filter by time range
            start_ts = int(start.timestamp())
            end_ts = int(end.timestamp())
            total_incidents = len(
                [p for p in problems if start_ts <= int(p.get("clock", 0)) <= end_ts],
            )

        except Exception as e:
            logger.warning("Failed to fetch Zabbix SLA data: %s", e)
            # Continue with defaults

        # Calculate Auth Success Rate from RadPostAuth
        stmt_total = select(func.count()).where(
            RadPostAuth.authdate >= start,
            RadPostAuth.authdate <= end,
        )
        total = (await session.execute(stmt_total)).scalar() or 0

        stmt_success = select(func.count()).where(
            RadPostAuth.authdate >= start,
            RadPostAuth.authdate <= end,
            RadPostAuth.reply == "Access-Accept",
        )
        success = (await session.execute(stmt_success)).scalar() or 0

        rate = round((success / total * 100), 2) if total > 0 else 100.0

        return {
            "uptime_percent": uptime,
            "auth_success_rate": rate,
            "total_incidents": total_incidents,
            "avg_latency_ms": avg_latency,
        }

    async def _fetch_security_data(
        self,
        session: AsyncSession,
        start: datetime,
        end: datetime,
    ) -> dict[str, Any]:
        # Top Auth Failures
        stmt = (
            select(
                RadPostAuth.username,
                func.count().label("count"),
                func.max(RadPostAuth.authdate).label("last_attempt"),
            )
            .where(
                RadPostAuth.authdate >= start,
                RadPostAuth.authdate <= end,
                RadPostAuth.reply != "Access-Accept",
            )
            .group_by(RadPostAuth.username)
            .order_by(func.count().desc())
            .limit(10)
        )
        failures = (await session.execute(stmt)).all()

        return {
            "top_failures": [
                {
                    "username": f.username,
                    "count": f.count,
                    "last_attempt": f.last_attempt,
                }
                for f in failures
            ],
        }

    async def _fetch_voucher_data(
        self,
        session: AsyncSession,
        start: datetime,
        end: datetime,
    ) -> list[dict[str, Any]]:
        # Voucher stats per batch
        # Re-construct stmt with case
        stmt = select(
            Voucher.batch_id,
            func.count().label("total"),
            func.sum(case((Voucher.status == VoucherStatus.ACTIVE, 1), else_=0)).label(  # type: ignore
                "active",
            ),
            func.sum(case((Voucher.status == VoucherStatus.EXPIRED, 1), else_=0)).label(  # type: ignore
                "expired",
            ),
            # func.sum(case((Voucher.status == VoucherStatus.USED, 1), else_=0)).label(
            #     "exhausted"
            # ),
            func.literal(0).label("exhausted"),
            func.sum(
                func.coalesce(Voucher.total_download_bytes, 0)
                + func.coalesce(Voucher.total_upload_bytes, 0),
            ).label("traffic"),  # type: ignore
        ).group_by(Voucher.batch_id)

        rows = (await session.execute(stmt)).all()

        results = []
        for r in rows:
            results.append(
                {
                    "batch_id": r.batch_id or "N/A",
                    "total": r.total,
                    "active": r.active or 0,
                    "expired": r.expired or 0,
                    "exhausted": r.exhausted or 0,
                    "total_gb": round((r.traffic or 0) / (1024**3), 2),
                },
            )
        return results

    async def _fetch_capacity_data(
        self,
        session: AsyncSession,
        start: datetime,
        end: datetime,
    ) -> list[dict[str, Any]]:
        # Capacity trend by day
        # Group by date(acctstarttime)
        stmt = (
            select(
                func.date(RadAcct.acctstarttime).label("date"),
                func.count().label("sessions"),
                func.count(func.distinct(RadAcct.username)).label("users"),  # type: ignore
                func.sum(RadAcct.acctinputoctets + RadAcct.acctoutputoctets).label(  # type: ignore
                    "traffic",
                ),
            )
            .where(RadAcct.acctstarttime >= start, RadAcct.acctstarttime <= end)  # type: ignore
            .group_by(func.date(RadAcct.acctstarttime))
            .order_by(func.date(RadAcct.acctstarttime))
        )

        rows = (await session.execute(stmt)).all()

        return [
            {
                "date": str(r.date),
                "sessions": r.sessions,
                "users": r.users,
                "traffic_gb": round((r.traffic or 0) / (1024**3), 2),
            }
            for r in rows
        ]

    def _generate_pdf(
        self,
        data: dict | list,
        request: ReportRequest,
        template_name: str,
    ) -> bytes:
        # Lazy import WeasyPrint to keep core lightweight
        try:
            from weasyprint import HTML
        except ImportError:
            logger.exception(
                "WeasyPrint not installed. Install with 'uv sync --extra reporting'",
            )
            msg = "PDF generation library not found. Please install the 'reporting' optional dependency group."
            raise RuntimeError(
                msg,
            ) from None

        try:
            template = self.env.get_template(template_name)
        except Exception:
            logger.exception("Template not found: %s", template_name)
            msg = f"Report template {template_name} is missing"
            raise RuntimeError(msg) from None

        html_content = template.render(
            title=f"{request.report_type.value.title()} Usage Report",
            generated_at=datetime.now(tz=UTC).strftime("%Y-%m-%d %H:%M:%S"),
            start_date=request.start_date.strftime("%Y-%m-%d"),
            end_date=request.end_date.strftime("%Y-%m-%d"),
            **data if isinstance(data, dict) else {"data": data},
        )

        pdf_file = io.BytesIO()
        try:
            HTML(string=html_content).write_pdf(pdf_file)
        except Exception:
            logger.exception("PDF generation error")
            msg = "PDF generation failed"
            raise RuntimeError(msg) from None

        return pdf_file.getvalue()

    def _generate_csv(self, data: list[dict]) -> bytes:
        output = io.StringIO()
        writer = csv.DictWriter(
            output,
            fieldnames=list(data[0].keys()) if data else ["No Data"],
        )

        writer.writeheader()
        writer.writerows(data)
        return output.getvalue().encode("utf-8")


report_service = ReportService()
