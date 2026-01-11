"""
Sentry Integration Module.

[OBSERVABILITY] Centralized error tracking configuration.
"""
import sentry_sdk
from structlog import get_logger

from app.core.config import settings

logger = get_logger("core.sentry")


def setup_sentry() -> None:
    """
    Initialize Sentry SDK if DSN is configured.
    """
    if not settings.SENTRY_DSN:
        logger.info("sentry.disabled", reason="DSN not set")
        return

    try:
        sentry_sdk.init(
            dsn=settings.SENTRY_DSN,
            environment=settings.ENVIRONMENT,
            release=settings.API_VERSION,
            traces_sample_rate=settings.SENTRY_TRACES_SAMPLE_RATE,
            profiles_sample_rate=settings.SENTRY_PROFILING_SAMPLE_RATE,
        )
        logger.info("sentry.enabled", dsn="configured")
    except Exception as e:
        logger.error("sentry.init_failed", error=str(e))
