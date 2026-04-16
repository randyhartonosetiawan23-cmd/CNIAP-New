"""
Report Generation Tasks for TaskIQ.

[SCHEDULE] Periodic report generation tasks.
[AUDIT] All reports are logged.
"""

from __future__ import annotations

import tempfile
from datetime import UTC
from pathlib import Path

from structlog import get_logger

from app.core.taskiq_broker import broker
from app.db.session import async_sessionmaker, engine
from app.domains.analytics.schemas.report_schema import ReportRequest, ReportType
from app.domains.analytics.services.email_service import email_service
from app.domains.analytics.services.report_service import report_service

logger = get_logger("task.reports")

# Report output directory
REPORT_DIR = Path(tempfile.gettempdir()) / "cniap_reports"


async def _ensure_report_dir() -> None:
    """Ensure report directory exists."""
    REPORT_DIR.mkdir(parents=True, exist_ok=True)


@broker.task(
    task_name="generate_daily_usage_report",
)
async def generate_daily_usage_report(email_to: str | None = None) -> dict:
    """
    Generate daily usage report.
    """
    logger.info("task.report.daily.start")

    await _ensure_report_dir()

    # Calculate yesterday
    from datetime import datetime, timedelta

    end_date = datetime.now(tz=UTC)
    start_date = end_date - timedelta(days=1)

    async with async_sessionmaker(engine)() as session:
        try:
            request = ReportRequest(
                report_type=ReportType.DAILY,
                start_date=start_date,
                end_date=end_date,
            )

            result = await report_service.generate_report(session, request)

            # Save to file
            output_path = REPORT_DIR / result.filename
            output_path.write_bytes(result.data)

            logger.info(
                "task.report.daily.complete",
                filename=result.filename,
                size_bytes=len(result.data),
                path=str(output_path),
            )

            # Send Email if requested
            if email_to:
                await email_service.send_report_email(
                    to=email_to,
                    report_name="Daily Usage Report",
                    report_date=start_date.strftime("%Y-%m-%d"),
                    body_text="Please find attached the daily usage report.",
                    attachments=[{"filename": result.filename, "content": result.data}],
                )

            return {
                "status": "success",
                "filename": result.filename,
                "size_bytes": len(result.data),
                "path": str(output_path),
            }

        except Exception as e:
            logger.exception("task.report.daily.failed")
            return {
                "status": "error",
                "error": str(e),
            }


@broker.task()
async def generate_weekly_usage_report(email_to: str | None = None) -> dict:
    """
    Generate weekly usage report.
    """
    logger.info("task.report.weekly.start")

    await _ensure_report_dir()

    from datetime import datetime, timedelta

    end_date = datetime.now(tz=UTC)
    start_date = end_date - timedelta(days=7)

    async with async_sessionmaker(engine)() as session:
        try:
            request = ReportRequest(
                report_type=ReportType.WEEKLY,
                start_date=start_date,
                end_date=end_date,
            )

            result = await report_service.generate_report(session, request)

            output_path = REPORT_DIR / result.filename
            output_path.write_bytes(result.data)

            logger.info(
                "task.report.weekly.complete",
                filename=result.filename,
            )

            if email_to:
                await email_service.send_report_email(
                    to=email_to,
                    report_name="Weekly Usage Report",
                    report_date=start_date.strftime("%Y-W%W"),
                    body_text="Please find attached the weekly usage report.",
                    attachments=[{"filename": result.filename, "content": result.data}],
                )

            return {
                "status": "success",
                "filename": result.filename,
                "path": str(output_path),
            }

        except Exception as e:
            logger.exception("task.report.weekly.failed")
            return {
                "status": "error",
                "error": str(e),
            }


@broker.task(task_name="generate_report_on_demand")
async def generate_report_on_demand(
    report_type: str = "daily",
    days: int = 1,
    email_to: str | None = None,
) -> dict:
    """
    Generate report on demand.
    """
    logger.info("task.report.ondemand.start", type=report_type, days=days)

    await _ensure_report_dir()

    from datetime import datetime, timedelta

    end_date = datetime.now(tz=UTC)
    start_date = end_date - timedelta(days=days)

    # Map string to enum
    type_map = {
        "daily": ReportType.DAILY,
        "weekly": ReportType.WEEKLY,
        "monthly": ReportType.MONTHLY,
        "sla": ReportType.SLA,
        "security": ReportType.SECURITY,
    }
    report_type_enum = type_map.get(report_type, ReportType.DAILY)

    async with async_sessionmaker(engine)() as session:
        try:
            request = ReportRequest(
                report_type=report_type_enum,
                start_date=start_date,
                end_date=end_date,
            )

            result = await report_service.generate_report(session, request)

            output_path = REPORT_DIR / result.filename
            output_path.write_bytes(result.data)

            logger.info(
                "task.report.ondemand.complete",
                filename=result.filename,
            )

            if email_to:
                await email_service.send_report_email(
                    to=email_to,
                    report_name=f"Requested Report: {report_type.upper()}",
                    report_date=f"{start_date.strftime('%Y-%m-%d')} to {end_date.strftime('%Y-%m-%d')}",
                    body_text="Please find attached the requested report.",
                    attachments=[{"filename": result.filename, "content": result.data}],
                )

            return {
                "status": "success",
                "filename": result.filename,
                "size_bytes": len(result.data),
                "path": str(output_path),
                "report_type": report_type,
            }

        except Exception as e:
            logger.exception("task.report.ondemand.failed")
            return {
                "status": "error",
                "error": str(e),
            }
