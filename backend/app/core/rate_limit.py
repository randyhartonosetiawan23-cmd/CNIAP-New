"""CNIAP Rate Limiting Dependencies.

Centralized rate limiting using pyrate-limiter (fastapi-limiter 0.2.0+).
Provides reusable FastAPI Depends() callables for per-endpoint rate limiting.

Usage:
    from app.core.rate_limit import rate_limit_global, rate_limit_strict, rate_limit_auth

    @router.post("/login", dependencies=[Depends(rate_limit_auth)])
    async def login(): ...

    @router.get("/data", dependencies=[Depends(rate_limit_global)])
    async def get_data(): ...
"""

from app.core.config import settings

# Guard against environments where pyrate-limiter / fastapi-limiter are not
# installed (e.g. the taskiq worker image which doesn't need HTTP rate limiting).
try:
    from fastapi_limiter.depends import RateLimiter
    from pyrate_limiter import Duration, Limiter, Rate

    _RATE_LIMIT_PACKAGES_AVAILABLE = True
except ImportError:
    _RATE_LIMIT_PACKAGES_AVAILABLE = False

# ==============================================================================
# FASTAPI DEPENDENCIES
# ==============================================================================


def _is_rate_limit_active() -> bool:
    """Rate limiting only active in staging/production AND when packages are present."""
    if not _RATE_LIMIT_PACKAGES_AVAILABLE:
        return False
    return settings.ENVIRONMENT not in ("testing", "development")


if _is_rate_limit_active():
    # Tier 1: Global API (300 req/min) G�� default for all authenticated endpoints
    _global_limiter = Limiter(Rate(300, Duration.MINUTE))  # type: ignore[possibly-undefined]
    # Tier 2: Auth endpoints G�� login, password reset, token refresh
    _auth_limiter = Limiter(Rate(settings.LOGIN_RATE_LIMIT_PER_MINUTE, Duration.MINUTE))  # type: ignore[possibly-undefined]
    # Tier 3: Strict (5 req/min) G�� sensitive operations: MFA setup, user import, seed
    _strict_limiter = Limiter(Rate(5, Duration.MINUTE))  # type: ignore[possibly-undefined]
    # Tier 4: Write-heavy (60 req/min) G�� CRUD writes, config push, bulk operations
    _write_limiter = Limiter(Rate(60, Duration.MINUTE))  # type: ignore[possibly-undefined]
    # Tier 4b: Read-heavy (300 req/min) G�� dashboard polling, NAS list, telemetry summary
    _read_limiter = Limiter(Rate(300, Duration.MINUTE))  # type: ignore[possibly-undefined]
    # Tier 5: Public portal (30 req/min) G�� captive portal, guest registration
    _public_limiter = Limiter(Rate(30, Duration.MINUTE))  # type: ignore[possibly-undefined]
    # Tier 6: Webhook receiver (120 req/min) G�� Zabbix webhooks, external integrations
    _webhook_limiter = Limiter(Rate(120, Duration.MINUTE))  # type: ignore[possibly-undefined]

    rate_limit_global = RateLimiter(_global_limiter)  # type: ignore[possibly-undefined]
    rate_limit_auth = RateLimiter(_auth_limiter)  # type: ignore[possibly-undefined]
    rate_limit_strict = RateLimiter(_strict_limiter)  # type: ignore[possibly-undefined]
    rate_limit_write = RateLimiter(_write_limiter)  # type: ignore[possibly-undefined]
    rate_limit_read = RateLimiter(_read_limiter)  # type: ignore[possibly-undefined]
    rate_limit_public = RateLimiter(_public_limiter)  # type: ignore[possibly-undefined]
    rate_limit_webhook = RateLimiter(_webhook_limiter)  # type: ignore[possibly-undefined]
else:
    rate_limit_global = None  # type: ignore[assignment]
    rate_limit_auth = None  # type: ignore[assignment]
    rate_limit_strict = None  # type: ignore[assignment]
    rate_limit_write = None  # type: ignore[assignment]
    rate_limit_read = None  # type: ignore[assignment]
    rate_limit_public = None  # type: ignore[assignment]
    rate_limit_webhook = None  # type: ignore[assignment]


def get_rate_limit_dependencies(tier: str = "global") -> list:
    """Get rate limit dependencies for a given tier.

    Returns empty list in testing/development environments.

    Args:
        tier: One of "global", "auth", "strict", "write", "read", "public", "webhook"

    """
    if not _is_rate_limit_active():
        return []

    limiter_map = {
        "global": rate_limit_global,
        "auth": rate_limit_auth,
        "strict": rate_limit_strict,
        "write": rate_limit_write,
        "read": rate_limit_read,
        "public": rate_limit_public,
        "webhook": rate_limit_webhook,
    }

    limiter = limiter_map.get(tier)
    if limiter is None:
        return []

    from fastapi import Depends

    return [Depends(limiter)]
