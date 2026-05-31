"""Background Service Manager.

Encapsulates lifecycle management for background consumers/listeners that run
within the main FastAPI process (unlike TaskIQ workers).

Services:
1. ZTP Listener (RabbitMQ Consumer) - Listens for 'device boot' from Go Engine.
2. Anomaly Consumer (Legacy Consumer) - Listens for anomalies.

[C03-FIX] Centralized error handling and lifecycle management.
"""

import asyncio
import contextlib
from typing import Any

from structlog import get_logger

from app.core.config import settings
from app.core.taskiq_broker import broker

logger = get_logger("core.background_services")


class BackgroundServiceManager:
    """Manages startup/shutdown of background data consumers.
    Ensures they don't block the main event loop and shut down gracefully.
    """

    def __init__(self) -> None:
        self.ztp_task: asyncio.Task[Any] | None = None
        self.accounting_consumer_started = False
        self._lifecycle_lock = asyncio.Lock()
        self._started = False

    async def start_all(self) -> None:
        """Start all background services."""
        # Only start in main process (not TaskIQ worker) and not in tests
        if broker.is_worker_process or settings.is_test:
            logger.debug("background_services.skipped", reason="worker_or_test_mode")
            return

        async with self._lifecycle_lock:
            if self._started:
                logger.debug("background_services.skipped", reason="already_started")
                return

            logger.info("background_services.starting")

            # 1. Start ZTP Listener (Task)
            try:
                from app.domains.automation.services.ztp_listener import start_ztp_listener

                self.ztp_task = asyncio.create_task(start_ztp_listener())
                logger.info("background_services.ztp_listener.started")
            except Exception as e:
                logger.exception("background_services.ztp_listener.failed", error=str(e))

            # 2. Start Anomaly Consumer (Service Class)
            try:
                from app.domains.ai.services.anomaly_consumer import anomaly_consumer

                await anomaly_consumer.start()
                logger.info("background_services.anomaly_consumer.started")
            except Exception as e:
                logger.exception(
                    "background_services.anomaly_consumer.failed",
                    error=str(e),
                )

            # 3. Start Zabbix Alert Consumer (go.zabbix.alerts queue)
            try:
                from app.domains.observability.services.zabbix_alert_consumer import (
                    zabbix_alert_consumer,
                )

                await zabbix_alert_consumer.start()
                logger.info("background_services.zabbix_alert_consumer.started")
            except Exception as e:
                logger.exception(
                    "background_services.zabbix_alert_consumer.failed",
                    error=str(e),
                )

            # 4. Start Flow Stats Consumer (rust.flow.stats queue)
            try:
                from app.domains.analytics.services.flow_stats_consumer import (
                    flow_stats_consumer,
                )

                await flow_stats_consumer.start()
                logger.info("background_services.flow_stats_consumer.started")
            except Exception as e:
                logger.exception(
                    "background_services.flow_stats_consumer.failed",
                    error=str(e),
                )

            # 5. Start RADIUS Event Monitor (radacct/radpostauth polling)
            try:
                from app.domains.radius.services.radius_event_monitor import (
                    radius_event_monitor,
                )

                await radius_event_monitor.start()
                logger.info("background_services.radius_monitor.started")
            except Exception as e:
                logger.exception(
                    "background_services.radius_monitor.failed",
                    error=str(e),
                )

            # 6. Start CoA Result Consumer (go.coa.results queue)
            try:
                from app.domains.radius.services.coa_consumer import coa_result_consumer

                await coa_result_consumer.start()
                logger.info("background_services.coa_result_consumer.started")
            except Exception as e:
                logger.exception(
                    "background_services.coa_result_consumer.failed",
                    error=str(e),
                )

            # 7. Start RADIUS Accounting Consumer (go.radius.accounting exchange)
            # [2026-05-06] AI-ASSISTANT
            # CHANGE  : Register new RadiusAccountingConsumer for real-time policy enforcement
            # REASON  : Enables sub-2s Auto-Disconnect and Dynamic Bandwidth Split upon login
            # IMPACT  : policy_service (ACCOUNTING scope), quota_service, radius_coa_service
            # REF     : implementation_plan.md Phase 4
            try:
                from app.domains.radius.services.radius_accounting_consumer import (
                    radius_accounting_consumer,
                )

                await radius_accounting_consumer.start()
                self.accounting_consumer_started = True
                logger.info("background_services.radius_accounting_consumer.started")
            except Exception as e:
                logger.exception(
                    "background_services.radius_accounting_consumer.failed",
                    error=str(e),
                )

            # 8. Start NAS Telemetry Consumer (go.telemetry.nas.update)
            if settings.RABBITMQ_TELEMETRY_CONSUMER_ENABLED:
                try:
                    from app.domains.observability.services.telemetry_consumer import (
                        telemetry_consumer,
                    )

                    await telemetry_consumer.start()
                    logger.info("background_services.telemetry_consumer.started")
                except Exception as e:
                    logger.exception(
                        "background_services.telemetry_consumer.failed",
                        error=str(e),
                    )
            else:
                logger.info(
                    "background_services.telemetry_consumer.skipped",
                    reason="feature_disabled",
                )

            # 9. Start NATS Telemetry Consumer (telemetry.nas.>)
            try:
                from app.domains.observability.services.nats_telemetry_consumer import (
                    nats_telemetry_consumer,
                )

                await nats_telemetry_consumer.start()
                logger.info("background_services.nats_telemetry_consumer.started")
            except Exception as e:
                logger.exception(
                    "background_services.nats_telemetry_consumer.failed",
                    error=str(e),
                )

            self._started = True

    async def stop_all(self) -> None:
        """Stop all background services."""
        if broker.is_worker_process or settings.is_test:
            return

        async with self._lifecycle_lock:
            if not self._started:
                return

            logger.info("background_services.stopping")

            # 1. Stop ZTP Listener
            if self.ztp_task:
                self.ztp_task.cancel()
                with contextlib.suppress(asyncio.CancelledError):
                    await self.ztp_task
                logger.info("background_services.ztp_listener.stopped")

            # 2. Stop Anomaly Consumer
            try:
                from app.domains.ai.services.anomaly_consumer import anomaly_consumer

                await anomaly_consumer.stop()
                logger.info("background_services.anomaly_consumer.stopped")
            except Exception as e:
                logger.warning(
                    "background_services.anomaly_consumer.stop_error",
                    error=str(e),
                )

            # 3. Stop Zabbix Alert Consumer
            try:
                from app.domains.observability.services.zabbix_alert_consumer import (
                    zabbix_alert_consumer,
                )

                await zabbix_alert_consumer.stop()
                logger.info("background_services.zabbix_alert_consumer.stopped")
            except Exception as e:
                logger.warning(
                    "background_services.zabbix_alert_consumer.stop_error",
                    error=str(e),
                )

            # 4. Stop Flow Stats Consumer
            try:
                from app.domains.analytics.services.flow_stats_consumer import (
                    flow_stats_consumer,
                )

                await flow_stats_consumer.stop()
                logger.info("background_services.flow_stats_consumer.stopped")
            except Exception as e:
                logger.warning(
                    "background_services.flow_stats_consumer.stop_error",
                    error=str(e),
                )

            # 5. Stop RADIUS Event Monitor
            try:
                from app.domains.radius.services.radius_event_monitor import (
                    radius_event_monitor,
                )

                await radius_event_monitor.stop()
                logger.info("background_services.radius_monitor.stopped")
            except Exception as e:
                logger.warning(
                    "background_services.radius_monitor.stop_error",
                    error=str(e),
                )

            # 6. Stop CoA Result Consumer
            try:
                from app.domains.radius.services.coa_consumer import coa_result_consumer

                await coa_result_consumer.stop()
                logger.info("background_services.coa_result_consumer.stopped")
            except Exception as e:
                logger.warning(
                    "background_services.coa_result_consumer.stop_error",
                    error=str(e),
                )

            # 7. Stop RADIUS Accounting Consumer
            if self.accounting_consumer_started:
                try:
                    from app.domains.radius.services.radius_accounting_consumer import (
                        radius_accounting_consumer,
                    )

                    await radius_accounting_consumer.stop()
                    logger.info("background_services.radius_accounting_consumer.stopped")
                except Exception as e:
                    logger.warning(
                        "background_services.radius_accounting_consumer.stop_error",
                        error=str(e),
                    )

            # 8. Stop NAS Telemetry Consumer
            if settings.RABBITMQ_TELEMETRY_CONSUMER_ENABLED:
                try:
                    from app.domains.observability.services.telemetry_consumer import (
                        telemetry_consumer,
                    )

                    await telemetry_consumer.stop()
                    logger.info("background_services.telemetry_consumer.stopped")
                except Exception as e:
                    logger.warning(
                        "background_services.telemetry_consumer.stop_error",
                        error=str(e),
                    )

            # 9. Stop NATS Telemetry Consumer
            try:
                from app.domains.observability.services.nats_telemetry_consumer import (
                    nats_telemetry_consumer,
                )

                await nats_telemetry_consumer.stop()
                logger.info("background_services.nats_telemetry_consumer.stopped")
            except Exception as e:
                logger.warning(
                    "background_services.nats_telemetry_consumer.stop_error",
                    error=str(e),
                )

            self._started = False



background_services = BackgroundServiceManager()
