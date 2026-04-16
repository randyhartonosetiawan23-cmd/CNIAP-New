"""
HaveIBeenPwned Password Check Utility.
Implements k-Anonymity model for secure password compromise checking.
"""

import hashlib

import httpx
from structlog import get_logger

logger = get_logger("security.pwned")

HIBP_API_URL = "https://api.pwnedpasswords.com/range/"


async def is_password_pwned(password: str) -> bool:
    """
    Check if a password has been exposed in data breaches.
    Uses k-Anonymity (only sends first 5 chars of SHA1 hash).

    Returns:
        True if password is compromised (found in breach list).
        False if safe or if check fails (fail-open for UX).
    """
    if not password:
        return False

    try:
        # 1. SHA-1 Hash the password (required by HIBP)
        sha1_hash = (
            hashlib.sha1(password.encode("utf-8"), usedforsecurity=False)
            .hexdigest()
            .upper()
        )
        prefix = sha1_hash[:5]
        suffix = sha1_hash[5:]

        # 2. Query HIBP API with prefix only
        async with httpx.AsyncClient(timeout=3.0) as client:
            response = await client.get(f"{HIBP_API_URL}{prefix}")

        if response.status_code != 200:
            logger.warning(
                "pwned.api_error",
                status=response.status_code,
                url=response.url,
            )
            return False  # Fail open

        # 3. Check if suffix is in response
        # Response checks: suffix:count\r\n
        hashes = (line.split(":") for line in response.text.splitlines())
        for h, count in hashes:
            if h == suffix:
                logger.warning("pwned.compromised_password_detected", count=count)
                return True

        return False

    except Exception as e:
        logger.exception("pwned.check_failed", error=str(e))
        return False  # Fail open to avoid blocking users if external service is down
