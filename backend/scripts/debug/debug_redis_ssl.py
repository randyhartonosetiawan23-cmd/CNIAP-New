import asyncio
import os
import ssl

import redis.asyncio as redis


async def main() -> None:

    cert_dir = "/home/ict-sysadmin/cniap-project/certs/redis"

    # Verify files exist
    if not os.path.exists(f"{cert_dir}/client.crt"):  # noqa: PTH110
        return

    ssl_context = ssl.create_default_context(cafile=f"{cert_dir}/ca.crt")
    ssl_context.load_cert_chain(certfile=f"{cert_dir}/client.crt", keyfile=f"{cert_dir}/client.key")
    ssl_context.check_hostname = False
    ssl_context.verify_mode = ssl.CERT_REQUIRED

    try:
        r = redis.Redis(
            host='localhost',
            port=6380,
            db=0,
            decode_responses=True,
            ssl=True,
            ssl_ca_certs=f"{cert_dir}/ca.crt",
            ssl_certfile=f"{cert_dir}/client.crt",
            ssl_keyfile=f"{cert_dir}/client.key",
            ssl_cert_reqs=ssl.CERT_REQUIRED,
            ssl_check_hostname=False
        )
        await r.ping()  # type: ignore
        await r.close()
    except Exception:  # noqa: S110
        pass

if __name__ == "__main__":
    asyncio.run(main())
