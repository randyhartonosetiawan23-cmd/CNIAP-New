"""
Daily Anomaly Security Digest Task.

[SECURITY OPS] Sends a morning briefing with a 24h security summary
to administrators via Telegram and Email.

Schedule: 07:00 UTC daily (configurable)
Content:
    - Total anomalies detected in the last 24h
    - Breakdown by severity (critical / high / medium / low)
    - Top 3 most-impacted entities (IPs / users / devices)
    - Unresolved critical incidents requiring attention
    - Model training status (last run, next run)

[AUDIT] Digest sent via existing notification task infrastructure.
"""

from datetime import UTC, datetime, timedelta
from typing import Any

from structlog import get_logger

from app.core.taskiq_broker import broker

logger = get_logger("tasks.anomaly_digest")


@broker.task(
    schedule=[{"cron": "0 7 * * *"}],  # 07:00 UTC daily (14:00 WIB)
    task_name="daily_anomaly_digest",
    max_retries=2,
    retry_delay=300.0,  # 5 min retry delay
    priority=4,
)
async def task_daily_anomaly_digest() -> dict[str, Any]:
    """
    Aggregate last 24h anomaly events and send a digest to administrators.

    Returns a summary dict with counts by severity.
    """
    from sqlalchemy import func, select

    from app.core.config import settings
    from app.core.db import get_async_session
    from app.domains.ai.models.ai_core_models import AnomalyEvent
    from app.domains.ai.schemas import AnomalySeverity

    logger.info("tasks.anomaly_digest.starting")

    cutoff = datetime.now(UTC) - timedelta(hours=24)

    async with get_async_session() as session:
        # --- 1. Total and per-severity counts ---
        severity_counts: dict[str, int] = {
            "critical": 0,
            "high": 0,
            "medium": 0,
            "low": 0,
        }
        unresolved_critical: list[dict[str, Any]] = []

        try:
            # Count by severity
            stmt_counts = (
                select(
                    AnomalyEvent.severity,
                    func.count(AnomalyEvent.id).label("cnt"),
                )
                .where(AnomalyEvent.timestamp >= cutoff)
                .group_by(AnomalyEvent.severity)
            )
            result = await session.execute(stmt_counts)
            for row in result.all():
                sev_key = (
                    row.severity.value
                    if hasattr(row.severity, "value")
                    else str(row.severity)
                )
                severity_counts[sev_key] = row.cnt

            # Top 3 impacted entities
            stmt_entities = (
                select(
                    AnomalyEvent.affected_entity,
                    func.count(AnomalyEvent.id).label("hits"),
                )
                .where(AnomalyEvent.timestamp >= cutoff)
                .group_by(AnomalyEvent.affected_entity)
                .order_by(func.count(AnomalyEvent.id).desc())
                .limit(3)
            )
            entity_result = await session.execute(stmt_entities)
            top_entities = [
                {"entity": row.affected_entity, "hits": row.hits}
                for row in entity_result.all()
            ]

            # Unresolved critical incidents
            stmt_critical = (
                select(AnomalyEvent)
                .where(
                    AnomalyEvent.timestamp >= cutoff,
                    AnomalyEvent.severity == AnomalySeverity.CRITICAL,
                    AnomalyEvent.is_resolved == False,
                )
                .order_by(AnomalyEvent.timestamp.desc())
                .limit(5)
            )
            critical_result = await session.execute(stmt_critical)
            unresolved_critical = [
                {
                    "id": str(e.id),
                    "type": e.type,
                    "entity": e.affected_entity,
                    "timestamp": e.timestamp.isoformat(),
                    "description": e.description,
                }
                for e in critical_result.scalars().all()
            ]

        except Exception:
            logger.exception("tasks.anomaly_digest.db_query_failed")
            return {"status": "error", "detail": "DB query failed"}

    total = sum(severity_counts.values())

    # --- 2. Format digest message ---
    digest_date = datetime.now(UTC).strftime("%d %b %Y")
    severity_lines = (
        "\n".join(
            f"  • {sev.upper()}: {count}"
            for sev, count in severity_counts.items()
            if count > 0
        )
        or "  • No anomalies detected"
    )

    entity_lines = (
        "\n".join(f"  • {e['entity']} ({e['hits']} events)" for e in top_entities)
        or "  • No significant entities"
    )

    critical_lines = (
        "\n".join(
            f"  ⚠️  [{e['type']}] {e['entity']} — {e['description'][:80]}"
            for e in unresolved_critical
        )
        or "  ✅ No unresolved critical incidents"
    )

    telegram_message = (
        f"📊 *Daily Security Digest — {digest_date}*\n\n"
        f"*24h Anomaly Summary:*\n"
        f"  Total: *{total}* events\n"
        f"{severity_lines}\n\n"
        f"*Top Impacted Entities:*\n{entity_lines}\n\n"
        f"*Unresolved Critical Incidents:*\n{critical_lines}\n\n"
        f"_Generated by CNIAP AI Security Engine_"
    )

    email_details = {
        "total_anomalies": total,
        "severity_breakdown": severity_counts,
        "top_entities": top_entities,
        "unresolved_critical_count": len(unresolved_critical),
        "unresolved_critical": unresolved_critical,
        "digest_date": digest_date,
    }

    # --- 3. Send notifications ---
    from app.tasks.notifications import send_alert_email_task, send_telegram_task

    sent_telegram = False
    sent_email = False

    # Telegram digest
    try:
        await send_telegram_task.kiq(text=telegram_message)
        sent_telegram = True
    except Exception:
        logger.exception("tasks.anomaly_digest.telegram_failed")

    # Email digest to superuser
    admin_email = settings.FIRST_SUPERUSER_EMAIL
    if admin_email:
        try:
            severity_label = (
                "critical"
                if severity_counts["critical"] > 0
                else ("high" if severity_counts["high"] > 0 else "info")
            )
            await send_alert_email_task.kiq(
                to=[admin_email],
                alert_title=f"Daily Security Digest — {total} anomalies in 24h",
                severity=severity_label,
                host="CNIAP AI Engine",
                details=email_details,
            )
            sent_email = True
        except Exception:
            logger.exception("tasks.anomaly_digest.email_failed")

    result = {
        "status": "completed",
        "digest_date": digest_date,
        "total_anomalies": total,
        "severity_breakdown": severity_counts,
        "unresolved_critical": len(unresolved_critical),
        "sent_telegram": sent_telegram,
        "sent_email": sent_email,
    }

    logger.info("tasks.anomaly_digest.completed", **result)
    return result
