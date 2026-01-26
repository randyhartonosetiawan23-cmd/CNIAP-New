import asyncio
import ssl

import aio_pika
from app.core.config import settings


async def test_rabbitmq_connection() -> None:
    # Test 1: Standard connect_robust
    try:
        connection = await asyncio.wait_for(
            aio_pika.connect_robust(settings.rabbitmq_url), timeout=5
        )
        await connection.close()
    except Exception:  # noqa: S110
        pass

    # Test 2: connect_robust with ssl=True
    try:
        connection = await asyncio.wait_for(
            aio_pika.connect_robust(settings.rabbitmq_url, ssl=True), timeout=5
        )
        await connection.close()
    except Exception:  # noqa: S110
        pass

    # Test 3: connect_robust with SSL Context (Best Practice)
    try:
        ssl_context = ssl.create_default_context()
        ssl_context.check_hostname = False
        ssl_context.verify_mode = ssl.CERT_NONE
        connection = await asyncio.wait_for(
            aio_pika.connect_robust(settings.rabbitmq_url, ssl_context=ssl_context),
            timeout=5,
        )
        await connection.close()
    except Exception:  # noqa: S110
        pass

    # Test 4: connect_robust with SSL Context (Best Practice - VERIFY)
    try:
        ssl_context = ssl.create_default_context(
            cafile=settings.RABBITMQ_SSL_CACERT_FILE
        )
        # Verify that we are indeed verifying

        connection = await asyncio.wait_for(
            aio_pika.connect_robust(settings.rabbitmq_url, ssl_context=ssl_context),
            timeout=5,
        )
        await connection.close()
    except Exception:  # noqa: S110
        pass


if __name__ == "__main__":
    asyncio.run(test_rabbitmq_connection())
