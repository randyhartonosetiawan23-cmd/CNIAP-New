"""
Widget Data Resolver Service
Purpose: Resolves data for widgets by routing requests to appropriate backends (DB, Zabbix, etc.).
"""

from datetime import UTC, datetime
from typing import Any

from sqlalchemy import text
from structlog import get_logger

from app.domains.analytics.schemas.widget_schema import DataSourceConfig, DataSourceType
from app.domains.analytics.services.analytics_service import AnalyticsService
from app.domains.observability.services.zabbix_service import zabbix_service


# [ENTERPRISE] Action Service — dispatches widget actions to external systems (Zabbix, etc.)
# This allows widgets to trigger standardized actions without coupling to specific APIs.
class ActionService:
    async def execute(self, action_id: str, params: dict | None = None) -> bool:
        """Execute a predefined action dispatched from a widget.

        Supported actions:
        - ``zabbix.host.enable`` / ``zabbix.host.disable``: Toggle host monitoring
        - ``system.cache.clear``: Flush application cache
        """
        logger.info("action.execute", action=action_id, params=params)
        if action_id == "zabbix.host.enable":
            return await zabbix_service.client.update_host_status(
                params.get("host_id"),
                0,
            )
        if action_id == "zabbix.host.disable":
            return await zabbix_service.client.update_host_status(
                params.get("host_id"),
                1,
            )
        if action_id == "system.cache.clear":
            from app.core.cache import cache

            await cache.clear()
            return True
        logger.warning("action.unknown", action_id=action_id)
        return False


action_service = ActionService()

logger = get_logger("service.widget_resolver")


class WidgetDataResolver:
    def __init__(self) -> None:
        self.analytics_service = (
            AnalyticsService()
        )  # In real app, use dependency injection
        # Zabbix client is global for now
        self.zabbix_service = zabbix_service

    async def resolve(
        self,
        config: DataSourceConfig,
        session: Any | None = None,
        transform_rules: list | None = None,
    ) -> Any:
        """
        Main entry point to resolve data based on config.
        session: Database session (AsyncSession) required for DB queries.
        """
        # [PERFORMANCE] Cache Integration
        # Calculate cache key based on config
        import hashlib
        import json

        from app.core.cache import cache

        # Determine TTL based on source type
        ttl = 60  # Default 1 minute
        if config.type == DataSourceType.INTERNAL_DB:
            ttl = 300  # 5 minutes for DB stats
        elif config.type == DataSourceType.ZABBIX:
            ttl = 60  # 1 minute for monitoring data

        # Create unique cache key
        param_str = json.dumps(config.params, sort_keys=True) if config.params else ""
        param_hash = hashlib.sha256(param_str.encode()).hexdigest()
        cache_key = f"widget:{config.type}:{config.target}:{param_hash}"

        # Try Cache First
        try:
            cached_data = await cache.get(cache_key)
            if cached_data:
                return cached_data
        except Exception as e:
            logger.warning("widget.resolve.cache_error", error=str(e))
            # Proceed to fetch fresh data

        try:
            data = None
            if config.type == DataSourceType.INTERNAL_DB:
                data = await self._resolve_internal_db(config, session)
            elif config.type == DataSourceType.ZABBIX:
                data = await self._resolve_zabbix(config)
            elif config.type == DataSourceType.STATIC:
                data = config.target
            else:
                logger.warning("widget.resolve.unknown_type", type=config.type)

            # [ENTERPRISE] Apply Transformations if any
            if transform_rules:
                data = self._apply_transforms(data, transform_rules)

            # Save to Cache (if data is valid)
            if data is not None:
                await cache.set(cache_key, data, ttl=ttl)

            return data

        except Exception as e:
            logger.exception(
                "widget.resolve.failed",
                target=config.target,
                error=str(e),
            )
            return {"error": "Failed to fetch data", "details": str(e)}

    def _apply_transforms(self, data: Any, rules: list[Any]) -> Any:
        """
        Apply simple transformations using Python's eval (SAFETY: Ensure rules are trusted).
        For Enterprise Safe-Mode, we should use simple_eval or fixed logic.

        Supported expressions:
        - Simple arithmetic: "data['value'] * 100"
        - Status mapping: " 'critical' if data['value'] > 90 else 'ok' "
        """
        if not data or not isinstance(data, dict):
            return data  # Cannot transform non-dict or empty data easily yet

        transformed = data.copy()

        for rule in rules:
            try:
                # SAFE EVAL CONTEXT
                # We inject 'data' into the context
                context = {"data": data}

                # VERY BASIC Safety check (prevent imports)
                if "__" in rule.expression or "import" in rule.expression:
                    logger.warning("transform.security_block", expr=rule.expression)
                    continue

                # Eval
                # Note: In real prod, use 'simpleeval' library
                res = eval(rule.expression, {"__builtins__": {}}, context)  # nosec B307
                transformed[rule.output_key] = res
            except Exception as e:
                logger.warning("transform.failed", rule=rule.output_key, error=str(e))

        return transformed

    async def _resolve_internal_db(self, config: DataSourceConfig, session: Any) -> Any:
        """Resolve Internal DB calls via AnalyticsService."""
        target = config.target
        params = config.params or {}

        # Whitelist of allowed methods mapping
        # Format: "namespace.method" -> (service_method, default_params)

        # We need a way to map the registry string to the actual method
        # For this PoC, we will use a simple if/else or dict mapping

        if target == "analytics.get_active_sessions":
            # Map to dashboard summary for now, or specific query
            summary = await self.analytics_service.get_dashboard_summary(session)
            return {
                "value": summary.get("active_sessions", 0),
                # Trend: positive if sessions above average threshold
                "trend": 5 if summary.get("active_sessions", 0) > 10 else -2,
            }

        if target == "system.get_health_summary_kpi":
            # Real Check: Verify DB connection
            try:
                # We can reuse the session to check DB health
                await session.execute(text("SELECT 1"))
                return {"value": "Healthy", "status": "success", "trend": 100}
            except Exception:
                return {"value": "Degraded", "status": "warning", "trend": -50}

        elif target == "analytics.get_top_users":
            limit = params.get("limit", 5)
            return await self.analytics_service.get_top_users(session, limit=limit)

        # [ENTERPRISE] FreeRADIUS Adapter
        elif target == "radius.auth_stats":
            # [ENTERPRISE] Real Auth Stats from Widget Data Service
            from app.domains.analytics.services.widget_data_service import (
                widget_data_service,
            )

            auth_widget = await widget_data_service.get_auth_stats_widget(session)
            total = auth_widget.success_today + auth_widget.failed_today

            return {
                "success": auth_widget.success_rate,
                "total": total,
                "success_today": auth_widget.success_today,
                "failed_today": auth_widget.failed_today,
                "value": f"{total} Auth Attempts",
                "status": (
                    "success"
                    if auth_widget.success_rate >= 95
                    else "warning"
                    if auth_widget.success_rate >= 80
                    else "critical"
                ),
                "trend": round(
                    auth_widget.success_rate - 95,
                    1,
                ),  # Trend vs baseline of 95%
            }

        else:
            logger.warning("widget.resolve.db.unknown_target", target=target)
            return None

    async def _resolve_zabbix(self, config: DataSourceConfig) -> Any:
        """Resolve Zabbix metrics with intelligent context fallback."""
        try:
            # Check if zabbix is configured
            if not self.zabbix_service.client.url:
                return []

            target = config.target

            # CASE 1: Problems List
            if target == "problem.get":
                severity = config.params.get("severity", 3)
                limit = config.params.get("limit", 10)
                problems = await self.zabbix_service.get_problems(
                    severity_min=severity,
                    limit=limit,
                )

                # Enhanced Mapping for NOC Clarity
                return [
                    {
                        "id": p["eventid"],
                        "title": p["name"],
                        "subtitle": p.get("hosts", [{}])[0].get("name", "Unknown Host"),
                        "value": "Critical" if int(p["severity"]) >= 4 else "Warning",
                        "timestamp": p["clock"],
                        "severity_code": int(p["severity"]),  # For UI coloring
                        "acknowledged": p.get("acknowledged") == "1",
                    }
                    for p in problems
                ]

            # CASE 2: Metrics (Charts)
            # Intelligent Host Resolution:
            # 1. Use host_id from params if present
            # 2. Use "context host" if implied (e.g. from site dashboard - future)
            # 3. Fallback: Find *any* host capable of this metric (first active router)

            host_ids = config.params.get("host_ids", [])
            host_id = host_ids[0] if host_ids else None

            if not host_id:
                # [IMPROVEMENT] Auto-discover a standard router if no host specified
                # This ensures the "Cluster CPU" widget always shows *something* instead of blank
                hosts = await self.zabbix_service.client.get_hosts(limit=1)
                if hosts:
                    host_id = hosts[0]["hostid"]

            if not host_id:
                logger.warning("zabbix.resolve.no_host_found", target=target)
                return []

            # 3. Fetch History
            history_data = await self.zabbix_service.client.get_item_history(
                host_id=host_id,
                item_keys=[target],
                period_hours=1,  # short history for widget
            )

            if not history_data or not history_data[0]["history"]:
                return []

            item_history = history_data[0]["history"]

            # Map to Chart Format (time, value)
            # Reverse to show chronological order
            return [
                {
                    "time": datetime.fromtimestamp(int(h["clock"]), tz=UTC).strftime(
                        "%H:%M",
                    ),
                    "value": float(h["value"]),
                    "original_unit": history_data[0].get(
                        "units",
                        "",
                    ),  # Pass unit for tooltip
                }
                for h in reversed(item_history)
            ]

        except Exception as e:
            logger.exception("zabbix.resolve.error", error=str(e))
            return []


widget_resolver = WidgetDataResolver()
