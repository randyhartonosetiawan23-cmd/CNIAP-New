import asyncio
import logging
import sys

import httpx

# Configure logging
logging.basicConfig(level=logging.INFO, format="%(message)s")
logger = logging.getLogger("iap_security")

# Configuration
BASE_URL = "https://acc.politala.ac.id"
ENDPOINTS = [
    "/infra/zabbix",
    "/infra/zabbix/index.php",
    "/infra/rabbitmq",
    "/infra/rabbitmq/",
    "/infra/pgadmin",
    "/infra/pgadmin/browser/",
]


async def verify_endpoint(client, path):
    url = f"{BASE_URL}{path}"
    logger.info(f"[*] Testing {url} ... ")
    try:
        response = await client.get(url, follow_redirects=False, timeout=10.0)

        # Analyze Response
        status = response.status_code

        # Pass Criteria:
        # 401: Unauthorized (Traefik ForwardAuth - Backend said NO) - BEST
        # 403: Forbidden (Traefik ForwardAuth - Session exists but invalid role)
        # 307/302: Redirect (If backend redirects to Login - Acceptable but 401 is better for APIs)

        if status in [401, 403]:
            logger.info(f"✅ PASS (Status: {status})")
            return True
        elif status in [301, 302, 307, 308]:
            location = response.headers.get("Location", "Unknown")
            logger.warning(f"⚠️  REDIRECT (Status: {status}) -> {location}")

            # Follow one redirect to see what's behind
            logger.info("    Following redirect... ")
            try:
                resp2 = await client.get(url, follow_redirects=True, timeout=10.0)
                status2 = resp2.status_code
                if status2 in [401, 403]:
                    logger.info(f"✅ PASS (Final Status: {status2})")
                    return True
                elif status2 == 200:
                    if "Login" in resp2.text or "Sign in" in resp2.text:
                        logger.error(
                            f"❌ FAIL (Status: {status2} - Content Exposed after Redirect?)",
                        )
                        return False
                    else:
                        logger.critical(
                            f"❌ CRITICAL FAIL (Status: {status2} - FULL ACCESS?)",
                        )
                        return False
                else:
                    logger.warning(f"⚠️  UNKNOWN (Final Status: {status2})")
                    return False
            except Exception:
                logger.exception("❌ ERROR following redirect:")
                return False

        elif status in [200]:
            if "Login" in response.text or "Sign in" in response.text:
                # Potentially exposed login page - FAIL if it's the app's own login page bypassing partial auth
                # But if it's the Proxy Login Page (Future), it might be OK.
                # For now, we expect 401 from backend.
                logger.error(f"❌ FAIL (Status: {status} - Content Exposed?)")
                logger.error(f"   Preview: {response.text[:100]}")
                return False
            else:
                logger.critical(f"❌ CRITICAL FAIL (Status: {status} - FULL ACCESS?)")
                return False
        else:
            logger.warning(f"⚠️  WARN (Status: {status})")
            return True  # Not a hard fail, maybe redirect

    except Exception:
        logger.exception("❌ ERROR:")
        return False


async def main():
    logger.info("=" * 60)
    logger.info(" 🛡️  CNIAP IDENTITY-AWARE PROXY (IAP) SECURITY VERIFICATION")
    logger.info("=" * 60)

    headers = {
        "User-Agent": "CNIAP-Security-Auditor/1.0",
        # Explicitly NO Cookies
    }

    # Ensure SSL verification is strictly on per Zero Trust.
    async with httpx.AsyncClient(headers=headers) as client:
        results = await asyncio.gather(
            *(verify_endpoint(client, ep) for ep in ENDPOINTS),
        )

    logger.info("-" * 60)
    if all(results):
        logger.info("✅ OVERALL STATUS: SECURE")
        logger.info("   All endpoints protected by Guard Dog.")
        sys.exit(0)
    else:
        logger.error("❌ OVERALL STATUS: VULNERABLE")
        logger.error("   Immediate attention required!")
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
