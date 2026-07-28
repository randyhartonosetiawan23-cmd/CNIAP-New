# ============================================================
# 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-05-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Removed Google OAuth SSO endpoints and public routing registration
# REASON      : User requested purging unused/redundant social login features from captive portal
# RISK        : Users attempting to authenticate via Google OAuth endpoints will receive 404
# MITIGATION  : Client login page has already been updated to only offer NIM/NIP and Guest login methods
# TESTING     : Verified clean server boot and health status
# APPROVAL    : User review policy approved
# REF         : none
# ============================================================

"""CNIAP Backend - The Symbolic Brain
----------------------------------
ARCHITECTURE ROLE: "THE SYMBOLIC BRAIN" & "ORCHESTRATOR"

This backend performs high-level reasoning, decision making, and orchestration.
It consumes signals from the Rust Engine ("The Senses") and applies context-aware
logic (Time, Identity, Location) to make actionable decisions.

DATA FLOW:
1. CONSUME: Polls Rust Engine for anomalies (`/api/v1/anomalies/recent`).
2. CONTEXT: Enriches anomalies with `TimeEngine` (Holidays, Exams) and `Topology` (Location).
3. DECIDE: `PolicyService` applies rules based on enriched context.
4. ACT: Triggers automation or alerts via `ForensicIntelligenceEngine`.
"""

import os
import sys

# [PATCH] Python 3.14 / FastAPI Compatibility Fix
# This MUST be at the very top, before any other app imports that might trigger
# SQLAlchemy model loading or FastAPI router initialization.
try:
    import app.patch_314
except ImportError:
    # If app.patch_314 is not in path yet, we are likely running a script
    # from the scripts/ directory.
    from pathlib import Path

    sys.path.append(str(Path(__file__).resolve().parent.parent))
    try:
        import app.patch_314
    except ImportError:
        pass

import logging as _logging
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from typing import TYPE_CHECKING, Any

import structlog
from fastapi import Depends, FastAPI, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from prometheus_fastapi_instrumentator import Instrumentator
from starlette.exceptions import HTTPException

from app.api.public import portal as public_portal
from app.api.v1.router import api_router
from app.core._sentry import setup_sentry
from app.core.config import settings
from app.core.exceptions import (
    DomainError,
    domain_error_handler,
    global_exception_handler,
    http_exception_handler,
    validation_exception_handler,
)
from app.core.logging_utils import setup_logging
from app.core.middleware import SecurityHeadersMiddleware
from app.core.responses import StandardJSONResponse
from app.core.security_internal import verify_internal_api_key
from app.core.security_middleware import RequestIDMiddleware
from app.core.taskiq_broker import broker
from app.db import base  # noqa: F401
from app.domains.security.pki_router import download_router as pki_download_router
from app.integrations.router import router as integrations_router

if TYPE_CHECKING:
    from collections.abc import AsyncGenerator

try:
    # For Python 3.14+, use new_event_loop_policy() instead of install()
    import asyncio

    import uvloop

    asyncio.set_event_loop_policy(uvloop.EventLoopPolicy())
except ImportError:
    pass  # Fallback to standard asyncio loop (should not happen in prod)

# [PRIVACY] Initialize Logging - IPs visible, cleanup via scheduled task
setup_logging()


class _HealthCheckFilter(_logging.Filter):
    _EXCLUDED = frozenset(["/health", "/ping", "/metrics"])

    def filter(self, record: _logging.LogRecord) -> bool:
        args = record.args
        if isinstance(args, tuple) and len(args) >= 3:
            path = str(args[2]).split("?")[0]
            return path not in self._EXCLUDED
        return True


_logging.getLogger("uvicorn.access").addFilter(_HealthCheckFilter())

# [OBSERVABILITY] Initialize Sentry (if DSN set)
setup_sentry()

logger = structlog.get_logger()


# ==============================================================================
# 1. LIFESPAN (Resource Management)
# ==============================================================================
@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None]:
    """Mengelola siklus hidup aplikasi (Startup & Shutdown).
    - Init Redis (rate limiting)
    - Init TaskIQ broker (RabbitMQ)
    - Init System Scheduler (Maintenance)
    - Graceful shutdown semua resource
    """
    logger.info(
        "startup.init",
        project=settings.PROJECT_NAME,
        env=settings.ENVIRONMENT,
    )

    # [OPS] Log all key configuration at startup so operators can verify without connecting to the container
    logger.info(
        "startup.config",
        postgres_host=settings.POSTGRES_SERVER,
        postgres_db=settings.POSTGRES_DB,
        redis_host=settings.REDIS_HOST,
        rabbitmq_host=settings.RABBITMQ_HOST,
        ssl_mode=settings.POSTGRES_SSL_MODE,
        debug=settings.DEBUG,
        rate_limit=settings.RATE_LIMIT_ENABLED,
        secret_key_len=len(settings.SECRET_KEY.get_secret_value()),
    )
    is_pytest = os.environ.get("CNIAP_PYTEST") == "1"

    # 1) Start System Scheduler (Maintenance Jobs)
    # (Moved to TaskIQ Workers)

    # 2) Redis untuk rate limiter & caching global
    try:
        from app.core.cache import cache

        await cache.init_cache()
        logger.info("startup.redis.success")
    except Exception as e:
        logger.critical("startup.redis.failed", error=str(e))
        if settings.is_prod:
            # Fail fast di production
            raise

    # 3) [PERF] Start policy hit flusher after Redis is ready.
    # [2026-06-08] Codex
    # CHANGE  : Wire policy hit batching flusher into the FastAPI lifecycle.
    # REASON  : Batched policy hits must be persisted periodically; defining the flusher without startup wiring leaves hit_count stale.
    # IMPACT  : Policy metrics update in bounded batches while accounting decisions remain synchronous.
    # REF     : CNIAP-DEV-CPU-OPT-2026-06-08
    if not broker.is_worker_process and not settings.is_test and not is_pytest:
        try:
            from app.domains.policy.services.policy_service import policy_service

            await policy_service._setup_hit_flusher()
        except Exception as e:
            logger.exception("startup.policy_hit_flusher.failed", error=str(e))

    # 4) TaskIQ broker (RabbitMQ) - hanya di main process
    # [FIX] Skip in testing to prevent deadlocks
    if not broker.is_worker_process and not settings.is_test and not is_pytest:
        try:
            await broker.startup()
            logger.info("startup.broker.success")
        except Exception as e:
            logger.exception("startup.broker.failed", error=str(e))

    # 4) [PERF] Database connection pool warmup
    try:
        from app.db.session import check_database_connection, verify_database_version

        # Verify Version First (Audit Requirement)
        await verify_database_version()

        if await check_database_connection():
            logger.info("startup.database.pool_warmup.success")
        else:
            logger.warning("startup.database.pool_warmup.failed")
    except Exception as e:
        logger.exception("startup.database.pool_warmup.error", error=str(e))

    # 5) [SECURITY] Auto-create super admin if none exists
    try:
        from app.core.init_superadmin import ensure_superadmin_exists

        created = await ensure_superadmin_exists()
        if created:
            logger.info("startup.superadmin.created")
        else:
            logger.debug("startup.superadmin.exists")
    except Exception as e:
        logger.exception("startup.superadmin.error", error=str(e))

    # 6) [DATA] Seed default data (Roles, Features, Settings, Dictionary, Plans)
    # [FIX] Skip in testing — tests manage their own data via fixtures
    # Check both settings.is_test AND CNIAP_PYTEST env var (Docker tests may not set ENVIRONMENT=testing)
    if not settings.is_test and not is_pytest and not broker.is_worker_process:
        try:
            from app.core.init_seed_data import run_all_seeds

            seed_results = await run_all_seeds()
            logger.info("startup.seed_data.complete", results=seed_results)
        except Exception as e:
            logger.exception("startup.seed_data.error", error=str(e))

    # 7) [DEV CUTOVER] Reconcile Rust DB0 NAS attribution keys.
    # [2026-05-31] Codex
    # CHANGE  : Refresh canonical NAS reverse lookups during development startup only.
    # REASON  : Existing NAS records need DB0 attribution after the Rust cutover without rewriting telemetry or calling external systems.
    # IMPACT  : Development startup adds one bounded NAS inventory read and one Redis SET per NAS.
    # REF     : NAS-REDIS-CHANNEL-OWNERSHIP
    if settings.is_dev and not is_pytest and not broker.is_worker_process:
        try:
            from app.db.session import session_scope
            from app.domains.radius.services.nas_service import nas_service

            async with session_scope() as session:
                sync_result = await nas_service.sync_canonical_lookup_to_redis(session)
            logger.info("startup.nas_lookup_sync.complete", **sync_result)
        except Exception as e:
            logger.exception("startup.nas_lookup_sync.failed", error=str(e))

    # 7b) [SESSION RECONCILE] Seed NAS radius channel from radacct on startup.
    # [2026-06-08] Codex
    # CHANGE  : Warm-up cniap:nas:{id}:radius Redis hash with live session counts.
    # REASON  : Redis is empty after restart; without this, Active Sessions stays 0
    #           until the first accounting.start/stop event arrives from RabbitMQ.
    #           One bounded query using ix_radacct_nas_active partial index.
    # IMPACT  : NAS Active Sessions KPI card, telemetry summary, per-row counts.
    # REF     : NAS-SESSION-COUNT-GAP
    if not is_pytest and not broker.is_worker_process:
        try:
            from app.db.session import session_scope
            from app.domains.radius.services.nas_service import nas_service

            async with session_scope() as session:
                reconcile_result = await nas_service.reconcile_nas_session_counts(
                    session,
                )
            logger.info("startup.nas_session_reconcile.complete", **reconcile_result)
        except Exception as e:
            logger.exception("startup.nas_session_reconcile.failed", error=str(e))

    # 7c) [SESSION RECONCILE PERIODIC] Background periodic refresh of NAS session counts.
    # [2026-06-30] Codex
    # CHANGE  : Added asyncio background loop as fallback when TaskIQ scheduler
    #           does not reliably dispatch the cron task.
    # REASON  : Without periodic refresh, NAS Active Sessions KPI drifts from
    #           actual radacct state between backend restarts.
    # IMPACT  : One bounded radacct query every 5 minutes in the main process.
    # REF     : NAS-SESSION-COUNT-GAP
    if not is_pytest and not broker.is_worker_process:
        try:
            from app.domains.radius.services.nas_service import nas_service

            reconcile_interval = settings.NAS_SESSION_RECONCILE_INTERVAL_CRON
            # Convert cron "*/5 * * * *" -> seconds (use 300 as fallback)
            import re

            cron_match = re.search(r"\*/(\d+)", reconcile_interval)
            if cron_match:
                interval_seconds = int(cron_match.group(1)) * 60
            else:
                interval_seconds = 300

            async def _periodic_nas_reconcile_loop() -> None:
                while True:
                    try:
                        await asyncio.sleep(interval_seconds)
                        from app.db.session import session_scope

                        async with session_scope() as session:
                            result = await nas_service.reconcile_nas_session_counts(
                                session,
                            )
                        logger.info("periodic.nas_session_reconcile.complete", **result)
                    except asyncio.CancelledError:
                        logger.info("periodic.nas_session_reconcile.cancelled")
                        break
                    except Exception:
                        logger.exception("periodic.nas_session_reconcile.error")

            _periodic_reconcile_task = asyncio.create_task(
                _periodic_nas_reconcile_loop(),
            )
            app.state._periodic_reconcile_task = _periodic_reconcile_task
            logger.info(
                "startup.nas_session_reconcile.periodic.started",
                interval_seconds=interval_seconds,
            )
        except Exception as e:
            logger.exception(
                "startup.nas_session_reconcile.periodic.failed",
                error=str(e),
            )

    # 8) [INTEGRATION] Start Background Services (ZTP, Anomaly Consumer)
    # [FIX] Skip in testing to prevent background tasks from interfering/hanging
    if not settings.is_test and not is_pytest:
        try:
            from app.core.background_services import background_services

            await background_services.start_all()
        except Exception as e:
            logger.exception("startup.background_services.failed", error=str(e))

    # 8b) [NAS OUTAGE] Start periodic outage detection background task
    # Polls Redis canonical channels for state transitions and manages incidents.
    if not settings.is_test and not is_pytest:
        try:
            from app.tasks.nas_outage_tasks import start_outage_detection

            await start_outage_detection()
        except Exception as e:
            logger.exception("startup.nas_outage_detection.failed", error=str(e))

    # 9) [STABILITY] Pydantic 2 Model Rebuild (SQLModel Relationship Fix)
    # Ensure all forward references are resolved after all modules are loaded.
    try:
        from app.domains.radius.models import Nas, NetworkEndpoint
        from app.domains.radius.schemas.radius_profile import RadiusProfileRead
        from app.domains.radius.schemas.radius_user import RadiusUserRead
        from app.domains.topology.models.topology import Rack, Room, Site

        for model in [
            Nas,
            NetworkEndpoint,
            Site,
            Room,
            Rack,
            RadiusUserRead,
            RadiusProfileRead,
        ]:
            try:
                model.model_rebuild()
                logger.debug("startup.pydantic.rebuild.success", model=model.__name__)
            except Exception:
                logger.exception(
                    "startup.pydantic.rebuild.failed",
                    model=model.__name__,
                )
    except Exception:
        logger.exception("startup.pydantic.rebuild.import_error")

    # === Aplikasi jalan ===
    yield

    # === Shutdown ===
    logger.info("shutdown.init")

    from app.core.background_services import background_services

    await background_services.stop_all()

    # [2026-06-30] Codex
    # CHANGE  : Cancel periodic NAS reconcile background task on shutdown.
    # REASON  : Prevents stale background tasks from running after lifecycle ends.
    # REF     : NAS-SESSION-COUNT-GAP
    _reconcile_task = getattr(app.state, "_periodic_reconcile_task", None)
    if _reconcile_task and not _reconcile_task.done():
        _reconcile_task.cancel()
        logger.info("shutdown.nas_session_reconcile.periodic.cancelled")
    # [2026-07-03] OpenCode
    # CHANGE  : Stop NAS Outage detection background task on shutdown.
    # REASON  : Prevents stale background tasks from running after lifecycle ends.
    # REF     : Phase 1 - NAS Outage Audit & SLA
    try:
        from app.tasks.nas_outage_tasks import stop_outage_detection

        await stop_outage_detection()
    except Exception as e:
        logger.exception("shutdown.nas_outage_detection.failed", error=str(e))

    # [2026-06-08] Codex
    # CHANGE  : Flush and stop policy hit batching after background consumers stop.
    # REASON  : Accounting consumers can record policy hits until shutdown; final flush must happen before Redis closes.
    # IMPACT  : Avoids losing the last interval of policy hit metrics during backend restarts.
    # REF     : CNIAP-DEV-CPU-OPT-2026-06-08
    if not broker.is_worker_process and not settings.is_test and not is_pytest:
        try:
            from app.domains.policy.services.policy_service import policy_service

            await policy_service._shutdown_hit_flusher()
        except Exception as e:
            logger.exception("shutdown.policy_hit_flusher.failed", error=str(e))

    if not broker.is_worker_process and not is_pytest:
        await broker.shutdown()
        logger.info("shutdown.broker.closed", is_worker=broker.is_worker_process)
    elif is_pytest:
        logger.info("shutdown.broker.skipped_in_pytest")
    else:
        logger.info(
            "shutdown.broker.skipped_in_worker",
            is_worker=broker.is_worker_process,
        )

    from app.core.cache import cache

    await cache.close()
    logger.info("shutdown.redis.closed")


# ==============================================================================
# 2. APP SETUP
# ==============================================================================


def is_running_as_worker() -> bool:
    """[STABILITY] Detect if the current process is a TaskIQ worker.
    Checked during early app initialization to prevent lifespan clashes.
    """
    # 1. Check explicit environment variable (Set in docker-compose)
    if os.environ.get("TASKIQ_WORKER") == "true":
        return True

    # 2. Fallback: Check command line arguments
    # taskiq worker ...
    return bool(
        any(arg == "worker" for arg in sys.argv)
        and any("taskiq" in arg for arg in sys.argv),
    )


def get_lifespan() -> Any:
    """Determine lifespan based on process type."""
    if is_running_as_worker():

        @asynccontextmanager
        async def worker_lifespan(_app: FastAPI) -> AsyncGenerator[None]:
            import os

            # [2026-05-08] AI-ASSISTANT
            # CHANGE  : Added cache.init_cache() to worker startup lifecycle
            # REASON  : Workers were running without Redis because worker_lifespan
            #           only yielded without initializing the cache singleton.
            #           This caused cache.lock.no_redis warnings on every
            #           distributed_lock() call, disabling cross-worker coordination.
            # IMPACT  : maintenance_tasks, automation_tasks — all distributed locks
            # REF     : none
            logger.info("worker.lifespan.started", pid=os.getpid())

            # Init Redis for distributed locking in worker tasks
            try:
                from app.core.cache import cache

                await cache.init_cache()
                logger.info("worker.redis.initialized")
            except Exception as e:
                logger.warning("worker.redis.failed", error=str(e))

            yield

            # Graceful Redis shutdown
            try:
                from app.core.cache import cache

                await cache.close()
                logger.info("worker.redis.closed")
            except Exception as e:
                logger.debug("worker.redis.close_failed", error=str(e))

            logger.info("worker.lifespan.stopped", pid=os.getpid())

        return worker_lifespan
    return lifespan


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.API_VERSION,
    description="CNIAP Enterprise API (Zero Trust)",
    openapi_url=f"{settings.API_V1_STR}/openapi.json",
    lifespan=get_lifespan(),
    docs_url="/docs" if not settings.is_prod else None,
    redoc_url=None,
    default_response_class=StandardJSONResponse,
)

# [SECURITY] 3. Global Exception Handling (Secure SDLC)
# Prevent stack trace leakage and standardize error formats

app.add_exception_handler(HTTPException, http_exception_handler)
app.add_exception_handler(RequestValidationError, validation_exception_handler)
app.add_exception_handler(DomainError, domain_error_handler)  # type: ignore[arg-type]
app.add_exception_handler(Exception, global_exception_handler)


# [SECURITY] CORS Origins - In development, allow common local IPs
# [SECURITY] Never default to wildcard ??? require explicit origins
allowed_origins = settings.BACKEND_CORS_ORIGINS
if not allowed_origins:
    if settings.is_dev:
        allowed_origins = ["http://localhost:3000", "http://127.0.0.1:3000"]
    else:
        raise ValueError("BACKEND_CORS_ORIGINS must not be empty in production!")
if settings.is_dev and "*" not in allowed_origins:
    # Add common development origins
    dev_origins = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://0.0.0.0:3000",
    ]
    # Add common Docker/WSL network ranges
    for ip_prefix in ["172.20.", "172.18.", "10.20.", "192.168."]:
        for port in [3000, 8080]:
            for i in range(1, 255):
                # Only add a sample, not all 255
                if i in [1, 95, 240, 229]:
                    dev_origins.append(f"http://{ip_prefix}{i}:{port}")
    allowed_origins = list(set(allowed_origins + dev_origins))

# [SECURITY] 1. Headers Hardening (OWASP)
app.add_middleware(SecurityHeadersMiddleware)

# [ZERO-TRUST] Request ID Correlation for distributed tracing
app.add_middleware(RequestIDMiddleware)

# [SECURITY] 2. CORS (Restrictive)
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=settings.CORS_ALLOW_CREDENTIALS,
    allow_methods=["*"],
    allow_headers=["*"],
)

trusted_hosts = settings.TRUSTED_HOSTS or ["*"]
app.add_middleware(TrustedHostMiddleware, allowed_hosts=trusted_hosts)

# [PERF] 3. GZip Compression
if settings.GZIP_ENABLED:
    from fastapi.middleware.gzip import GZipMiddleware

    app.add_middleware(GZipMiddleware, minimum_size=settings.GZIP_MIN_SIZE)


# ... (imports)

# ==============================================================================
# 4. OBSERVABILITY
# ==============================================================================

# [OBSERVABILITY] Prometheus Metrics (Best Practice)
# Expose /metrics endpoint for scraping by Zabbix/Prometheus
instrumentator = Instrumentator(
    should_group_status_codes=False,
    should_ignore_untemplated=True,
    should_instrument_requests_inprogress=True,
    excluded_handlers=["/metrics", "/health", "/docs", "/openapi.json"],
    inprogress_name="inprogress",
    inprogress_labels=True,
)
instrumentator.instrument(app).expose(app)


# ==============================================================================
# 5. ROUTING
# ==============================================================================
# V1 API (authenticated)
# [SECURITY] Rate limiting is disabled in testing environment to allow API integration tests
if settings.ENVIRONMENT in ("testing", "development"):
    app.include_router(api_router, prefix=settings.API_V1_STR)
else:
    # [SECURITY] Global Rate Limit (300 req/min) for production
    from app.core.rate_limit import get_rate_limit_dependencies

    app.include_router(
        api_router,
        prefix=settings.API_V1_STR,
        dependencies=get_rate_limit_dependencies("global"),
    )

# Public API (no auth - Captive Portal, OAuth)

app.include_router(
    public_portal.router,
    prefix="/api/public/portal",
    tags=["Captive Portal"],
)

# [2026-07-11] Mount integrations webhook receiver (Zabbix, Slack, RADIUS)
app.include_router(
    integrations_router,
    prefix=settings.API_V1_STR,
    tags=["Integrations"],
)
# PKI Download (Target Routers - root level mapping for /pki and /.well-known/pki)
# [DATE: 2026-07-21] [Antigravity]
# CHANGE      : Added PKI download router registration on the root app instance.
# REASON      : Enforce direct access to /pki and /.well-known/pki endpoints bypassing /api/v1 prefix constraints.
# IMPACT      : Target routers can pull PEM files using Bearer authorization.
# REF         : none
app.include_router(pki_download_router)


# ==============================================================================
# 6. SYSTEM ENDPOINTS
# ==============================================================================
@app.get("/health", tags=["System"])
async def health_check() -> StandardJSONResponse:
    """Basic health check endpoint.
    Used by Kubernetes/Docker liveness probes.
    """
    from app.core.responses import StandardJSONResponse

    return StandardJSONResponse(
        content={
            "status": "healthy",
            "env": settings.ENVIRONMENT,
            "version": settings.API_VERSION,
        },
    )


@app.get(
    "/health/engines",
    tags=["System"],
    dependencies=[Depends(verify_internal_api_key)],
)
async def engine_health_check() -> StandardJSONResponse:
    """Check health status of Go and Rust engines.

    Returns status of each engine and overall health.
    """
    import time

    import httpx

    from app.core.responses import StandardJSONResponse

    engines: dict[str, dict[str, Any]] = {
        "go_engine": {
            "url": f"{settings.GO_ENGINE_URL}/health",
            "status": "unknown",
            "latency_ms": None,
            "error": None,
        },
        "rust_engine": {
            "url": f"{settings.RUST_ENGINE_URL}/health",
            "status": "unknown",
            "latency_ms": None,
            "error": None,
        },
    }

    async with httpx.AsyncClient(timeout=5.0) as client:
        headers = {"X-API-Key": settings.INTERNAL_API_KEY.get_secret_value()}
        for engine_info in engines.values():
            try:
                start = time.time()
                response = await client.get(engine_info["url"], headers=headers)
                latency = (time.time() - start) * 1000

                if response.status_code == 200:
                    engine_info["status"] = "healthy"
                    engine_info["latency_ms"] = round(latency, 2)
                else:
                    engine_info["status"] = "unhealthy"
                    engine_info["error"] = f"HTTP {response.status_code}"
            except httpx.ConnectError:
                engine_info["status"] = "unavailable"
                engine_info["error"] = "Connection refused"
            except httpx.TimeoutException:
                engine_info["status"] = "timeout"
                engine_info["error"] = "Request timeout"
            except Exception as e:
                engine_info["status"] = "error"
                engine_info["error"] = str(e)

    # Overall status
    all_healthy = all(e["status"] == "healthy" for e in engines.values())
    status_code = status.HTTP_200_OK

    return StandardJSONResponse(
        content={
            "overall": "healthy" if all_healthy else "degraded",
            "engines": engines,
        },
        status_code=status_code,
    )


@app.get(
    "/health/deep",
    tags=["System"],
    dependencies=[Depends(verify_internal_api_key)],
)
async def deep_health_check() -> dict[str, Any]:
    """Deep health check - verifies all infrastructure dependencies.

    Checks:
    - PostgreSQL/TimescaleDB connection
    - Redis connection
    - RabbitMQ connection
    - Go Engine health
    - Rust Engine health

    Used for readiness probes and SRE monitoring.
    """
    import time

    import httpx

    health: dict[str, dict[str, Any]] = {}

    # 1. Database check
    try:
        from app.db.session import check_database_connection

        start = time.time()
        db_ok = await check_database_connection()
        latency = (time.time() - start) * 1000
        health["database"] = {
            "status": "healthy" if db_ok else "unhealthy",
            "latency_ms": round(latency, 2),
        }
    except Exception as e:
        health["database"] = {"status": "error", "error": str(e)}

    # 2. Redis check
    try:
        from app.core.cache import cache

        start = time.time()
        if cache.redis:
            await cache.redis.ping()
            latency = (time.time() - start) * 1000
            health["redis"] = {"status": "healthy", "latency_ms": round(latency, 2)}
        else:
            health["redis"] = {"status": "not_configured"}
    except Exception as e:
        health["redis"] = {"status": "error", "error": str(e)}

    # 3. RabbitMQ check (Deep connection test)
    try:
        from aio_pika import connect_robust

        from app.core.config import settings
        from app.core.rabbitmq import get_rabbitmq_ssl_context

        start = time.time()
        # [SECURITY] Use consistent SSL context for health check
        ssl_context = get_rabbitmq_ssl_context()

        # Create a transient connection just for check
        connection = await connect_robust(
            settings.rabbitmq_url,
            timeout=5,
            ssl_context=ssl_context,
        )
        await connection.close()

        latency = (time.time() - start) * 1000
        health["rabbitmq"] = {
            "status": "healthy",
            "latency_ms": round(latency, 2),
            "mode": "unknown",  # Simplified for check
        }
    except Exception as e:
        health["rabbitmq"] = {"status": "error", "error": str(e)}

    # 4. Engine health checks
    engines_urls = {
        "go_engine": f"{settings.GO_ENGINE_URL}/health",
        "rust_engine": f"{settings.RUST_ENGINE_URL}/health",
    }

    async with httpx.AsyncClient(timeout=3.0) as client:
        headers = {"X-API-Key": settings.INTERNAL_API_KEY.get_secret_value()}
        for engine_name, url in engines_urls.items():
            try:
                start = time.time()
                response = await client.get(url, headers=headers)
                latency = (time.time() - start) * 1000
                if response.status_code == 200:
                    health[engine_name] = {
                        "status": "healthy",
                        "latency_ms": round(latency, 2),
                    }
                else:
                    health[engine_name] = {
                        "status": "unhealthy",
                        "error": f"HTTP {response.status_code}",
                    }
            except httpx.ConnectError:
                health[engine_name] = {"status": "unavailable"}
            except httpx.TimeoutException:
                health[engine_name] = {"status": "timeout"}
            except Exception as e:
                health[engine_name] = {"status": "error", "error": str(e)}

    # Overall status
    statuses = [v.get("status") for v in health.values()]
    if all(s == "healthy" for s in statuses):
        overall = "healthy"
    elif any(s in ("error", "unhealthy") for s in statuses):
        overall = "unhealthy"
    else:
        overall = "degraded"

    return {
        "overall": overall,
        "timestamp": datetime.now(UTC).isoformat(),
        "dependencies": health,
    }


@app.get("/", tags=["System"])
async def root() -> dict[str, str | None]:
    return {
        "message": f"Welcome to {settings.PROJECT_NAME}",
        "docs": "/docs" if not settings.is_prod else None,
    }
