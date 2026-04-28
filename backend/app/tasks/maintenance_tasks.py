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
"""

import re
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import delete, text
from structlog import get_logger

from app.core.cache import cache
from app.core.db import get_async_session
from app.core.taskiq_broker import broker

logger = get_logger("tasks.maintenance")

_IDENTIFIER_RE = re.compile(r"^[a-z_][a-z0-9_]*$")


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
                "netflow_logs",
                "sflow_logs",
                "radacct",
                "radpostauth",
            ]
            vacuumed = []

            async with engine.connect() as conn:
                await conn.execution_options(isolation_level="AUTOCOMMIT")

                for table in tables:
                    try:
                        safe_table = _safe_identifier(table)
                        await conn.exec_driver_sql(f"VACUUM ANALYZE {safe_table}")
                        vacuumed.append(table)
                    except Exception as te:
                        logger.warning(
                            "maintenance.optimize_db.table_failed",
                            table=table,
                            error=str(te),
                        )

            logger.info("maintenance.optimize_db.success", tables=vacuumed)
            return {"status": "success", "vacuumed_tables": vacuumed}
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
    """Check health of all NAS devices via ping."""
    async with cache.distributed_lock(
        "maintenance:nas_health",
        ttl=300,
        blocking=False,
    ) as acquired:
        if not acquired:
            return {"status": "skipped", "reason": "lock_not_acquired"}

        logger.info("maintenance.nas_health.started")
        try:
            import asyncio
            import subprocess  # nosec B404 - Used for controlled ping health checks, no untrusted input

            from sqlalchemy import select

            from app.domains.radius.models import Nas

            async with get_async_session() as session:
                # [FIX] Nas has no is_active field. Use is_monitored and not is_deleted.
                stmt = select(Nas).where(Nas.is_monitored, Nas.is_deleted.is_(False))
                result = await session.execute(stmt)
                nas_list = result.scalars().all()

                online = 0
                offline = 0

                for nas in nas_list:
                    try:
                        proc = await asyncio.create_subprocess_exec(
                            "ping",
                            "-c",
                            "1",
                            "-W",
                            "2",
                            nas.nasname,
                            stdout=subprocess.DEVNULL,
                            stderr=subprocess.DEVNULL,
                        )
                        returncode = await proc.wait()
                        if returncode == 0:
                            nas.last_seen_at = datetime.now(UTC)
                            nas.status = "online"
                            online += 1
                        else:
                            nas.status = "offline"
                            offline += 1
                    except Exception:
                        nas.status = "offline"
                        offline += 1

                await session.commit()

            logger.info(
                "maintenance.nas_health.success",
                online=online,
                offline=offline,
            )
            return {"status": "success", "online": online, "offline": offline}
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
