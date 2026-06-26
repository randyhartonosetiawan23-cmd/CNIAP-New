from typing import Any

from structlog import get_logger

logger = get_logger("service.redis_session_validator")


async def filter_active_sessions_redis(
    username: str,
    sessions: list[Any],
) -> list[Any]:
    if not sessions:
        return sessions
    try:
        import ssl
        import redis.asyncio as redis
        from app.core.config import settings

        redis_url = str(settings.redis_uri).rsplit("/", 1)[0] + "/0"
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

        r = await redis.from_url(redis_url, decode_responses=True, **ssl_params)
        async with r:
            user_session_key = f"radius:user_sessions:{username}"
            redis_sids = await r.smembers(user_session_key)

            total = len(sessions)
            if not redis_sids:
                logger.info(
                    "quota.redis_validate.no_active_sessions",
                    username=username,
                    total_radacct_sessions=total,
                )
                return []

            filtered = []
            skipped = 0
            for s in sessions:
                if s.acctsessionid in redis_sids:
                    filtered.append(s)
                else:
                    skipped += 1
                    logger.info(
                        "quota.stale_coa_skip_redis",
                        username=username,
                        session_id=s.acctsessionid,
                    )

            if skipped > 0 or total > 0:
                logger.debug(
                    "quota.redis_validate.summary",
                    username=username,
                    total=total,
                    kept=len(filtered),
                    skipped=skipped,
                )
            return filtered
    except Exception as e:
        logger.warning("quota.redis_validate.failed", error=str(e))
        return sessions
