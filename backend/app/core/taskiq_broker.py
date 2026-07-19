"""[PERF] TaskIQ Broker Configuration - Asynchronous Task Queue System.

* Architecture (CNIAP Role Separation):
    ┌──────────────────────────────────────────────────────────────────────────┐
    │  [FastAPI]  --submit task-->  [RabbitMQ]  --consume-->  [TaskIQ Worker]  │
    │       │                                                        │         │
    │       │                                        write result    │         │
    │       └── query result/status <------- [Redis (taskiq-redis)] ◄┘         │
    └──────────────────────────────────────────────────────────────────────────┘

* Component Roles:
    - RabbitMQ (taskiq-aio-pika): Primary broker for job distribution
        * Durable queues, reliable delivery, cross-language ready
        * Handles retry, ack, routing (exchange, routing key)
    - Redis (taskiq-redis): Result backend for status/results
        * Stores: PENDING/RUNNING/FAILED/SUCCESS status
        * Stores: Return values, metadata, timing
        * Enables: Job Dashboard, progress tracking API
    - FastAPI: Control-plane API, submits tasks
    - Worker: Executes async jobs

* Redis DB Isolation:
    - DB0: General cache (app, rate limit)
    - DB1: TaskIQ result backend (taskiq:*)
    - DB2: MAC cache hotspot (hotspot:mac:*)

[OWASP A09] Audit logging for task execution tracking.
"""

from __future__ import annotations

import ssl
from typing import Any

import taskiq_fastapi
from redis.asyncio.sentinel import SentinelConnectionPool
from structlog import get_logger
from taskiq import InMemoryBroker, TaskiqScheduler
from taskiq.schedule_sources import LabelScheduleSource
from taskiq_aio_pika import AioPikaBroker
from taskiq_redis import RedisAsyncResultBackend

from app.core.config import settings
from app.core.rabbitmq import get_rabbitmq_ssl_context
from app.core.taskiq_middleware import PersistentDLQMiddleware
from app.db import base  # noqa: F401

logger = get_logger("app.taskiq")

# ==============================================================================
# RESULT BACKEND INITIALIZATION (Redis)
# ==============================================================================

# [PERF] Redis result backend for job status & results
# NOTE Using Redis DB=1 for isolation (DB0=cache, DB2=hotspot MAC cache)
try:
    result_backend: RedisAsyncResultBackend[Any] | None = None

    if settings.REDIS_TYPE == "sentinel":
        sentinel_nodes = []
        for node in settings.REDIS_SENTINELS:
            host, port = node.split(":")
            sentinel_nodes.append((host, int(port)))

        # Create Sentinel pool for DB=1
        pool = SentinelConnectionPool(
            settings.REDIS_MASTER_NAME,
            sentinel_nodes,
            db=1,
            password=(
                settings.REDIS_PASSWORD.get_secret_value()
                if settings.REDIS_PASSWORD
                else None
            ),
            decode_responses=True,
        )
        # Build a sentinel URL for RedisAsyncResultBackend
        sentinel_url = f"redis+sentinel://{sentinel_nodes[0][0]}:{sentinel_nodes[0][1]}/1?master={settings.REDIS_MASTER_NAME}"
        result_backend = RedisAsyncResultBackend(
            redis_url=sentinel_url,
            result_ex_time=86400,
            keep_results=True,
        )
    else:
        # Build Redis URL with DB=1 for TaskIQ isolation
        redis_taskiq_url = (
            settings.redis_url.replace("/0", "/1")
            if "/0" in settings.redis_url
            else f"{settings.redis_url}/1"
        )

        # [SECURITY] mTLS Configuration for Redis Result Backend
        ssl_params = {}
        if settings.REDIS_SSL:
            cert_dir = settings.REDIS_CERT_DIR
            ssl_params = {
                "ssl_certfile": f"{cert_dir}/client.crt",
                "ssl_keyfile": f"{cert_dir}/client.key",
                "ssl_ca_certs": f"{cert_dir}/ca.crt",
                "ssl_cert_reqs": ssl.CERT_REQUIRED,
                "ssl_check_hostname": False,
            }

        result_backend = RedisAsyncResultBackend(
            redis_url=redis_taskiq_url,
            result_ex_time=86400,  # [PERF] Result TTL: 1 day (24h)
            keep_results=True,  # [AUDIT] Keep results for job history
            **ssl_params,
        )
    logger.info(
        "taskiq.result_backend.initialized",
        backend_type="RedisAsyncResultBackend",
        redis_db=1,
    )
except Exception as e:
    logger.warning(
        "taskiq.result_backend.failed",
        reason=str(e),
    )
    result_backend = None

# ==============================================================================
# BROKER INITIALIZATION WITH RESULT BACKEND
# ==============================================================================

try:
    # [PROD] RabbitMQ-based broker for production
    # NOTE RabbitMQ = primary broker for job distribution (durable, cross-language)

    # [PERF] Environment-aware settings for dev vs prod
    is_dev = settings.is_dev

    # [FIX] RabbitMQ 4.x: Use durable queues (deprecated transient_nonexcl)
    # Reference: https://www.rabbitmq.com/docs/deprecated-features
    # NOTE: Do NOT use x-expires here — it cannot be changed on existing queues
    # and causes PRECONDITION_FAILED errors on restart. Durable queues persist
    # until explicitly deleted, which is the correct RabbitMQ 4.x pattern.
    declare_queues_kwargs = {
        "durable": True,  # [RABBITMQ 4.x] Use durable queues (recommended)
    }

    ssl_context = get_rabbitmq_ssl_context()

    broker = AioPikaBroker(
        url=settings.rabbitmq_url,
        max_channel_number=10 if is_dev else 100,  # [PERF] Lower in dev
        declare_exchange=True,  # [SECURITY] Explicit exchange declaration
        declare_queues=True,  # [RABBITMQ 4.x] Explicitly declare queues
        declare_queues_kwargs=declare_queues_kwargs,
        ssl_context=ssl_context,
        heartbeat=settings.RABBITMQ_HEARTBEAT,
    )

    # [PERF] Attach Redis result backend for status/result storage
    if result_backend is not None:
        broker = broker.with_result_backend(result_backend)
        logger.info(
            "taskiq.broker.with_result_backend",
            note="Redis result backend attached",
        )

    # [STABILITY] Attach Persistent DLQ Middleware (PostgreSQL-backed)

    # taskiq>=0.12 exposes add_middlewares(*middlewares)
    broker.add_middlewares(PersistentDLQMiddleware())
    logger.info("taskiq.broker.dlq_middleware.attached")

    logger.info(
        "taskiq.broker.initialized",
        broker_type="AioPikaBroker",
        url_host=settings.RABBITMQ_HOST,
        has_result_backend=result_backend is not None,
        is_dev_mode=is_dev,
    )
except (ValueError, Exception) as e:
    # [RISK] Fallback to InMemoryBroker for development/testing
    logger.warning(
        "taskiq.broker.fallback_to_memory",
        reason=str(e),
        rabbitmq_url=settings.RABBITMQ_HOST,
    )
    broker = InMemoryBroker()

    # Attach result backend even for InMemoryBroker
    if result_backend is not None:
        broker = broker.with_result_backend(result_backend)

    logger.info(
        "taskiq.broker.initialized",
        broker_type="InMemoryBroker",
        note="NOT for production use",
    )

# [ZERO-TRUST] Middleware for dependency injection in worker
# * Allows FastAPI dependencies (DB session, auth, etc.) in task functions
try:
    taskiq_fastapi.init(
        broker,
        "app.main:app",
    )
    logger.info("taskiq.fastapi_di.initialized")
except ImportError:
    logger.warning(
        "taskiq.fastapi_di.skipped",
        note="taskiq-fastapi not installed — workers lack DI",
    )

# ==============================================================================
# SCHEDULER CONFIGURATION (OPTIONAL)
# ==============================================================================

scheduler: TaskiqScheduler | None = None

if settings.ENABLE_SCHEDULER:
    try:
        # [PERF] Periodic task scheduler

        scheduler = TaskiqScheduler(
            broker=broker,
            sources=[LabelScheduleSource(broker)],
        )
        logger.info("taskiq.scheduler.initialized")
    except (ImportError, ValueError) as e:
        logger.exception(
            "taskiq.scheduler.failed",
            error=str(e),
        )
        scheduler = None

# ==============================================================================
# LIFECYCLE MANAGEMENT
# ==============================================================================
# NOTE: taskiq-aio-pika handles connection lifecycle internally.
# For application startup/shutdown events, use FastAPI lifespan instead.


# ==============================================================================
# TASK DECORATOR FACTORY
# ==============================================================================


def create_task(
    *,
    task_name: str,
    max_retries: int = 3,
    retry_delay: float = 60.0,
    priority: int = 5,
    **kwargs: Any,
) -> Any:
    """[PERF] Factory for task decorator with retry logic.

    Args:
        task_name: Unique task identifier
        max_retries: Maximum retry attempts (default: 3)
        retry_delay: Delay between retries in seconds (default: 60)
        priority: Task priority 0-10 (default: 5)
        **kwargs: Additional arguments for broker.task (e.g., schedule)

    Example:
        @create_task(task_name="sync_radius_sessions", max_retries=5)
        async def sync_sessions():
            pass

    """
    return broker.task(
        task_name=task_name,
        max_retries=max_retries,
        retry_delay=retry_delay,
        priority=priority,
        **kwargs,
    )


# ==============================================================================
# TASK IMPORTS
# ==============================================================================
# [AUDIT] All task modules imported here for worker process discovery.
# TaskIQ workers must import this module to find decorated tasks.
import app.tasks.anomaly_digest  # noqa: E402 # Daily security digest (07:00 UTC)
import app.tasks.automation_tasks  # noqa: E402 # Backup, compliance
import app.tasks.dns_aggregation  # noqa: E402 # DNS hourly rollup
import app.tasks.generation  # noqa: E402 # Voucher generation
import app.tasks.maintenance_tasks  # noqa: E402 # DB cleanup, session pruning
import app.tasks.nas_interface_audit  # noqa: E402 # Durable NAS interface monthly audit
import app.tasks.metrics_aggregation  # noqa: E402 # Metrics rollup
import app.tasks.ml_training  # noqa: E402 # ML nightly training (LSTM/IF)
import app.tasks.notifications  # noqa: E402 # Email, push, webhook
import app.tasks.privacy_cleanup_task  # noqa: E402 # PII retention cleanup
import app.tasks.radius_maintenance  # noqa: E402 # Ghost session cleanup
import app.tasks.reports  # noqa: E402 # Scheduled report generation
import app.tasks.traffic_aggregation  # noqa: E402 # NetFlow aggregation
import app.tasks.zabbix_sync  # noqa: F401, E402 # Zabbix status sync
