"""Maintenance Tasks - TaskIQ Scheduled Jobs.

Replaces the legacy SystemScheduler (APScheduler).
Handles background maintenance tasks to ensure long-term performance and stability.

Jobs:
- Token Cleanup
- Database Optimization (Vacuum)
- Traffic Aggregation
- Audit Log Cleanup
- Job Queue Cleanup
- Quota Enforcement
- NAS Health Check
- AI Analysis
- Notification Cleanup
- Dead Letter Cleanup
"""

import re
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import delete, text
from structlog import get_logger

from app.core.cache import cache
from app.core.config import settings
from app.core.db import get_async_session
from app.core.taskiq_broker import broker
from app.domains.radius.services.nas_service import nas_service

logger = get_logger("tasks.maintenance")

_IDENTIFIER_RE = re.compile(r"^[a-z_][a-z0-9_]*$")

# [DATE: 2026-08-23] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Add Rust->DeviceStatus system-metric mirroring helper.
# REASON  : device_status metric columns had no living writer (legacy Zabbix block frozen),
#           so freshness-gated /nas/page fallbacks still served ancient CPU values as current.
# IMPACT  : nas_health_check_task now projects canonical Rust telemetry (Redis overlay)
#           into DeviceStatus every cycle; numeric strings from the Redis boundary are coerced.
# REF     : NAS-SNMP-TRUTHFULNESS-AUDIT-2026-08-23
_RUST_METRIC_MIRROR_FIELDS: tuple[tuple[str, str], ...] = (
    ("cpu_percent", "cpu_percent"),
    ("cpu_temperature", "cpu_temperature"),
    ("memory_percent", "memory_percent"),
    ("uptime_seconds", "uptime_seconds"),
    ("traffic_in_bps", "traffic_in_bps"),
    ("traffic_out_bps", "traffic_out_bps"),
)


def _coerce_mirror_number(raw: Any) -> float | int | None:
    if raw is None:
        return None
    if isinstance(raw, bool):
        return int(raw)
    # Preserve native numeric fidelity (floats must not be truncated by int()).
    if isinstance(raw, (int, float)):
        return raw
    try:
        return int(raw)
    except (TypeError, ValueError):
        pass
    try:
        return float(raw)
    except (TypeError, ValueError):
        return None


def mirror_rust_metrics_to_device_status(status_row: Any, tel: Any) -> bool:
    """Project canonical Rust telemetry values onto a DeviceStatus row.

    Returns True when an overlay was applied. An explicit None in the overlay
    overwrites stale numbers (honest no-sample); absent keys are untouched;
    an empty/missing overlay is a no-op so a Redis outage cannot wipe history.
    """
    if not isinstance(tel, dict) or not tel:
        return False
    for attr, key in _RUST_METRIC_MIRROR_FIELDS:
        if key in tel:
            setattr(status_row, attr, _coerce_mirror_number(tel[key]))
    return True


def _safe_identifier(name: str) -> str:
    """Allowlist SQL identifier used for maintenance SQL."""
    if not _IDENTIFIER_RE.fullmatch(name):
        msg = f"Unsafe SQL identifier: {name!r}"
        raise ValueError(msg)
    return name


# ==============================================================================
# 1. SECURITY & AUTH MAINTENANCE
# ==============================================================================


@broker.task(
    task_name="maintenance.cleanup_tokens",
    schedule=[{"cron": "0 */6 * * *"}],  # Every 6 hours
)
async def cleanup_expired_tokens_task() -> dict[str, Any]:
    """Delete expired/revoked sessions from database."""
    async with cache.distributed_lock(
        "maintenance:cleanup_tokens",
        ttl=600,
        blocking=False,
    ) as acquired:
        if not acquired:
            return {"status": "skipped", "reason": "lock_not_acquired"}

        logger.info("maintenance.cleanup_tokens.started")
        try:
            from app.domains.identity.models.session_model import AdminSession

            async with get_async_session() as session:
                now = datetime.now(UTC)
                # Delete expired or revoked sessions
                stmt = delete(AdminSession).where(
                    (AdminSession.expires_at < now)
                    | (AdminSession.is_active.is_(False)),
                )
                result = await session.execute(stmt)
                count = result.rowcount or 0
                await session.commit()

            logger.info("maintenance.cleanup_tokens.success", deleted=count)
            return {"status": "success", "deleted_count": count}
        except Exception as e:
            logger.exception("maintenance.cleanup_tokens.failed", error=str(e))
            return {"status": "failed", "error": str(e)}


# ==============================================================================
# 2. DATABASE MAINTENANCE
# ==============================================================================


@broker.task(
    task_name="maintenance.optimize_db",
    schedule=[{"cron": "0 3 * * *"}],  # Daily at 3 AM
)
async def optimize_database_task() -> dict[str, Any]:
    """Run VACUUM ANALYZE on PostgreSQL tables."""
    async with cache.distributed_lock(
        "maintenance:optimize_db",
        ttl=1800,
        blocking=False,
    ) as acquired:
        if not acquired:
            return {"status": "skipped", "reason": "lock_not_acquired"}

        logger.info("maintenance.optimize_db.started")
        try:
            from app.db.session import engine

            tables = [
                "audit_logs",
                # [2026-06-04] Codex
                # CHANGE  : Use canonical flow table name and skip absent maintenance targets.
                # REASON  : DEV logs showed VACUUM attempts against legacy netflow_logs/sflow_logs tables that no longer exist.
                # IMPACT  : maintenance.optimize_db avoids recurring PostgreSQL error noise without changing schemas.
                # REF     : deployment/docker-compose.dev.yml DEV service audit 2026-06-04
                "traffic_netflow_logs",
                "radacct",
                "radpostauth",
            ]
            vacuumed = []
            skipped = []

            async with engine.connect() as conn:
                await conn.execution_options(isolation_level="AUTOCOMMIT")

                for table in tables:
                    try:
                        safe_table = _safe_identifier(table)
                        exists = await conn.scalar(
                            text("SELECT to_regclass(:table_name)"),
                            {"table_name": f"public.{safe_table}"},
                        )
                        if exists is None:
                            skipped.append(table)
                            logger.info(
                                "maintenance.optimize_db.table_skipped",
                                table=table,
                                reason="table_not_found",
                            )
                            continue

                        await conn.exec_driver_sql(f"VACUUM ANALYZE {safe_table}")
                        vacuumed.append(table)
                    except Exception as te:
                        logger.warning(
                            "maintenance.optimize_db.table_failed",
                            table=table,
                            error=str(te),
                        )

            logger.info(
                "maintenance.optimize_db.success",
                tables=vacuumed,
                skipped_tables=skipped,
            )
            return {
                "status": "success",
                "vacuumed_tables": vacuumed,
                "skipped_tables": skipped,
            }
        except Exception as e:
            logger.exception("maintenance.optimize_db.failed", error=str(e))
            return {"status": "failed", "error": str(e)}


@broker.task(
    task_name="maintenance.traffic_stats",
    schedule=[{"cron": "0 * * * *"}],  # Hourly
)
async def aggregate_traffic_stats_task() -> dict[str, Any]:
    """Aggregate raw NetFlow/sFlow into hourly summaries via TimescaleDB."""
    async with cache.distributed_lock(
        "maintenance:traffic_stats",
        ttl=600,
        blocking=False,
    ) as acquired:
        if not acquired:
            return {"status": "skipped", "reason": "lock_not_acquired"}

        logger.info("maintenance.traffic_stats.started")
        try:
            refresh_nas_interface_daily = False
            async with get_async_session() as session:
                aggregate_exists = await session.execute(
                    text(
                        "SELECT to_regclass('public.netflow_hourly_stats') IS NOT NULL",
                    ),
                )
                if not aggregate_exists.scalar():
                    logger.warning(
                        "maintenance.traffic_stats.skipped_missing_table",
                        table="netflow_hourly_stats",
                    )
                    return {
                        "status": "skipped",
                        "reason": "netflow_hourly_stats_missing",
                    }

                nas_interface_daily_exists = await session.execute(
                    text(
                        "SELECT to_regclass('public.nas_interface_daily_stats') IS NOT NULL",
                    ),
                )
                refresh_nas_interface_daily = bool(nas_interface_daily_exists.scalar())

            # Timescale refresh_continuous_aggregate must run outside a transaction.
            from app.db.session import engine

            async with engine.connect() as conn:
                await conn.execution_options(isolation_level="AUTOCOMMIT")
                await conn.exec_driver_sql(
                    "CALL refresh_continuous_aggregate('netflow_hourly_stats', now() - INTERVAL '2 hours', now())",
                )
                # Also refresh RADIUS usage aggregates
                await conn.exec_driver_sql(
                    "CALL refresh_continuous_aggregate('analytics_hourly_usage', now() - INTERVAL '24 hours', now())",
                )
                await conn.exec_driver_sql(
                    "CALL refresh_continuous_aggregate('analytics_daily_usage', now() - INTERVAL '7 days', now())",
                )
                if refresh_nas_interface_daily:
                    # [2026-06-01] Codex
                    # CHANGE  : Refresh the NAS interface daily aggregate in the same maintenance cycle.
                    # REASON  : Keep 365-day NAS ledger reads aligned with the latest raw telemetry without extending raw retention.
                    # IMPACT  : NAS interface daily history freshness and hourly maintenance runtime.
                    # REF     : docs/architecture/inter_service_contracts.md
                    await conn.exec_driver_sql(
                        "CALL refresh_continuous_aggregate('nas_interface_daily_stats', now() - INTERVAL '7 days', now())",
                    )

            logger.info("maintenance.traffic_stats.success")
            return {"status": "success"}
        except Exception as e:
            logger.exception("maintenance.traffic_stats.failed", error=str(e))
            return {"status": "failed", "error": str(e)}


@broker.task(
    task_name="maintenance.audit_cleanup",
    schedule=[{"cron": "0 4 * * *"}],  # Daily at 4 AM
)
async def cleanup_old_audit_logs_task() -> dict[str, Any]:
    """Delete audit logs older than 90 days."""
    async with cache.distributed_lock(
        "maintenance:audit_cleanup",
        ttl=600,
        blocking=False,
    ) as acquired:
        if not acquired:
            return {"status": "skipped", "reason": "lock_not_acquired"}

        logger.info("maintenance.audit_cleanup.started")
        try:
            from app.domains.observability.models.audit_model import AuditLog

            async with get_async_session() as session:
                cutoff = datetime.now(UTC) - timedelta(days=90)
                stmt = delete(AuditLog).where(AuditLog.timestamp < cutoff)
                result = await session.execute(stmt)
                count = result.rowcount
                await session.commit()

            logger.info("maintenance.audit_cleanup.success", deleted=count)
            return {"status": "success", "deleted_count": count}
        except Exception as e:
            logger.exception("maintenance.audit_cleanup.failed", error=str(e))
            return {"status": "failed", "error": str(e)}


@broker.task(
    task_name="maintenance.job_cleanup",
    schedule=[{"cron": "0 */2 * * *"}],  # Every 2 hours
)
async def cleanup_stale_jobs_task() -> dict[str, Any]:
    """Mark jobs stuck in RUNNING > 2 hours as FAILED."""
    async with cache.distributed_lock(
        "maintenance:job_cleanup",
        ttl=300,
        blocking=False,
    ) as acquired:
        if not acquired:
            return {"status": "skipped", "reason": "lock_not_acquired"}

        logger.info("maintenance.job_cleanup.started")
        try:
            async with get_async_session() as session:
                queue_exists = await session.execute(
                    text("SELECT to_regclass('public.job_queue') IS NOT NULL"),
                )
                if not queue_exists.scalar():
                    logger.warning(
                        "maintenance.job_cleanup.skipped_missing_table",
                        table="job_queue",
                    )
                    return {"status": "skipped", "reason": "job_queue_missing"}

                sql = text("""
                    UPDATE job_queue
                    SET status = 'failed',
                        error = 'Job timed out after 2 hours',
                        completed_at = NOW()
                    WHERE status = 'running'
                      AND started_at < NOW() - INTERVAL '2 hours'
                    RETURNING id
                """)
                result = await session.execute(sql)
                fixed_count = len(result.fetchall())
                await session.commit()

            logger.info("maintenance.job_cleanup.success", fixed=fixed_count)
            return {"status": "success", "fixed_count": fixed_count}
        except Exception as e:
            logger.exception("maintenance.job_cleanup.failed", error=str(e))
            return {"status": "failed", "error": str(e)}


# ==============================================================================
# 3. DOMAIN SPECIFIC
# ==============================================================================


@broker.task(
    task_name="maintenance.sync_policy_engine",
    schedule=[{"cron": "*/5 * * * *"}],  # Every 5 mins
)
async def sync_policy_engine_task() -> dict[str, Any]:
    """Force sync active policies to Rust Engine (Self-Healing)."""
    async with cache.distributed_lock(
        "maintenance:sync_policy_engine",
        ttl=300,
        blocking=False,
    ) as acquired:
        if not acquired:
            return {"status": "skipped", "reason": "lock_not_acquired"}

        logger.info("maintenance.sync_policy_engine.started")
        try:
            from app.domains.policy.services.policy_service import policy_service

            async with get_async_session() as session:
                count = await policy_service.sync_all_active_policies(session)

            logger.info("maintenance.sync_policy_engine.success", synced_count=count)
            return {"status": "success", "synced_count": count}
        except Exception as e:
            logger.exception("maintenance.sync_policy_engine.failed", error=str(e))
            return {"status": "failed", "error": str(e)}


@broker.task(
    task_name="maintenance.enforce_quotas",
    schedule=[{"cron": "*/5 * * * *"}],  # Every 5 mins
)
async def enforce_quotas_task() -> dict[str, Any]:
    """Enforce RADIUS quotas."""
    async with cache.distributed_lock(
        "maintenance:enforce_quotas",
        ttl=600,
        blocking=False,
    ) as acquired:
        if not acquired:
            return {"status": "skipped", "reason": "lock_not_acquired"}

        logger.info("maintenance.enforce_quotas.started")
        try:
            from app.domains.radius.services.quota_service import quota_service

            async with get_async_session() as session:
                stats = await quota_service.enforce_quotas(session)

            logger.info("maintenance.enforce_quotas.success", stats=stats)
            return {"status": "success", "stats": stats}
        except Exception as e:
            logger.exception("maintenance.enforce_quotas.failed", error=str(e))
            return {"status": "failed", "error": str(e)}


@broker.task(
    task_name="maintenance.nas_health",
    schedule=[{"cron": "*/2 * * * *"}],  # Every 2 mins
)
async def nas_health_check_task() -> dict[str, Any]:
    # [2026-05-19] engineer@sistem.id
    # CHANGE  : Refactored nas_health_check_task to use nas_health_service and update DeviceStatus model.
    # REASON  : Legacy logic was calling ping via subprocess directly, writing to a non-existent column, and failing to update the status table.
    # IMPACT  : background health check, observability dashboard, latency telemetry
    # REF     : none
    """Check health of all NAS devices via ping."""
    async with cache.distributed_lock(
        "maintenance:nas_health",
        ttl=300,
        blocking=False,
    ) as acquired:
        if not acquired:
            return {"status": "skipped", "reason": "lock_not_acquired"}

        # [2026-05-19] engineer@sistem.id
        # CHANGE  : Updated nas_health_check_task to compute is_snmp_active and is_radius_active via RadAcct queries.
        # REASON  : Supporting Solusi B (Model Status Ganda - NOC Grade) where L3 Ping, L7 SNMP, and RADIUS status are decoupled.
        # IMPACT  : background health check, device_status database writes, API responses
        # REF     : none
        logger.info("maintenance.nas_health.started")
        try:
            from datetime import UTC, datetime

            from sqlalchemy import func, select

            from app.domains.observability.models.monitoring_model import DeviceStatus
            from app.domains.radius.models import Nas, RadAcct
            from app.domains.radius.services.nas_health_service import (
                NasHealthStatus,
                nas_health_service,
            )

            async with get_async_session() as session:
                # 1. Fetch active, monitored NAS devices to resolve IPs and aliases
                stmt_nas = select(Nas).where(
                    Nas.is_monitored, Nas.is_deleted.is_(False)
                )
                nas_res = await session.execute(stmt_nas)
                nas_list = nas_res.scalars().all()
                nas_map = {n.id: n for n in nas_list}

                # [DATE: 2026-08-23] [randyhartonosetiawan23@mhs.politala.ac.id]
                # CHANGE  : Batch-load Rust canonical states and mirror system metrics.
                # REASON  : device_status metrics had no living writer; stale values were
                #           served as current by freshness-gated fallbacks.
                # IMPACT  : cpu/temp/memory/uptime/traffic columns become a truthful
                #           2-minute projection of the Rust-owned Redis overlay.
                # REF     : NAS-SNMP-TRUTHFULNESS-AUDIT-2026-08-23
                rust_states = await nas_service._load_snmp_states(
                    [int(n.id) for n in nas_list]
                )
                mirrored_count = 0

                summary = await nas_health_service.check_all_nas(
                    session, concurrent_limit=15
                )

                for result in summary.results:
                    nas_obj = nas_map.get(result.nas_id)
                    if not nas_obj:
                        continue

                    # Query existing DeviceStatus or create new
                    stmt = select(DeviceStatus).where(
                        DeviceStatus.nas_id == result.nas_id
                    )
                    db_res = await session.execute(stmt)
                    status_row = db_res.scalars().first()

                    if not status_row:
                        status_row = DeviceStatus(nas_id=result.nas_id)

                    if mirror_rust_metrics_to_device_status(
                        status_row, rust_states.get(result.nas_id)
                    ):
                        mirrored_count += 1

                    is_online = result.status == NasHealthStatus.ONLINE
                    now_utc = datetime.now(UTC)
                    ping_interval = max(
                        int(getattr(settings, "PING_INTERVAL_SECS", 2) or 2), 1
                    )
                    ping_stale_after = timedelta(seconds=max(ping_interval * 5, 30))

                    # Determine SNMP Protocol Status
                    if not is_online:
                        status_row.is_snmp_active = False
                    else:
                        # If physical ping is up, check if Rust Engine SNMP updated recently.
                        # `last_seen` is reserved for SNMP freshness and is not overwritten by ping writes.
                        if status_row.last_seen:
                            last_seen_tz = status_row.last_seen
                            if last_seen_tz.tzinfo is None:
                                last_seen_tz = last_seen_tz.replace(tzinfo=UTC)

                            # If SNMP reported in the last 5 minutes, mark SNMP active.
                            time_diff = (now_utc - last_seen_tz).total_seconds()
                            status_row.is_snmp_active = time_diff < 300
                        else:
                            # Fallback if no telemetry has ever been recorded.
                            status_row.is_snmp_active = False

                    # Keep ICMP latency owned by the Rust pinger. Only fall back here
                    # if the primary pinger source is stale, which gives us a safe rollback/failover path.
                    if status_row.updated_at:
                        updated_at_tz = status_row.updated_at
                        if updated_at_tz.tzinfo is None:
                            updated_at_tz = updated_at_tz.replace(tzinfo=UTC)
                        ping_age_seconds = (now_utc - updated_at_tz).total_seconds()
                    else:
                        ping_age_seconds = None

                    if (
                        ping_age_seconds is None
                        or ping_age_seconds > ping_stale_after.total_seconds()
                    ):
                        status_row.latency_ms = result.latency_ms
                        status_row.updated_at = now_utc

                    # Determine RADIUS Protocol Status
                    nas_ips = [nas_obj.nasname]
                    if getattr(nas_obj, "aliases", None):
                        if isinstance(nas_obj.aliases, list):
                            nas_ips.extend(nas_obj.aliases)
                        elif isinstance(nas_obj.aliases, str):
                            nas_ips.append(nas_obj.aliases)

                    # Query the last accounting packet for this NAS IP
                    stmt_acct = select(func.max(RadAcct.acctstarttime)).where(
                        RadAcct.nasipaddress.in_(nas_ips)
                    )
                    acct_res = await session.execute(stmt_acct)
                    last_act = acct_res.scalar()

                    is_radius_active = False
                    if last_act:
                        if last_act.tzinfo is None:
                            last_act = last_act.replace(tzinfo=UTC)
                        # Mark active if there was a RADIUS packet in the last 2 hours
                        time_diff_radius = (
                            datetime.now(UTC) - last_act
                        ).total_seconds()
                        is_radius_active = time_diff_radius < 7200
                        status_row.last_radius_seen = last_act

                    status_row.is_radius_active = is_radius_active

                    if not is_online and result.error:
                        # Store offline reason in metrics
                        current_metrics = (
                            dict(status_row.metrics) if status_row.metrics else {}
                        )
                        current_metrics["ping_error"] = result.error
                        status_row.metrics = current_metrics

                    session.add(status_row)

                await session.commit()

            logger.info(
                "maintenance.nas_health.success",
                online=summary.online,
                offline=summary.offline,
                mirrored=mirrored_count,
            )
            return {
                "status": "success",
                "online": summary.online,
                "offline": summary.offline,
            }
        except Exception as e:
            logger.exception("maintenance.nas_health.failed", error=str(e))
            return {"status": "failed", "error": str(e)}


@broker.task(
    task_name="maintenance.ai_analysis",
    schedule=[{"cron": "*/10 * * * *"}],  # Every 10 mins
)
async def run_ai_analysis_task() -> dict[str, Any]:
    """Run comprehensive AI analysis."""
    async with cache.distributed_lock(
        "maintenance:ai_analysis",
        ttl=600,
        blocking=False,
    ) as acquired:
        if not acquired:
            return {"status": "skipped", "reason": "lock_not_acquired"}

        logger.info("maintenance.ai_analysis.started")
        try:
            from app.domains.ai.services.orchestrator import ai_orchestrator

            report = await ai_orchestrator.run_full_analysis()

            stats = {
                "anomalies": len(report.security_posture.anomalies),
                "recommendations": len(report.recommendations),
                "risk": report.risk_level,
            }
            logger.info("maintenance.ai_analysis.success", **stats)
            return {"status": "success", "stats": stats}
        except Exception as e:
            logger.exception("maintenance.ai_analysis.failed", error=str(e))
            return {"status": "failed", "error": str(e)}


@broker.task(
    task_name="maintenance.monitor_taskiq_dlq",
    schedule=[{"cron": "*/15 * * * *"}],  # Every 15 minutes
)
async def monitor_taskiq_dlq_task() -> dict[str, Any]:
    """Monitor persistent TaskIQ DLQ and emit structured logs.

    This intentionally does not send Telegram/webhook notifications. The goal is
    to make DLQ growth observable via existing log/Zabbix/Prometheus pipelines
    without introducing a new notification channel or operational spam.
    """
    async with cache.distributed_lock(
        "maintenance:monitor_taskiq_dlq",
        ttl=900,
        blocking=False,
    ) as acquired:
        if not acquired:
            return {"status": "skipped", "reason": "lock_not_acquired"}

        logger.info("maintenance.taskiq_dlq_monitor.started")
        try:
            async with get_async_session() as session:
                table_exists = await session.scalar(
                    text("SELECT to_regclass('public.task_dead_letter') IS NOT NULL"),
                )
                if not table_exists:
                    logger.info(
                        "maintenance.taskiq_dlq_monitor.skipped",
                        reason="table_not_found",
                    )
                    return {"status": "skipped", "reason": "table_not_found"}

                total = await session.scalar(
                    text("SELECT count(*) FROM task_dead_letter")
                )
                recent = await session.scalar(
                    text(
                        """
                        SELECT count(*)
                        FROM task_dead_letter
                        WHERE failed_at >= (now() AT TIME ZONE 'UTC') - INTERVAL '15 minutes'
                        """,
                    ),
                )
                last_failed_at = await session.scalar(
                    text("SELECT max(failed_at) FROM task_dead_letter"),
                )

            total_count = int(total or 0)
            recent_count = int(recent or 0)
            payload = {
                "status": "success",
                "total_dlq": total_count,
                "recent_15m": recent_count,
                "last_failed_at": last_failed_at.isoformat()
                if last_failed_at
                else None,
            }

            if recent_count > 0:
                logger.warning(
                    "maintenance.taskiq_dlq_monitor.recent_failures", **payload
                )
            elif total_count > 0:
                logger.info("maintenance.taskiq_dlq_monitor.historical_only", **payload)
            else:
                logger.info("maintenance.taskiq_dlq_monitor.clean", **payload)

            return payload
        except Exception as e:
            logger.exception("maintenance.taskiq_dlq_monitor.failed", error=str(e))
            return {"status": "failed", "error": str(e)}


# ==============================================================================
# 4. NOTIFICATION & DEAD LETTER CLEANUP
# ==============================================================================


@broker.task(
    task_name="maintenance.cleanup_notifications",
    schedule=[{"cron": "0 3 * * *"}],  # Daily at 3 AM UTC
)
async def cleanup_old_notifications_task() -> dict[str, Any]:
    """Purge notifications older than 30 days.

    Prevents unbounded table growth from broadcast notifications
    (user_id=NULL) such as "Firewall Block Applied" alerts.
    Calls the PL/pgSQL function cleanup_old_notifications(30).
    """
    async with cache.distributed_lock(
        "maintenance:cleanup_notifications",
        ttl=600,
        blocking=False,
    ) as acquired:
        if not acquired:
            return {"status": "skipped", "reason": "lock_not_acquired"}

        logger.info("maintenance.cleanup_notifications.started")
        try:
            async with get_async_session() as session:
                from sqlalchemy import text

                result = await session.execute(
                    text("SELECT cleanup_old_notifications(:days)"),
                    {"days": 30},
                )
                row = result.fetchone()
                deleted = row[0] if row else 0
                await session.commit()

            logger.info("maintenance.cleanup_notifications.success", deleted=deleted)
            return {"status": "success", "deleted_count": deleted}
        except Exception as e:
            logger.exception("maintenance.cleanup_notifications.failed", error=str(e))
            return {"status": "failed", "error": str(e)}


@broker.task(
    task_name="maintenance.cleanup_dead_letters",
    schedule=[{"cron": "0 4 * * *"}],  # Daily at 4 AM UTC
)
async def cleanup_old_dead_letters_task() -> dict[str, Any]:
    """Purge dead letter entries older than 30 days.

    Keeps the task_dead_letter table manageable while preserving
    recent failures for debugging.
    """
    async with cache.distributed_lock(
        "maintenance:cleanup_dead_letters",
        ttl=600,
        blocking=False,
    ) as acquired:
        if not acquired:
            return {"status": "skipped", "reason": "lock_not_acquired"}

        logger.info("maintenance.cleanup_dead_letters.started")
        try:
            async with get_async_session() as session:
                from sqlalchemy import text

                result = await session.execute(
                    text(
                        """
                        DELETE FROM task_dead_letter
                        WHERE failed_at < NOW() - INTERVAL '30 days'
                        """
                    ),
                )
                count = result.rowcount or 0
                await session.commit()

            logger.info("maintenance.cleanup_dead_letters.success", deleted=count)
            return {"status": "success", "deleted_count": count}
        except Exception as e:
            logger.exception("maintenance.cleanup_dead_letters.failed", error=str(e))
            return {"status": "failed", "error": str(e)}
