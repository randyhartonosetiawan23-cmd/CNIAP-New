"""Analytics Service - CNIAP Enterprise v0.9
Purpose: Dashboard analytics with real RADIUS data + sample data for demo

Data Sources:
- radacct: Session accounting (bytes, duration, timestamps)
- nas: NAS/AP devices with site/room linkage
- sites: Building/location information
"""

from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING, Any

from sqlalchemy import func, text
from sqlalchemy.exc import SQLAlchemyError as SAError
from sqlmodel import select
from structlog import get_logger

from app.domains.analytics.models.event_models import LogSeverity, UserSessionEvent

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.analytics")


def utcnow() -> datetime:
    """Helper timezone-aware UTC timestamp."""
    return datetime.now(UTC)


class AnalyticsService:
    """Service for Analytics & Dashboard Data.

    Provides:
    - Real-time usage statistics from radacct
    - Time-based aggregations (hourly/daily/weekly/monthly/yearly)
    - Location-based breakdown (site/room/AP)
    - Sample data generation for demo/testing
    """

    # ==========================================================================
    # EVENT LOGGING (Existing)
    # ==========================================================================

    async def log_event(
        self,
        session: AsyncSession,
        *,
        username: str,
        event_type: str,
        severity: LogSeverity = LogSeverity.INFO,
        message: str,
        source_component: str = "backend",
        nas_ip: str | None = None,
        client_mac: str | None = None,
        site_code: str | None = None,
        session_id: str | None = None,
        correlation_id: str | None = None,
        details: dict[str, Any] | None = None,
        duration_ms: int | None = None,
        experience_score: int | None = None,
    ) -> UserSessionEvent:
        """Record new event to database."""
        event = UserSessionEvent(
            username=username,
            event_type=event_type,
            severity=severity,
            message=message,
            source_component=source_component,
            nas_ip=nas_ip,
            client_mac=client_mac,
            site_code=site_code,
            session_id=session_id,
            correlation_id=correlation_id,
            details=details or {},
            duration_ms=duration_ms,
            experience_score=experience_score,
            is_anonymized=False,
        )
        session.add(event)

        try:
            await session.commit()
            await session.refresh(event)
            logger.debug(
                "analytics.event_logged",
                event_id=event.id,
                type=event_type,
                user=username,
            )
            return event
        except SAError as e:
            await session.rollback()
            logger.exception("analytics.log.db_error", error=str(e))
            return event

    async def get_recent_events(
        self,
        session: AsyncSession,
        limit: int = 50,
        username: str | None = None,
        severity: LogSeverity | None = None,
    ) -> list[UserSessionEvent]:
        """Get recent logs for dashboard."""
        stmt = select(UserSessionEvent).order_by(UserSessionEvent.timestamp.desc())

        if username:
            stmt = stmt.where(UserSessionEvent.username == username)
        if severity:
            stmt = stmt.where(UserSessionEvent.severity <= severity)

        stmt = stmt.limit(limit)
        res = await session.execute(stmt)
        return list(res.scalars().all())

    async def anonymize_old_events(
        self,
        session: AsyncSession,
        retention_days: int = 90,
        batch_size: int = 1000,
    ) -> int:
        """[GDPR] Batch job to remove PII from old logs."""
        cutoff_date = utcnow() - timedelta(days=retention_days)

        stmt = (
            select(UserSessionEvent)
            .where(
                UserSessionEvent.timestamp < cutoff_date,
                not UserSessionEvent.is_anonymized,
            )
            .limit(batch_size)
        )

        res = await session.execute(stmt)
        events = list(res.scalars().all())

        if not events:
            return 0

        for event in events:
            event.anonymize()
            session.add(event)

        try:
            await session.commit()
            logger.info(
                "analytics.anonymize.success",
                count=len(events),
                cutoff=str(cutoff_date),
            )
            return len(events)
        except SAError as e:
            await session.rollback()
            logger.exception("analytics.anonymize.db_error", error=str(e))
            msg = "Failed to run anonymization job."
            raise RuntimeError(msg) from e

    # ==========================================================================
    # USAGE ANALYTICS (Real Queries)
    # ==========================================================================

    async def get_usage_by_site(
        self,
        session: AsyncSession,
        start_date: datetime | None = None,
        end_date: datetime | None = None,
    ) -> list[dict[str, Any]]:
        """Get bandwidth usage aggregated by site/building.

        Joins radacct with nas and sites tables.
        Falls back to sample data if no real data exists.
        """
        # Default time range: last 30 days
        if not end_date:
            end_date = utcnow()
        if not start_date:
            start_date = end_date - timedelta(days=30)

        # Real query from radacct
        query = text(
            """
            SELECT
                COALESCE(s.name, 'Unknown Site') as site_name,
                COALESCE(s.code, 'UNK') as site_code,
                COUNT(DISTINCT r.acctuniqueid) as session_count,
                COALESCE(SUM(r.acctoutputoctets), 0) as total_upload_bytes,
                COALESCE(SUM(r.acctinputoctets), 0) as total_download_bytes,
                COALESCE(SUM(r.acctinputoctets + r.acctoutputoctets), 0) as total_bytes,
                COUNT(DISTINCT r.username) as unique_users
            FROM radacct r
            LEFT JOIN nas n ON r.nasipaddress::varchar = n.nasname
            LEFT JOIN sites s ON n.site_id = s.id
            WHERE r.acctstarttime BETWEEN :start_date AND :end_date
            GROUP BY s.name, s.code
            ORDER BY total_bytes DESC
        """,
        )

        try:
            result = await session.execute(
                query,
                {"start_date": start_date, "end_date": end_date},
            )
            rows = result.fetchall()

            if rows:
                return [
                    {
                        "site_name": row[0],
                        "site_code": row[1],
                        "session_count": row[2],
                        "total_upload_bytes": row[3],
                        "total_download_bytes": row[4],
                        "total_bytes": row[5],
                        "unique_users": row[6],
                    }
                    for row in rows
                ]
        except SAError as e:
            logger.warning("analytics.usage_by_site.query_failed", error=str(e))

        # Return empty list if no real data
        logger.info("analytics.usage_by_site.no_data")
        return []

    async def get_usage_trends(
        self,
        session: AsyncSession,
        period: str = "day",
        limit: int = 30,
    ) -> list[dict[str, Any]]:
        """Get usage trends over time (time series data).

        [OPTIMATION] Uses TimescaleDB Continuous Aggregates when possible.
        - 'hour' -> AnalyticsHourlyUsage (Warm Store)
        - 'day', 'week', 'month', 'year' -> AnalyticsDailyUsage (Cold Store)

        Ensures "Model is Truth" and fixes previous In/Out octet confusion.
        Input (Client->NAS) = Upload
        Output (NAS->Client) = Download
        """
        from sqlalchemy import func

        from app.domains.analytics.models.aggregation_models import (
            AnalyticsDailyUsage,
            AnalyticsHourlyUsage,
        )

        if period == "hour":
            # Use Hourly Materialized View
            stmt = (
                select(
                    AnalyticsHourlyUsage.bucket.label("period_date"),
                    func.sum(AnalyticsHourlyUsage.session_count).label("sessions"),
                    func.sum(AnalyticsHourlyUsage.total_upload).label("upload_bytes"),
                    func.sum(AnalyticsHourlyUsage.total_download).label(
                        "download_bytes",
                    ),
                )
                .group_by(AnalyticsHourlyUsage.bucket)
                .order_by(AnalyticsHourlyUsage.bucket.desc())
                .limit(limit)
            )

        elif period == "day":
            # Use Daily Materialized View
            stmt = (
                select(
                    AnalyticsDailyUsage.day_bucket.label("period_date"),
                    func.sum(AnalyticsDailyUsage.total_sessions).label("sessions"),
                    func.sum(AnalyticsDailyUsage.total_upload).label("upload_bytes"),
                    func.sum(AnalyticsDailyUsage.total_download).label(
                        "download_bytes",
                    ),
                )
                .group_by(AnalyticsDailyUsage.day_bucket)
                .order_by(AnalyticsDailyUsage.day_bucket.desc())
                .limit(limit)
            )

        else:
            # For longer periods (week, month, year), aggregate the Daily View
            # This is significantly faster than aggregating raw radacct
            trunc_period = period  # 'week', 'month', 'year' are valid date_trunc args
            stmt = (
                select(
                    func.date_trunc(trunc_period, AnalyticsDailyUsage.day_bucket).label(
                        "period_date",
                    ),
                    func.sum(AnalyticsDailyUsage.total_sessions).label("sessions"),
                    func.sum(AnalyticsDailyUsage.total_upload).label("upload_bytes"),
                    func.sum(AnalyticsDailyUsage.total_download).label(
                        "download_bytes",
                    ),
                )
                .group_by(text("period_date"))
                .order_by(text("period_date DESC"))
                .limit(limit)
            )

        try:
            result = await session.execute(stmt)
            rows = result.all()

            if rows:
                return [
                    {
                        "date": row.period_date.isoformat()
                        if row.period_date
                        else None,
                        "sessions": row.sessions,
                        "upload_bytes": row.upload_bytes or 0,
                        "download_bytes": row.download_bytes or 0,
                    }
                    for row in rows
                ]
        except SAError as e:
            logger.warning(
                "analytics.usage_trends.query_failed",
                period=period,
                error=str(e),
            )

        # Return empty list if no data
        return []

    async def get_top_users(
        self,
        session: AsyncSession,
        limit: int = 10,
        start_date: datetime | None = None,
        end_date: datetime | None = None,
    ) -> list[dict[str, Any]]:
        """Get top bandwidth consumers (heavy hitters).
        """
        if not end_date:
            end_date = utcnow()
        if not start_date:
            start_date = end_date - timedelta(days=30)

        query = text(
            """
            SELECT
                username,
                COALESCE(SUM(acctoutputoctets), 0) as upload_bytes,
                COALESCE(SUM(acctinputoctets), 0) as download_bytes,
                COALESCE(SUM(acctinputoctets + acctoutputoctets), 0) as total_bytes,
                COALESCE(SUM(acctsessiontime), 0) as duration_sec
            FROM radacct
            WHERE username IS NOT NULL
              AND acctstarttime BETWEEN :start_date AND :end_date
            GROUP BY username
            ORDER BY total_bytes DESC
            LIMIT :limit
        """,
        )

        try:
            result = await session.execute(
                query,
                {"start_date": start_date, "end_date": end_date, "limit": limit},
            )
            rows = result.fetchall()

            if rows:
                return [
                    {
                        "username": row[0],
                        "upload_bytes": row[1],
                        "download_bytes": row[2],
                        "total_bytes": row[3],
                        "duration_sec": row[4],
                    }
                    for row in rows
                ]
        except SAError as e:
            logger.warning("analytics.top_users.query_failed", error=str(e))

        # Return empty list if no real data
        logger.info("analytics.top_users.no_data")
        return []

    # ==========================================================================
    # HIERARCHICAL ANALYTICS (Pyramid Drill-Down)
    # ==========================================================================

    async def get_site_hierarchy(
        self,
        session: AsyncSession,
        site_id: int,
        start_date: datetime | None = None,
        end_date: datetime | None = None,
    ) -> dict[str, Any]:
        """Get site-level usage with floor breakdown for drill-down.

        Returns:
            Site summary + list of floors with usage stats

        """
        if not end_date:
            end_date = utcnow()
        if not start_date:
            start_date = end_date - timedelta(days=30)

        # Get site info
        site_query = text(
            """
            SELECT id, name, code, category FROM sites WHERE id = :site_id
        """,
        )

        # Get floor-level aggregation
        floor_query = text(
            """
            SELECT
                rm.floor_number,
                COUNT(DISTINCT rm.id) as room_count,
                COUNT(DISTINCT r.acctuniqueid) as session_count,
                COALESCE(SUM(r.acctoutputoctets), 0) as upload_bytes,
                COALESCE(SUM(r.acctinputoctets), 0) as download_bytes,
                COALESCE(SUM(r.acctinputoctets + r.acctoutputoctets), 0) as total_bytes,
                COUNT(DISTINCT r.username) as unique_users
            FROM rooms rm
            LEFT JOIN nas n ON n.room_id = rm.id
            LEFT JOIN radacct r ON r.nasipaddress::varchar = n.nasname
                AND r.acctstarttime BETWEEN :start_date AND :end_date
            WHERE rm.site_id = :site_id AND rm.is_deleted = false
            GROUP BY rm.floor_number
            ORDER BY rm.floor_number
        """,
        )

        try:
            # Get site
            site_result = await session.execute(site_query, {"site_id": site_id})
            site_row = site_result.fetchone()

            if not site_row:
                return {"error": "Site not found"}

            # Get floors
            floor_result = await session.execute(
                floor_query,
                {"site_id": site_id, "start_date": start_date, "end_date": end_date},
            )
            floor_rows = floor_result.fetchall()

            floors = [
                {
                    "floor_number": row[0],
                    "room_count": row[1],
                    "session_count": row[2],
                    "upload_bytes": row[3],
                    "download_bytes": row[4],
                    "total_bytes": row[5],
                    "unique_users": row[6],
                }
                for row in floor_rows
            ]

            # Calculate site totals
            total_bytes = sum(f["total_bytes"] for f in floors)
            total_sessions = sum(f["session_count"] for f in floors)

            return {
                "site": {
                    "id": site_row[0],
                    "name": site_row[1],
                    "code": site_row[2],
                    "category": site_row[3],
                    "total_bytes": total_bytes,
                    "session_count": total_sessions,
                },
                "floors": floors,
                "data_source": "real" if floor_rows else "empty",
            }

        except SAError as e:
            logger.warning("analytics.site_hierarchy.query_failed", error=str(e))
            return {"error": "Failed to load site hierarchy", "details": str(e)}

    async def get_floor_usage(
        self,
        session: AsyncSession,
        site_id: int,
        floor_number: int,
        start_date: datetime | None = None,
        end_date: datetime | None = None,
    ) -> dict[str, Any]:
        """Get floor-level usage with room breakdown.

        Returns:
            Floor summary + list of rooms with usage stats

        """
        if not end_date:
            end_date = utcnow()
        if not start_date:
            start_date = end_date - timedelta(days=30)

        # Get room-level aggregation for this floor
        room_query = text(
            """
            SELECT
                rm.id as room_id,
                rm.name as room_name,
                rm.function as room_function,
                COUNT(DISTINCT r.acctuniqueid) as session_count,
                COALESCE(SUM(r.acctoutputoctets), 0) as upload_bytes,
                COALESCE(SUM(r.acctinputoctets), 0) as download_bytes,
                COALESCE(SUM(r.acctinputoctets + r.acctoutputoctets), 0) as total_bytes,
                COUNT(DISTINCT r.username) as unique_users,
                COUNT(DISTINCT n.id) as device_count
            FROM rooms rm
            LEFT JOIN nas n ON n.room_id = rm.id
            LEFT JOIN radacct r ON r.nasipaddress::varchar = n.nasname
                AND r.acctstarttime BETWEEN :start_date AND :end_date
            WHERE rm.site_id = :site_id
                AND rm.floor_number = :floor_number
                AND rm.is_deleted = false
            GROUP BY rm.id, rm.name, rm.function
            ORDER BY total_bytes DESC
        """,
        )

        try:
            result = await session.execute(
                room_query,
                {
                    "site_id": site_id,
                    "floor_number": floor_number,
                    "start_date": start_date,
                    "end_date": end_date,
                },
            )
            rows = result.fetchall()

            rooms = [
                {
                    "room_id": row[0],
                    "room_name": row[1],
                    "room_function": row[2],
                    "session_count": row[3],
                    "upload_bytes": row[4],
                    "download_bytes": row[5],
                    "total_bytes": row[6],
                    "unique_users": row[7],
                    "device_count": row[8],
                }
                for row in rows
            ]

            total_bytes = sum(r["total_bytes"] for r in rooms)

            return {
                "floor": {
                    "site_id": site_id,
                    "floor_number": floor_number,
                    "room_count": len(rooms),
                    "total_bytes": total_bytes,
                },
                "rooms": rooms,
                "data_source": "real" if rows else "empty",
            }

        except SAError as e:
            logger.warning("analytics.floor_usage.query_failed", error=str(e))
            return {"error": "Failed to load floor usage", "details": str(e)}

    async def get_room_usage(
        self,
        session: AsyncSession,
        room_id: int,
        start_date: datetime | None = None,
        end_date: datetime | None = None,
    ) -> dict[str, Any]:
        """Get room-level usage with device breakdown.

        Returns:
            Room summary + list of devices (NAS/AP) with usage stats

        """
        if not end_date:
            end_date = utcnow()
        if not start_date:
            start_date = end_date - timedelta(days=30)

        # Get room info
        room_query = text(
            """
            SELECT rm.id, rm.name, rm.floor_number, rm.function, s.name as site_name
            FROM rooms rm
            JOIN sites s ON rm.site_id = s.id
            WHERE rm.id = :room_id
        """,
        )

        # Get device-level aggregation
        device_query = text(
            """
            SELECT
                n.id as nas_id,
                n.shortname as device_name,
                n.nasname as ip_address,
                n.type as device_type,
                COUNT(DISTINCT r.acctuniqueid) as session_count,
                COALESCE(SUM(r.acctoutputoctets), 0) as upload_bytes,
                COALESCE(SUM(r.acctinputoctets), 0) as download_bytes,
                COALESCE(SUM(r.acctinputoctets + r.acctoutputoctets), 0) as total_bytes,
                COUNT(DISTINCT r.username) as unique_users
            FROM nas n
            LEFT JOIN radacct r ON r.nasipaddress::varchar = n.nasname
                AND r.acctstarttime BETWEEN :start_date AND :end_date
            WHERE n.room_id = :room_id
            GROUP BY n.id, n.shortname, n.nasname, n.type
            ORDER BY total_bytes DESC
        """,
        )

        try:
            # Get room
            room_result = await session.execute(room_query, {"room_id": room_id})
            room_row = room_result.fetchone()

            if not room_row:
                return {"error": "Room not found"}

            # Get devices
            device_result = await session.execute(
                device_query,
                {"room_id": room_id, "start_date": start_date, "end_date": end_date},
            )
            device_rows = device_result.fetchall()

            devices = [
                {
                    "nas_id": row[0],
                    "device_name": row[1],
                    "ip_address": row[2],
                    "device_type": row[3],
                    "session_count": row[4],
                    "upload_bytes": row[5],
                    "download_bytes": row[6],
                    "total_bytes": row[7],
                    "unique_users": row[8],
                }
                for row in device_rows
            ]

            total_bytes = sum(d["total_bytes"] for d in devices)

            return {
                "room": {
                    "id": room_row[0],
                    "name": room_row[1],
                    "floor_number": room_row[2],
                    "function": room_row[3],
                    "site_name": room_row[4],
                    "total_bytes": total_bytes,
                    "device_count": len(devices),
                },
                "devices": devices,
                "data_source": "real" if device_rows else "empty",
            }

        except SAError as e:
            logger.warning("analytics.room_usage.query_failed", error=str(e))
            return {"error": "Failed to load room usage", "details": str(e)}

    # ==========================================================================
    # DASHBOARD SUMMARY
    # ==========================================================================

    async def get_dashboard_summary(
        self,
        session: AsyncSession,
    ) -> dict[str, Any]:
        """Get comprehensive dashboard summary stats.
        Includes total users, active sessions, and today's bandwidth usage.
        """
        from sqlalchemy import distinct

        from app.domains.analytics.models.aggregation_models import AnalyticsHourlyUsage
        from app.domains.radius.models import RadCheck

        now = utcnow()
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)

        # Try to get real stats
        try:
            # 1. Total RADIUS users
            total_users_stmt = select(func.count(distinct(RadCheck.username))).where(
                RadCheck.attribute == "NT-Password",
            )
            total_users = (await session.execute(total_users_stmt)).scalar() or 0

            # 2. Active sessions (no stop time)
            active_query = text(
                """
                SELECT COUNT(*) FROM radacct WHERE acctstoptime IS NULL
            """,
            )
            active_result = await session.execute(active_query)
            active_sessions = active_result.scalar() or 0

            # 3. Today's sessions & total users active today
            today_query = text(
                """
                SELECT
                    COUNT(*) as sessions,
                    COALESCE(SUM(acctinputoctets + acctoutputoctets), 0) as bytes,
                    COUNT(DISTINCT username) as users
                FROM radacct
                WHERE acctstarttime >= :today
            """,
            )
            today_result = await session.execute(today_query, {"today": today_start})
            today_row = today_result.fetchone()

            # 4. Today's Bandwidth (from Hourly aggregation for performance)
            bandwidth_stmt = select(
                func.coalesce(func.sum(AnalyticsHourlyUsage.total_upload), 0),
                func.coalesce(func.sum(AnalyticsHourlyUsage.total_download), 0),
            ).where(AnalyticsHourlyUsage.bucket >= today_start)
            bw_res = await session.execute(bandwidth_stmt)
            bytes_in, bytes_out = bw_res.one()
            total_bandwidth_today = int((bytes_in or 0) + (bytes_out or 0))

            return {
                "total_users": int(total_users),
                "active_sessions": int(active_sessions),
                "today_sessions": int(today_row[0] if today_row else 0),
                "today_bytes": int(today_row[1] if today_row else 0),
                "today_users_active": int(today_row[2] if today_row else 0),
                "today_bandwidth_bytes": total_bandwidth_today,
                "today_bandwidth_mib": round(total_bandwidth_today / (1024 * 1024), 2),
                "data_source": "real",
            }
        except SAError as e:
            logger.warning("analytics.dashboard_summary.query_failed", error=str(e))

        # Return empty summary
        return {
            "total_users": 0,
            "active_sessions": 0,
            "today_sessions": 0,
            "today_bytes": 0,
            "today_users_active": 0,
            "today_bandwidth_bytes": 0,
            "today_bandwidth_mib": 0,
            "data_source": "empty",
        }

    # ==========================================================================
    # ANOMALY DETECTION (Integration)
    # ==========================================================================

    async def check_anomalies(
        self,
        session: AsyncSession,
        window_days: int = 7,
    ) -> list[dict[str, Any]]:
        """Trigger anomaly detection for traffic spikes.
        (Wrapper around AnomalyService)
        """
        from app.domains.ai.services.anomaly_service import (
            ai_anomaly_service as anomaly_service,
        )

        return await anomaly_service.detect_traffic_anomalies(
            session,
            analysis_window_days=window_days,
        )

    # ==========================================================================
    # FORECAST & HEALTH SCORING (Phase 6)
    # ==========================================================================

    async def get_capacity_forecast(
        self,
        session: AsyncSession,
        months_history: int = 3,
        capacity_limit_mb: int = 100000,  # 100GB daily forecast limit example
    ) -> dict[str, Any]:
        """Predict future bandwidth usage using Linear Regression.
        """
        # 1. Fetch historical daily usage
        utcnow() - timedelta(days=months_history * 30)
        trends = await self.get_usage_trends(
            session,
            period="day",
            limit=months_history * 30,
        )

        if len(trends) < 5:
            return {"error": "Not enough data for forecast"}

        # 2. Prepare data for ML Service
        # Reverse because get_usage_trends returns DESC
        trends.reverse()

        historical_data = []
        for point in trends:
            total_bytes = (point.get("upload_bytes") or 0) + (
                point.get("download_bytes") or 0
            )
            # ML Service expects specific dict format
            if point.get("date"):
                historical_data.append(
                    {
                        "date": datetime.fromisoformat(point["date"]),
                        "usage_bytes": total_bytes,
                    },
                )

        # 3. Use ML Forecasting Service (Polynomial Features)
        from app.domains.analytics.ml.forecasting import forecasting_service

        predictions = forecasting_service.train_and_predict(
            historical_data,
            days_ahead=30,
        )

        if not predictions:
            logger.warning("ML Forecasting returned no results.")
            return {"error": "ML Forecasting failed (Insufficient data)"}

        # 4. Format Output (Maintain backward compatibility structure)
        formatted_predictions = []
        saturation_date = None

        for p in predictions:
            # Check saturation
            predicted_mb = p.predicted_usage_gb * 1024
            if saturation_date is None and predicted_mb >= capacity_limit_mb:
                saturation_date = p.date

            formatted_predictions.append(
                {"date": p.date, "predicted_mb": round(predicted_mb, 2)},
            )

        # Determine trend direction from first and last prediction
        growth_trend = "flat"
        if formatted_predictions:
            first = formatted_predictions[0]["predicted_mb"]
            last = formatted_predictions[-1]["predicted_mb"]
            if last > first * 1.05:  # >5% growth
                growth_trend = "positive"
            elif last < first * 0.95:  # <5% drop
                growth_trend = "negative"

        return {
            "slope": 0.0,  # Semantic meaning lost in polynomial, placeholder
            "intercept": 0.0,
            "growth_trend": growth_trend,
            "saturation_date": saturation_date,
            "forecast_next_30_days": formatted_predictions,
            "model_type": "Polynomial Regression (ML)",
        }

    # ==========================================================================
    # WIDGET DATA PROVIDERS (New for 2026 Dashboard)
    # ==========================================================================

    async def get_security_pulse(self, session: AsyncSession) -> dict[str, Any]:
        """Get real-time security pulse for AI Widget.
        Target: 'kpi_ai_threat_pulse'
        """
        # [INTEGRATION] Call AI Anomaly Service
        from app.domains.ai.services.anomaly_service import (
            ai_anomaly_service as anomaly_service,
        )

        try:
            # Analyze security posture (cached internally by service)
            posture = await anomaly_service.analyze_security_posture()

            # Extract metrics
            risk_score = getattr(posture, "risk_score", 0)
            active_threats = getattr(posture, "active_threats", 0)

            # Determine status and trend
            status = "safe"
            if risk_score > 75:
                status = "critical"
            elif risk_score > 50:
                status = "warning"

            # Simulation for demo: Risk trending slightly up if threats exist
            trend = "stable"
            if active_threats > 0:
                trend = "up"

            return {
                "value": active_threats,
                "unit": "Threats",
                "risk_score": risk_score,
                "status": status,
                "trend": trend,
                "details": f"Risk Score: {risk_score}/100",
            }
        except Exception as e:
            logger.exception("analytics.security_pulse.failed", error=str(e))
            return {
                "value": 0,
                "unit": "Threats",
                "risk_score": 0,
                "status": "unknown",
                "trend": "stable",
            }

    async def get_engine_metrics(self, session: AsyncSession) -> dict[str, Any]:
        """Get Rust Engine performance metrics.
        Target: 'chart_rust_performance'
        """
        # [INTEGRATION] Real-time fetch from high-performance Rust data plane
        import httpx

        from app.core.config import settings

        url = f"{settings.RUST_ENGINE_URL.rstrip('/')}/api/v1/collectors/status"

        try:
            # We use a short timeout (1 sec) since XDP/Metrics should respond instantly
            async with httpx.AsyncClient(timeout=1.0) as client:
                # Supply the required static Engine API Key
                headers = (
                    {"Authorization": f"Bearer {settings.API_KEY.get_secret_value()}"}
                    if hasattr(settings, "API_KEY")
                    else {}
                )
                resp = await client.get(url, headers=headers)
                resp.raise_for_status()
                data = resp.json()

            # The Rust endpoint returns: {"netflow": {"packets_received": X}, "sflow": ...}
            netflow_pps = data.get("netflow", {}).get("packets_received", 0)
            sflow_pps = data.get("sflow", {}).get("packets_received", 0)

            # Combine logic assuming total packets processed
            current_pps = netflow_pps + sflow_pps

            # Calculate a generic latency mapping from the config or use measured round-trip
            # For exact XDP latency we would hit the Go engine, but as an aggregator view we use overall engine latency
            latency_us = resp.elapsed.total_seconds() * 1_000_000

            # Trend data would ideally be queried from timescale over time,
            # here we supply current state and 0s indicating historical aggregation needs to occur client-side or timescale query.
            trend_data = [current_pps] * 10

            return {
                "main_value": f"{current_pps / 1000:.1f}k"
                if current_pps > 1000
                else str(current_pps),
                "main_unit": "PPS",
                "sub_value": f"{latency_us / 1000:.1f}ms",  # Converting micro to milli for readability
                "sub_label": "RT Latency",
                "trend": trend_data,
                "status": "healthy",
            }
        except Exception as e:
            logger.exception("analytics.engine_metrics.failed", error=str(e))
            return {
                "main_value": "0",
                "main_unit": "PPS",
                "sub_value": "N/A",
                "sub_label": "Latency (Offline)",
                "trend": [0] * 10,
                "status": "offline",
            }

    async def get_high_risk_users(
        self,
        session: AsyncSession,
        limit: int = 5,
    ) -> list[dict[str, Any]]:
        """Get users with high risk scores based on AuthAttempts and Behavior.
        Target: 'list_user_risk_score'
        """
        try:
            from sqlalchemy import func, case  # noqa: I001
            from app.domains.observability.models.audit_model import AuthAttempt

            # Look back 24h
            cutoff = datetime.now(UTC) - timedelta(hours=24)

            # Aggregate risk from AuthAttempts
            # Score = Sum of risk_score + (Failed Logins * 10)
            stmt = (
                select(
                    AuthAttempt.username,
                    func.count().label("attempts"),
                    func.sum(case((not AuthAttempt.success, 1), else_=0)).label(
                        "failures",
                    ),
                    func.max(AuthAttempt.risk_score).label("peak_risk"),
                    func.count(func.distinct(AuthAttempt.ip_address)).label("ips"),
                )
                .where(
                    AuthAttempt.attempted_at >= cutoff,
                    AuthAttempt.username.is_not(None),
                )
                .group_by(AuthAttempt.username)
                .order_by(text("failures DESC"))  # Order by failures primarily for now
                .limit(limit)
            )

            # Need to import 'case'
            from sqlalchemy import case

            # Re-build statement with case import scope
            stmt = (
                select(
                    AuthAttempt.username,
                    func.count().label("attempts"),
                    func.sum(case((not AuthAttempt.success, 1), else_=0)).label(
                        "failures",
                    ),
                    func.max(AuthAttempt.risk_score).label("peak_risk"),
                    func.count(func.distinct(AuthAttempt.ip_address)).label("ips"),
                )
                .where(
                    AuthAttempt.attempted_at >= cutoff,
                    AuthAttempt.username.is_not(None),
                )
                .group_by(AuthAttempt.username)
                .limit(limit)
            )

            result = await session.execute(stmt)
            rows = result.all()

            risk_users = []
            for row in rows:
                username, _attempts, failures, peak_risk, ips = row

                # Calculate composite score
                # 1. Base: Peak risk from single attempt (0-100)
                # 2. Penalty: 10 points per failure
                # 3. Penalty: 20 points per extra IP
                composite_score = (peak_risk or 0) + (failures * 10) + ((ips - 1) * 20)

                # Cap at 100 for display, but keep raw for sorting
                display_score = min(100, composite_score)

                status = "safe"
                if display_score > 80:
                    status = "critical"
                elif display_score > 50:
                    status = "warning"

                # Only include if there is some risk
                if display_score > 0:
                    risk_users.append(
                        {
                            "username": username,
                            "risk_score": display_score,
                            "status": status,
                            "details": f"{failures} Failures, {ips} IPs",
                            "_raw_score": composite_score,
                        },
                    )

            # Sort by compiled score descending
            risk_users.sort(key=lambda x: x["_raw_score"], reverse=True)

            return risk_users[:limit]

        except Exception as e:
            logger.exception("analytics.high_risk_users.failed", error=str(e))
            return []

    async def get_ap_health_score(
        self,
        session: AsyncSession,
    ) -> list[dict[str, Any]]:
        """Calculate health score (0-100) for all APs based on:
        - Session Load (30%): from radacct active sessions
        - Error Score (30%): reserved for Zabbix integration — returns 0 if no Zabbix
        - Uptime Score (40%): reserved for Zabbix uptime data — returns 0 if no Zabbix
        [STRICT] No mock data: scores reflect only available datasources.
        """
        query = text(
            """
            SELECT n.id, n.shortname, n.nasname,
                   COUNT(DISTINCT r.acctuniqueid) as active_sessions
            FROM nas n
            LEFT JOIN radacct r ON r.nasipaddress::varchar = n.nasname AND r.acctstoptime IS NULL
            GROUP BY n.id
        """,
        )

        try:
            res = await session.execute(query)
            rows = res.fetchall()

            scores = []
            for row in rows:
                nas_id, name, ip, sessions = row

                # Load Score (0-30): based on active session count
                # Optimal: <50 sessions (score=30). >100 = overloaded (score=0).
                load_score = 30
                if sessions > 100:
                    load_score = 0
                elif sessions > 50:
                    load_score = 15

                # Error Score (0-30): from Zabbix error triggers — 0 if Zabbix not configured
                error_score = 0  # [STRICT] Only real data; no estimation without Zabbix

                # Uptime Score (0-40): from Zabbix availability — 0 if Zabbix not configured
                uptime_score = (
                    0  # [STRICT] Only real data; no estimation without Zabbix
                )

                total_score = load_score + error_score + uptime_score

                scores.append(
                    {
                        "nas_id": nas_id,
                        "name": name,
                        "ip": ip,
                        "active_sessions": sessions,
                        "health_score": total_score,
                        "status": (
                            "Healthy"
                            if total_score > 80
                            else "Warning"
                            if total_score > 50
                            else "Critical"
                        ),
                    },
                )

            return sorted(scores, key=lambda x: x["health_score"])

        except SAError as e:
            logger.warning("analytics.ap_health.query_failed", error=str(e))
            return []


# Singleton instance
analytics_service = AnalyticsService()
