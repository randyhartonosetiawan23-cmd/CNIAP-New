"""DNS Analytics Aggregation Tasks.

[ANALYTICS] Aggregates raw DNS query logs into hourly summaries.
Runs every hour to populate traffic_dns_hourly table.
"""

from datetime import UTC, datetime, timedelta

from sqlalchemy import text
from structlog import get_logger

from app.core.cache import cache
from app.core.taskiq_broker import broker
from app.db.session import async_session_factory

logger = get_logger("task.dns_aggregation")


@broker.task(schedule=[{"cron": "5 * * * *"}])  # Run at :05 every hour
async def aggregate_dns_logs_hourly() -> dict:
    """Aggregate raw DNS logs from the last hour into hourly summary.

    This task:
    1. Reads from traffic_dns_logs (raw logs)
    2. Groups by domain, counts hits and unique clients
    3. Inserts into traffic_dns_hourly
    4. Optionally cleans old raw logs (>7 days)

    Returns:
        dict with aggregation stats

    """
    async with cache.distributed_lock(
        "dns_aggregation:hourly",
        ttl=1800,
        blocking=False,
    ) as acquired:
        if not acquired:
            return {"status": "skipped", "reason": "lock_not_acquired"}

        async with async_session_factory() as session:
            now = datetime.now(UTC)
            hour_start = now.replace(minute=0, second=0, microsecond=0)

            # Previous hour for aggregation
            agg_start = hour_start - timedelta(hours=1)
            agg_end = hour_start

            logger.info(
                "dns_aggregation.started",
                period_start=agg_start.isoformat(),
                period_end=agg_end.isoformat(),
            )

            try:
                # Aggregate query: GROUP BY domain
                result = await session.execute(
                    text(
                        """
                        INSERT INTO traffic_dns_hourly (hour, domain, category, hit_count, unique_clients)
                        SELECT
                            date_trunc('hour', timestamp) as hour,
                            domain,
                            'Uncategorized' as category,
                            COUNT(*) as hit_count,
                            COUNT(DISTINCT client_ip) as unique_clients
                        FROM traffic_dns_logs
                        WHERE timestamp >= :start AND timestamp < :end
                        GROUP BY date_trunc('hour', timestamp), domain
                        ON CONFLICT DO NOTHING
                        RETURNING id
                    """,
                    ),
                    {"start": agg_start, "end": agg_end},
                )

                inserted_count = len(result.all())
                await session.commit()

                logger.info(
                    "dns_aggregation.completed",
                    domains_aggregated=inserted_count,
                    period=agg_start.isoformat(),
                )

                return {
                    "status": "success",
                    "period": agg_start.isoformat(),
                    "domains_aggregated": inserted_count,
                }

            except Exception as e:
                logger.exception(
                    "dns_aggregation.failed",
                    error=str(e),
                    error_type=type(e).__name__,
                    error_repr=repr(e),
                )
                await session.rollback()
                return {"status": "error", "error": str(e)}


@broker.task
async def cleanup_old_dns_logs(days: int = 7) -> dict:
    """Remove raw DNS logs older than specified days.

    [PRIVACY] Raw logs are only kept for troubleshooting.
    Aggregated data in traffic_dns_hourly is kept longer.
    """
    async with async_session_factory() as session:
        cutoff = datetime.now(UTC) - timedelta(days=days)

        try:
            result = await session.execute(
                text(
                    """
                    DELETE FROM traffic_dns_logs
                    WHERE timestamp < :cutoff
                """,
                ),
                {"cutoff": cutoff},
            )

            deleted_count = result.rowcount
            await session.commit()

            logger.info(
                "dns_cleanup.completed",
                deleted_count=deleted_count,
                cutoff=cutoff.isoformat(),
            )

            return {
                "status": "success",
                "deleted_count": deleted_count,
                "cutoff": cutoff.isoformat(),
            }

        except Exception as e:
            logger.exception("dns_cleanup.failed", error=str(e), error_type=type(e).__name__, error_repr=repr(e))
            await session.rollback()
            return {"status": "error", "error": str(e)}
