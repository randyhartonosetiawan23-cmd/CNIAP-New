from datetime import UTC, datetime, timedelta

from structlog import get_logger

from app.core.config import settings
from app.core.taskiq_broker import create_task
from app.db.session import AsyncSessionLocal
from app.domains.analytics.schemas.report_schema import (
    ReportFormat,
    ReportRequest,
    ReportType,
)
from app.domains.analytics.services.report_service import report_service

logger = get_logger("task.report")


# Define Schedule
@create_task(task_name="generate_daily_report")
async def generate_daily_report_task() -> None:
    """
    Generate daily usage report at 06:00 for the previous day.
    """
    logger.info("report.daily.start")

    # Calculate previous day range
    today = datetime.now(tz=UTC).replace(hour=0, minute=0, second=0, microsecond=0)
    yesterday_start = today - timedelta(days=1)
    yesterday_end = today - timedelta(seconds=1)

    async with AsyncSessionLocal() as session:
        try:
            req = ReportRequest(
                report_type=ReportType.DAILY,
                format=ReportFormat.PDF,
                start_date=yesterday_start,
                end_date=yesterday_end,
            )

            result = await report_service.generate_report(session, req)

            # Save or Email?
            # ideally we save to disk/object storage and email link/attachment.
            # For now, just log success and size.
            logger.info(
                "report.daily.success",
                filename=result.filename,
                size=len(result.data),
            )

            # [IMPLEMENTED] Notify via Telegram
            from app.tasks.notifications import send_telegram_task

            await send_telegram_task.kiq(
                text=f"📊 <b>Daily Report Ready</b>\n\nFilename: <code>{result.filename}</code>\nSize: {len(result.data)} bytes",
            )
            # Email sending implemented in generate_executive_report_task (line 145-158)

        except Exception as e:
            logger.exception("report.daily.failed", error=str(e))


@create_task(task_name="generate_weekly_report")
async def generate_weekly_report_task() -> None:
    """
    Generate weekly usage report (Monday 08:00) for previous week.
    """
    logger.info("report.weekly.start")

    now = datetime.now(tz=UTC).replace(hour=0, minute=0, second=0, microsecond=0)
    # Assuming run on Monday, prev week is last Monday to Sunday
    start_date = now - timedelta(days=7)
    end_date = now - timedelta(seconds=1)

    async with AsyncSessionLocal() as session:
        try:
            req = ReportRequest(
                report_type=ReportType.WEEKLY,
                format=ReportFormat.PDF,
                start_date=start_date,
                end_date=end_date,
            )
            result = await report_service.generate_report(session, req)
            logger.info(
                "report.weekly.success",
                filename=result.filename,
                size=len(result.data),
            )

            # [IMPLEMENTED] Notify via Telegram
            from app.tasks.notifications import send_telegram_task

            await send_telegram_task.kiq(
                text=f"📈 <b>Weekly Report Ready</b>\n\nFilename: <code>{result.filename}</code>\nSize: {len(result.data)} bytes",
            )
        except Exception as e:
            logger.exception("report.weekly.failed", error=str(e))


# Schedule Tasks if scheduler is enabled
# if scheduler:
#     # Daily at 06:00
#     # scheduler.task(
#     #     "generate_daily_report",
#     #     cron="0 6 * * *"
#     # )(generate_daily_report_task)
#
#     # Weekly on Monday at 08:00
#     # scheduler.task(
#     #     "generate_weekly_report",
#     #     cron="0 8 * * 1"
#     # )(generate_weekly_report_task)


@create_task(
    task_name="generate_executive_report",
    schedule=[{"cron": settings.REPORTING_SCHEDULE}],
)
async def generate_executive_report_task() -> None:
    """
    [CRON] Generate and Email Executive Report.
    Default: Weekly Monday 08:00 AM.
    """
    if not settings.REPORTING_ENABLED:
        logger.info("report.executive.skipped", reason="disabled_in_config")
        return

    logger.info("report.executive.start")

    async with AsyncSessionLocal() as session:
        try:
            # 1. Fetch Aggregated Data
            from app.domains.analytics.services.dashboard_service import (
                dashboard_service,
            )

            data = await dashboard_service.get_executive_summary(session)

            # 2. Generate PDF
            from app.domains.analytics.services.pdf_service import pdf_service

            pdf_bytes = await pdf_service.generate_executive_report(data)

            # 3. Send Email
            from app.domains.analytics.services.email_service import email_service

            filename = f"Executive_Report_{datetime.now(UTC).strftime('%Y-%m-%d')}.pdf"

            success = await email_service.send_email(
                to=settings.REPORTING_RECIPIENTS,
                subject=f"📊 Executive Network Report - {datetime.now(UTC).strftime('%Y-%m-%d')}",
                body=f"Weekly Executive Summary - Health Score: {data.get('health_score')}/100",
                html=f"""
                <h3>Weekly Executive Summary</h3>
                <p>Attached is the automated report for {datetime.now(UTC).strftime("%Y-%m-%d")}.</p>
                <ul>
                    <li><b>Health Score:</b> {data.get("health_score")}/100</li>
                    <li><b>Active Alerts:</b> {data.get("security", {}).get("critical_alerts", 0)}</li>
                </ul>
                <p><i>Generated by CNIAP Automation</i></p>
                """,
                attachments=[{"filename": filename, "content": pdf_bytes}],
            )

            if success:
                logger.info(
                    "report.executive.sent",
                    recipients=settings.REPORTING_RECIPIENTS,
                )
            else:
                logger.error("report.executive.email_failed")

        except Exception as e:
            logger.exception("report.executive.failed", error=str(e))
